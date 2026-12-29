"""Voice cloning keeps talking after a very short phrase: "पानी दे दो" came back with nonsense after it.

It aims for a length that suits the clip and fills the time left over. So we send a short clip, ask for
the phrase twice, and keep only the first one, cut at the pause where both sides sound the same.
"""

import io
import wave

import numpy as np

from app import match

CLIP = 6  # seconds
TWICE = 80  # letters. Longer phrases fill the time by themselves
_STEP = 50  # looks at loudness 50 times a second


def _loud(pcm: np.ndarray, rate: int) -> np.ndarray:
    size = rate // _STEP
    n = len(pcm) // size
    energy = np.sqrt((pcm[: n * size].reshape(n, size) ** 2).mean(axis=1))
    return energy > energy.max(initial=0) * 0.06


def _wav(pcm: np.ndarray, rate: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setparams((1, 2, rate, 0, "NONE", None))
        w.writeframes((pcm * 32768).astype("<i2").tobytes())
    return out.getvalue()


def shorten(clip: bytes) -> bytes:
    """The part of the clip with the most talking."""
    pcm = match.read_wav(clip)
    talk = np.concatenate([[0], np.cumsum(_loud(pcm, match.RATE))])
    size = min(CLIP * _STEP, len(talk) - 1)
    start = int((talk[size:] - talk[: len(talk) - size]).argmax()) * match.RATE // _STEP
    return _wav(pcm[start : start + CLIP * match.RATE], match.RATE)


def first_of_two(sound: bytes) -> bytes | None:
    """From "phrase, phrase, maybe nonsense" to "phrase". None if we can't tell where the first one ends."""
    with wave.open(io.BytesIO(sound)) as w:
        rate = w.getframerate()
        pcm = np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
    loud = np.flatnonzero(_loud(pcm, rate))
    if not len(loud):
        return None
    start, end = int(loud[0]), int(loud[-1]) + 1
    pauses = [(int(a) + 1, int(b)) for a, b in zip(loud, loud[1:]) if b - a > 3]
    slow = np.interp(np.arange(0, len(pcm), rate / match.RATE), np.arange(len(pcm)), pcm)

    def heard(a: int, b: int) -> np.ndarray:
        return match.fingerprint(slow[a * match.RATE // _STEP : b * match.RATE // _STEP])

    best = None
    for a, b in pauses:
        if abs((a + b) - (start + end)) / 2 > (end - start) / 4:
            continue  # near the middle only, or "धीरे धीरे बोलो" would be cut to "धीरे"
        ends = [e for e in [p[0] for p in pauses] + [end] if 0.6 < (e - b) / (a - start) < 1.6]
        try:
            apart = match.distances(heard(start, a), [heard(b, e) for e in ends]).min() if ends else None
        except match.BadRecording:  # too short to be a phrase
            continue
        if apart is not None and (best is None or apart < best[0]):
            best = apart, min(a + 4, (a + b) // 2)
    return _wav(pcm[: best[1] * rate // _STEP], rate) if best else None
