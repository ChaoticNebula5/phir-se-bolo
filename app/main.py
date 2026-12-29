"""Web server. Recordings are used to answer one request and are never saved or logged."""

import asyncio
import base64
import logging
import os
import time
from collections import Counter
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import AfterValidator, BaseModel, Field, StringConstraints
from sarvamai.core.api_error import ApiError

from . import calls, match, sarvam

log = logging.getLogger("phir-se-bolo")
log.setLevel(logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)  # one line per Sarvam call hides our own
_out = logging.StreamHandler()
_out.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
log.addHandler(_out)
log.propagate = False
MAX_BODY = 6_000_000
CALLS_PER_MINUTE = 60

Lang = Literal[*sarvam.VOICES]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
# Speech recognition sometimes repeats itself for pages on unclear speech, so shorten it instead of refusing it.
Heard = Annotated[str, AfterValidator(lambda text: text[:200])]
Take = Annotated[str, StringConstraints(max_length=16_000)]


class Recording(BaseModel):
    lang: Lang
    audio: Annotated[str, StringConstraints(max_length=1_400_000)]  # base64 WAV, up to about 30 s

    def wav(self) -> bytes:
        try:
            return base64.b64decode(self.audio, validate=True)
        except ValueError as e:
            raise match.BadRecording("Expected a WAV recording.") from e


class Phrase(BaseModel):
    text: Text
    takes: Annotated[list[Take], Field(min_length=1, max_length=8)]
    heard: Annotated[list[Heard], Field(max_length=8)]


class Attempt(Recording):
    phrases: Annotated[list[Phrase], Field(min_length=1, max_length=100)]


class Speech(BaseModel):
    lang: Lang
    text: Text


class OwnVoice(Recording):
    """Audio: an old recording of the person, from when their speech was clear."""

    text: Text
    agreed: Literal[True]  # they said yes to this


class Words(Speech):
    to: Lang


TOPICS = {
    "food": "food and drink",
    "pain": "pain and illness",
    "bath": "bathroom, washing and clothes",
    "people": "family, visits and phone calls",
    "home": "things at home, like the fan, TV, light, glasses, doors",
    "rest": "sleep, rest, feeling cold or hot",
}


class Ideas(BaseModel):
    lang: Lang
    topic: Literal[*TOPICS]
    heard: Heard
    phrases: Annotated[list[Text], Field(max_length=40)]  # the app's own for this topic
    more: bool = False  # also think of new ones


class Call(BaseModel):
    room: Annotated[str, StringConstraints(pattern=calls.ROOM)] | None = None  # none starts a new call


app = FastAPI(title="Phir Se Bolo", docs_url=None, redoc_url=None, openapi_url=None)
_calls: Counter[tuple[str, int]] = Counter()


@app.middleware("http")
async def protect(request: Request, call_next):
    """A public link spends real credits, so limit request size and rate."""
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > MAX_BODY:
            return JSONResponse({"error": "That recording is too long."}, 413)
        minute = int(time.time() // 60)
        for old in [key for key in _calls if key[1] != minute]:
            del _calls[old]
        # On Vercel every request comes through its proxy, which puts the real address in x-real-ip.
        address = request.headers.get("x-real-ip") if os.environ.get("VERCEL") else None
        who = (address or (request.client.host if request.client else ""), minute)
        _calls[who] += 1
        if _calls[who] > CALLS_PER_MINUTE:
            return JSONResponse({"error": "Too many tries. Please wait a minute."}, 429)
    return await call_next(request)


@app.exception_handler(match.BadRecording)
async def bad_recording(_: Request, e: match.BadRecording):
    return JSONResponse({"error": str(e)}, 400)


@app.exception_handler(RequestValidationError)
async def bad_request(request: Request, e: RequestValidationError):
    # Only where and what kind: the values are recordings and private phrases.
    log.warning("%s refused: %s", request.url.path, [(err["loc"], err["type"]) for err in e.errors()][:5])
    return JSONResponse({"error": "Something in that request wasn't right. Refresh the page and try again."}, 422)


@app.exception_handler(ApiError)
async def sarvam_failed(_: Request, e: ApiError):
    log.error("Sarvam returned %s: %s", e.status_code, e.body)
    message = "Out of Sarvam credits." if e.status_code == 402 else "Something went wrong. Please try again."
    return JSONResponse({"error": message}, 502)


async def _hear(wav: bytes, lang: str) -> str:
    """Speech recognition is a bonus: if it fails, matching by sound still works."""
    try:
        return (await sarvam.hear(wav, lang))[:200]
    except Exception as e:
        log.warning("Saaras unavailable: %s", type(e).__name__)
        return ""


@app.post("/api/learn")
async def learn(r: Recording):
    """Turn one recording of a known phrase into what the browser saves."""
    wav = r.wav()
    sound = match.fingerprint(match.read_wav(wav))
    return {"take": match.pack(sound), "heard": await _hear(wav, r.lang)}


@app.post("/api/list")
async def spoken_list(r: Recording):
    """A family member says what they often say. The browser shows the phrases to check before saving any."""
    wav = r.wav()
    match.read_wav(wav)
    try:
        return {"phrases": await asyncio.wait_for(sarvam.listed(wav, r.lang), 15)}
    except TimeoutError:
        return JSONResponse({"error": "That took too long. Please try again."}, 504)


@app.post("/api/guess")
async def guess(a: Attempt):
    """Which three phrases did they most likely mean, and is it likely to be any of them?"""
    wav = a.wav()
    sound = match.fingerprint(match.read_wav(wav))
    takes = [[match.unpack(t) for t in p.takes] for p in a.phrases]

    async def by_words():
        if not (heard := await _hear(wav, a.lang)):
            return "", (None, None)
        try:
            return heard, await sarvam.guess(heard, [(p.text, p.heard) for p in a.phrases])
        except Exception as e:
            log.warning("Prism unavailable: %s", type(e).__name__)
            return heard, (None, None)

    near, (heard, (words, known)) = await asyncio.gather(asyncio.to_thread(match.nearest, sound, takes), by_words())
    chances = match.combine(match.score(near), words)
    best = chances.argsort()[::-1][:3]
    # A first phrase can be tested, but without alternatives there is no relative sound evidence.
    doubt = match.doubt(near, known) if len(near) > 1 else 1.0
    # Only numbers, to tune the cut-off on real voices. Never what was said.
    near.sort()
    log.info("doubt %.2f, known %s, nearest %s", doubt, known, near[:4].round(2).tolist())
    return {
        "guesses": [{"index": int(i), "chance": round(float(chances[i]), 3)} for i in best],
        "sure": doubt <= 0.5,
        "take": match.pack(sound),
        "heard": heard,
    }


@app.post("/api/say")
async def say(s: Speech):
    return {"audio": await sarvam.say(s.text, s.lang)}


@app.post("/api/own-voice")
async def own_voice(v: OwnVoice):
    """The same, in the person's own voice."""
    clip = v.wav()
    if not 5 <= len(match.read_wav(clip)) / match.RATE <= 15:
        raise match.BadRecording("Use a recording of 5 to 15 seconds.")
    if sound := await sarvam.say_as(v.text, v.lang, clip):
        return {"audio": sound}
    return JSONResponse({"error": "That didn't come out clearly."}, 502)  # the browser uses the usual voice instead


@app.post("/api/translate")
async def translate(w: Words):
    """For family who speak another language, or who type in English letters."""
    return {"text": (await sarvam.translate(w.text, w.lang, w.to)).strip()[:200] or w.text}


async def _new_ideas(topic: str, lang: str) -> list[str]:
    """If Sarvam 105B is slow or down, ask the backup. If that is too, the app's own phrases will do."""
    for model, (seconds, _) in sarvam.IDEA_MODELS.items():
        try:
            if phrases := await asyncio.wait_for(sarvam.needs(topic, lang, model), seconds):
                return phrases
            log.warning("%s had no ideas", model)
        except Exception as e:
            log.warning("%s unavailable: %s", model, type(e).__name__)
    return []


@app.post("/api/ideas")
async def ideas(i: Ideas):
    """Every guess was wrong and they picked a topic: phrases about it, the closest in sound first."""
    phrases = i.phrases + (await _new_ideas(TOPICS[i.topic], i.lang) if i.more else [])
    phrases = list(dict.fromkeys(phrases))[:40]
    if i.heard and len(phrases) > 1:
        try:
            phrases = await sarvam.closest(i.heard, phrases)
        except Exception as e:
            log.warning("Prism unavailable: %s", type(e).__name__)  # any order is still useful
    return {"phrases": phrases}


@app.post("/api/call")
async def call(c: Call):
    """A pass to start or join a call."""
    try:
        return await calls.join(c.room)
    except calls.NotSetUp:
        return JSONResponse({"error": "Calls aren't set up on this server yet."}, 503)
    except calls.CantJoin as e:
        return JSONResponse({"error": str(e)}, 409)
    except Exception as e:
        log.error("LiveKit unavailable: %s", type(e).__name__)
        return JSONResponse({"error": "The call could not start. Please try again."}, 502)


app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "web" / "static", html=True))
