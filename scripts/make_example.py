"""Build the public, computer-voice-only example from the simulation's recordings.

Run: uv run --env-file .env python -m scripts.make_example
"""

import asyncio
import base64
import json
from pathlib import Path

from app import match, sarvam
from scripts.simulate import PHRASES, TMP, record


async def main() -> None:
    lang, level = "hi-IN", "worn consonants"
    TMP.mkdir(exist_ok=True)
    phrases = []
    for i, pic in [(0, "come"), (1, "tea"), (3, "water")]:
        takes, heard = [], []
        for t in range(2):
            wav = await record(lang, PHRASES[i], level, i, t)
            takes.append(match.pack(match.fingerprint(match.read_wav(wav))))
            heard.append((await sarvam.hear(wav, lang))[:200])
        phrases.append(dict(text=PHRASES[i], pic=pic, takes=takes, heard=heard))
    audio = base64.b64encode(await record(lang, PHRASES[1], level, 1, 2)).decode()
    Path("web/static/example.json").write_text(
        json.dumps(dict(lang=lang, phrases=phrases, audio=audio), ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    asyncio.run(main())
