import base64
import io
import wave
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from livekit import api

from app import calls, main, sarvam

from .test_match import A, B, word


def audio(pcm):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(16000)
        w.writeframes((pcm * 32767).astype("<i2").tobytes())
    return base64.b64encode(out.getvalue()).decode()


@pytest.fixture
def client(monkeypatch):
    async def hear(wav, lang):
        return "something odd"

    async def guess(heard, phrases):
        return [1 / len(phrases)] * len(phrases), 0.9

    monkeypatch.setattr(sarvam, "hear", hear)
    monkeypatch.setattr(sarvam, "guess", guess)
    main._calls.clear()
    return TestClient(main.app)


def teach(client):
    phrases = []
    for text, tones in (("chai", A), ("paani", B)):
        r = client.post("/api/learn", json={"lang": "hi-IN", "audio": audio(word(tones, 0.6))}).json()
        phrases.append({"text": text, "takes": [r["take"]], "heard": [r["heard"]]})
    return phrases


def test_teach_then_guess(client):
    r = client.post("/api/guess", json={"lang": "hi-IN", "audio": audio(word(B, 0.8)), "phrases": teach(client)})
    assert r.status_code == 200
    assert r.json()["guesses"][0]["index"] == 1
    assert r.json()["sure"] is True


@pytest.mark.parametrize("offline", [False, True])
def test_first_phrase_can_be_tested_without_claiming_certainty(client, monkeypatch, offline):
    phrases = teach(client)[:1]
    if offline:
        async def down(*_):
            raise TimeoutError
        monkeypatch.setattr(sarvam, "hear", down)
    r = client.post("/api/guess", json={"lang": "hi-IN", "audio": audio(word(A, 0.8)), "phrases": phrases})
    assert r.status_code == 200
    assert r.json()["guesses"] == [{"index": 0, "chance": 1.0}]
    assert r.json()["sure"] is False
    assert r.json()["take"]


def test_a_runaway_transcript_does_not_break_guessing(client, monkeypatch):
    phrases = teach(client)
    phrases[0]["heard"] = ["la " * 2000]  # saved by an earlier version

    async def hear(wav, lang):
        return "la " * 2000

    monkeypatch.setattr(sarvam, "hear", hear)
    r = client.post("/api/guess", json={"lang": "hi-IN", "audio": audio(word(A, 0.8)), "phrases": phrases})
    assert r.status_code == 200 and len(r.json()["heard"]) <= 200


def test_something_never_taught_is_not_sure(client, monkeypatch):
    async def guess(heard, phrases):
        return [1 / len(phrases)] * len(phrases), 0.02

    monkeypatch.setattr(sarvam, "guess", guess)
    never_taught = audio(word([700, 1500, 250], 0.7))
    r = client.post("/api/guess", json={"lang": "hi-IN", "audio": never_taught, "phrases": teach(client)})
    assert r.json()["sure"] is False
    assert len(r.json()["guesses"]) == 2  # still offered, if they ask to see them


def test_guess_still_works_when_sarvam_is_down(client, monkeypatch):
    phrases = teach(client)

    async def down(*_):
        raise TimeoutError

    monkeypatch.setattr(sarvam, "hear", down)
    r = client.post("/api/guess", json={"lang": "hi-IN", "audio": audio(word(A, 0.8)), "phrases": phrases})
    assert r.json()["guesses"][0]["index"] == 0


@pytest.mark.parametrize("sent", ["not base64!", base64.b64encode(b"not a wav").decode(), audio(word(A, 0.01))])
def test_bad_audio_gets_a_clear_error(client, sent):
    r = client.post("/api/learn", json={"lang": "hi-IN", "audio": sent})
    assert r.status_code == 400 and r.json()["error"]


@pytest.fixture
def livekit(monkeypatch):
    """Pretend LiveKit: set how many people are on the call."""
    monkeypatch.setenv("LIVEKIT_URL", "ws://x"), monkeypatch.setenv("LIVEKIT_API_KEY", "key")
    monkeypatch.setenv("LIVEKIT_API_SECRET", "s" * 32)
    people = {"now": 1}

    async def present(*_):
        return people["now"]

    monkeypatch.setattr(calls, "_present", present)
    return people


def test_call_pass_only_opens_its_own_room(client, livekit):
    first = client.post("/api/call", json={}).json()
    second = client.post("/api/call", json={"room": first["room"]}).json()
    assert second["room"] == first["room"] != client.post("/api/call", json={}).json()["room"]
    grants = api.TokenVerifier("key", "s" * 32).verify(second["token"])
    assert grants.video.room == first["room"] and not grants.video.room_admin
    assert client.post("/api/call", json={"room": "guess"}).status_code == 422


@pytest.mark.parametrize("people, allowed", [(0, False), (1, True), (2, False), (3, False)])
def test_only_one_person_can_join_an_open_call(client, livekit, people, allowed):
    livekit["now"] = people
    r = client.post("/api/call", json={"room": "a" * 16})
    assert r.status_code == (200 if allowed else 409)
    assert ("token" in r.json()) == allowed


def test_without_livekit_keys_calls_say_so(client, monkeypatch):
    monkeypatch.delenv("LIVEKIT_API_SECRET", raising=False)
    assert client.post("/api/call", json={}).status_code == 503


def test_limit_counts_each_visitor_behind_vercel(client, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    for _ in range(main.CALLS_PER_MINUTE + 1):
        last = client.post("/api/say", json={}, headers={"x-real-ip": "1.1.1.1"})
    assert last.status_code == 429
    assert client.post("/api/say", json={}, headers={"x-real-ip": "2.2.2.2"}).status_code == 422


def test_requests_are_limited(client):
    codes = [client.post("/api/say", json={}).status_code for _ in range(main.CALLS_PER_MINUTE + 1)]
    assert codes[-2:] == [422, 429]
    assert client.post("/api/say", content=b"x" * (main.MAX_BODY + 1)).status_code == 413


@pytest.fixture
def translator(monkeypatch):
    """Records what would be sent to Sarvam."""
    sent = []

    class Text:
        async def transliterate(self, **options):
            sent.append(("letters", options["input"], options["target_language_code"]))
            return SimpleNamespace(transliterated_text="चाय चाहिए")

        async def translate(self, **options):
            sent.append(("language", options["input"], options["target_language_code"]))
            return SimpleNamespace(translated_text="டீ வேணும்")

    monkeypatch.setattr(sarvam, "_client", lambda: SimpleNamespace(text=Text()))
    return sent


def test_translate_for_the_family(client, translator):
    r = client.post("/api/translate", json={"text": "चाय चाहिए", "lang": "hi-IN", "to": "ta-IN"})
    assert r.json() == {"text": "டீ வேணும்"}
    assert translator == [("language", "चाय चाहिए", "ta-IN")]


def test_hindi_typed_in_english_letters_is_fixed_first(client, translator):
    r = client.post("/api/translate", json={"text": "chai chahiye", "lang": "hi-IN", "to": "hi-IN"})
    assert r.json() == {"text": "चाय चाहिए"}
    client.post("/api/translate", json={"text": "chai chahiye", "lang": "hi-IN", "to": "ta-IN"})
    assert translator[1:] == [("letters", "chai chahiye", "hi-IN"), ("language", "चाय चाहिए", "ta-IN")]


def test_translate_refuses_an_unknown_language(client, translator):
    assert client.post("/api/translate", json={"text": "chai", "lang": "hi-IN", "to": "xx"}).status_code == 422
    assert not translator


def answer(monkeypatch, content):
    class Completions:
        async def completions_v2(self, **options):
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])

    monkeypatch.setattr(sarvam, "_client", lambda: SimpleNamespace(chat=Completions()))


def ideas(client, **extra):
    body = {"lang": "hi-IN", "topic": "rest", "heard": "हंबल ले लो", "phrases": ["सोना है", "कंबल दे दो"], **extra}
    return client.post("/api/ideas", json=body)


@pytest.fixture
def ranks_blanket_first(monkeypatch):
    async def guess(heard, phrases):
        return [1.0 if "कंबल" in text else 0.1 for text, _ in phrases], 0.5

    monkeypatch.setattr(sarvam, "guess", guess)


def test_closest_sounding_phrase_comes_first(client, ranks_blanket_first):
    assert ideas(client).json() == {"phrases": ["कंबल दे दो", "सोना है"]}


def test_more_ideas_are_cleaned_up(client, ranks_blanket_first, monkeypatch):
    answer(monkeypatch, '```json\n["ठंड लग रही है।", "सोना है", "a blanket", "कंबल"]\n```')
    assert ideas(client, more=True).json() == {"phrases": ["कंबल दे दो", "सोना है", "ठंड लग रही है"]}


def test_ideas_still_come_without_prism(client, monkeypatch):
    async def down(heard, phrases):
        raise TimeoutError

    monkeypatch.setattr(sarvam, "guess", down)
    assert ideas(client).json() == {"phrases": ["सोना है", "कंबल दे दो"]}


def test_ideas_need_a_known_topic(client):
    assert ideas(client, topic="politics").status_code == 422


@pytest.fixture
def cloner(monkeypatch):
    sent = []

    class Cloning:
        async def convert(self, **options):
            sent.append(options)
            return SimpleNamespace(audio_b64="b3du")

    monkeypatch.setattr(sarvam, "_client", lambda: SimpleNamespace(voice_cloning=Cloning()))
    return sent


def own_voice(client, seconds=10, **extra):
    clip = audio(word(A, seconds))
    return client.post("/api/own-voice", json={"lang": "ta-IN", "text": "டீ வேணும்", "audio": clip, "agreed": True} | extra)


def test_own_voice_sends_the_clip_and_saves_no_voice(client, cloner):
    assert own_voice(client).json() == {"audio": "b3du"}
    assert cloner[0]["language_code"] == "ta-IN" and cloner[0]["text"] == "டீ வேணும்"
    assert cloner[0]["ref_audio"][1][:4] == b"RIFF" and "voice_id" not in cloner[0]


@pytest.mark.parametrize("agreed", [False, None])
def test_own_voice_needs_their_yes(client, cloner, agreed):
    assert own_voice(client, agreed=agreed).status_code == 422
    assert not cloner


@pytest.mark.parametrize("seconds", [2, 20])
def test_own_voice_needs_a_usable_length(client, cloner, seconds):
    assert own_voice(client, seconds).status_code == 400
    assert not cloner
