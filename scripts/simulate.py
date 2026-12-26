"""A sanity check, NOT proof that this works for real people.

Bulbul reads each phrase in three slightly different ways and ffmpeg slows and muffles them.
In the "worn" levels Bulbul is also given text whose consonants are softened or dropped, a
little differently each time. Two takes teach the app and the third is guessed. To see whether it
notices phrases it was never taught, each phrase is also left out of the lessons and then said.

Run: uv run --env-file .env python -m scripts.simulate              (12 Hindi phrases, three levels)
     uv run --env-file .env python -m scripts.simulate ta-IN bn-IN   (the app's six starter phrases, worn consonants)
"""

import asyncio
import base64
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

from app import match, sarvam

PHRASES = ["रवि, कब आओगे?", "चाय चाहिए", "पैर में दर्द है", "पानी दे दो", "खाना खा लिया?", "मुझे नींद आ रही है",
           "दवाई दे दो", "टीवी चला दो", "बाहर जाना है", "तुम्हारी याद आती है", "पंखा बंद करो", "डॉक्टर को बुलाओ"]  # fmt: skip
TAKES = [{"pace": 0.95, "temperature": 0.8}, {"pace": 1.1, "temperature": 1.0}, {"pace": 0.85, "temperature": 0.9}]
SLURRED = ["atempo=0.80,lowpass=f=1500,tremolo=f=5:d=0.4", "atempo=0.72,lowpass=f=1300,tremolo=f=4:d=0.5",
           "atempo=0.77,lowpass=f=1400,tremolo=f=6:d=0.4"]  # fmt: skip
SOFT = dict(zip("कखगघचछजझटठडढतथदधपफबभरसश", "हहहहशशययलललललहललवहववयहह"))
HARDER = SOFT | dict(zip("कगखरनदतटडलचज", "अअअअमअअअअयहअ"))
VOWELS = dict(zip("ािीुूॆेैॊोौ", "आइईउऊऎएऐऒओऔ"))
LEVELS = {"slurred": {}, "worn consonants": SOFT, "very worn consonants": HARDER}
TMP = Path("tmp")
STARTERS = Path("web/src/languages.ts").read_text()
# Indian scripts sit in Unicode in the same order, so shifting a letter gives the same sound in Hindi's script.
SHIFT = {"bn": 0x80, "pa": 0x100, "gu": 0x180, "od": 0x200, "ta": 0x280, "te": 0x300, "kn": 0x380, "ml": 0x400}


def starters(lang: str) -> list[str]:
    block = STARTERS.split(f"'{lang}':")[1].split("starters: [")[1].split("]")[0]
    return re.findall("'([^']+)'", block)


def wear(text: str, swaps: dict[str, str], take: int, lang: str) -> str:
    """Each take keeps a different few consonants, because nobody slurs the same way twice."""
    shift = SHIFT.get(lang[:2], 0)
    text = "".join(chr(ord(c) - shift) if 0x900 <= ord(c) - shift < 0x980 else c for c in text)
    n, out = 0, ""
    for ch in text:
        if ch in swaps:
            ch = swaps[ch] if (n + take) % 5 else ch
            n += 1
        out += ch
    out = re.sub("अ([ािीुूॆेैॊोौ])", lambda m: VOWELS[m[1]], out)
    out = re.sub("्(?=[अ-औ])", "", out)
    return "".join(chr(ord(c) + shift) if 0x900 <= ord(c) < 0x980 else c for c in out)


async def record(lang: str, text: str, level: str, i: int, t: int) -> bytes:
    name = ("" if lang == "hi-IN" else f"{lang}-") + ("" if level == "slurred" else level)
    raw, out = TMP / f"{name}{i}-{t}.wav", TMP / f"out-{lang}-{level}-{i}-{t}.wav"
    if not raw.exists():
        raw.write_bytes(base64.b64decode(await sarvam.say(wear(text, LEVELS[level], t, lang), lang, **TAKES[t])))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", SLURRED[t], "-ar", "16000", "-ac", "1", "-bitexact", out], check=True)  # fmt: skip
    return out.read_bytes()


def letters(s: str) -> str:
    return re.sub(r"[\s?,.।!]", "", s).lower()


async def check(lang: str, phrases: list[str], levels: list[str]) -> None:
    n = len(phrases)
    for level in levels:
        takes, heard = [], []
        for i in range(n):
            wavs = [await record(lang, phrases[i], level, i, t) for t in range(3)]
            takes.append([match.unpack(match.pack(match.fingerprint(match.read_wav(w)))) for w in wavs])
            heard.append([await sarvam.hear(w, lang) for w in wavs])

        async def attempt(i: int, t: int, taught: list[int]) -> tuple[list[int], bool]:
            """Say take t of phrase i to an app that learned the other two takes of `taught`."""
            learned = [u for u in range(3) if u != t]
            near = match.nearest(takes[i][t], [[takes[p][u] for u in learned] for p in taught])
            words, known = await sarvam.guess(heard[i][t], [(phrases[p], [heard[p][u] for u in learned]) for p in taught])
            order = np.argsort(-match.combine(match.score(near), words))
            return [taught[k] for k in order], match.doubt(near, known) > 0.5

        first = top3 = refused = caught = 0
        for i in range(n):
            for t in range(3):
                order, unsure = await attempt(i, t, list(range(n)))
                refused += unsure
                if t == 2:
                    first += order[0] == i
                    top3 += i in order[:3]
                _, unsure = await attempt(i, t, [p for p in range(n) if p != i])  # as if it was never taught
                caught += unsure
        exact = sum(letters(h[2]) == letters(p) for h, p in zip(heard, phrases))
        print(f"{lang} {level}, of {n}: Saaras alone exact {exact}, right phrase first {first}, in top 3 {top3}")
        print(f"  of {3 * n}: never-taught phrases refused {caught}, taught phrases wrongly refused {refused}", flush=True)


async def main() -> None:
    TMP.mkdir(exist_ok=True)
    if not sys.argv[1:]:
        await check("hi-IN", PHRASES, list(LEVELS))
    for lang in sys.argv[1:]:
        # English isn't written by sound, so its letters can't be worn down the same way. It is only slurred.
        await check(lang, starters(lang), ["slurred" if lang == "en-IN" else "worn consonants"])


if __name__ == "__main__":
    asyncio.run(main())
