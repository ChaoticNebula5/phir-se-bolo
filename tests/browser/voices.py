"""Makes the computer-voice recordings the browser test speaks into its fake microphone (tmp/browser-*.wav).

Run: uv run --env-file .env python -m tests.browser.voices
"""

import asyncio
import base64
import io
import subprocess
import wave

from app import sarvam
from scripts.simulate import PHRASES, TMP, record

SAY = [0, 1, 3]  # when are you coming, I want tea, give water
OLD = (
    "बेटा, आज सुबह मैं बाज़ार गई थी। वहाँ बहुत अच्छे आम मिले, तो मैंने दो किलो ले लिए। "
    "शाम को घर आ जाना, मैं आमरस बनाऊँगी और हम सब साथ बैठकर खाएँगे।"
)  # stands in for an old voice note
LIST = "वो चाय माँगती हैं, फिर कहती हैं मेरा चश्मा दे दो, पंखा बंद कर दो, और पूछती हैं कि पिंकी कब आएगी।"  # clear, from her family
QUIET = 12  # seconds before the phrase in the call recording, while the test connects both sides


def wav(name: str, frames: bytes, before: float = 0.5, after: float = 5) -> None:
    with wave.open(str(TMP / name), "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(16000)
        w.writeframes(bytes(int(before * 16000) * 2) + frames + bytes(int(after * 16000) * 2))


async def main() -> None:
    TMP.mkdir(exist_ok=True)
    (TMP / "browser-old.wav").write_bytes(base64.b64decode(await sarvam.say(OLD, "hi-IN")))
    for i in SAY:
        for t in range(3):
            with wave.open(io.BytesIO(await record("hi-IN", PHRASES[i], "worn consonants", i, t))) as w:
                frames = w.readframes(w.getnframes())
            if t < 2:
                wav(f"browser-{i}-{t}.wav", frames)
            elif i == 0:
                wav("browser-call.wav", frames, before=QUIET, after=60)
    clear = base64.b64decode(await sarvam.say(LIST, "hi-IN"))
    frames = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "-", "-ar", "16000", "-ac", "1", "-f", "s16le", "-"], input=clear, capture_output=True, check=True).stdout  # fmt: skip
    wav("browser-list.wav", frames)


if __name__ == "__main__":
    asyncio.run(main())
