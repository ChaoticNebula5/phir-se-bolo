"""Match recordings by sound alone.

Needs no words, so it still works when speech recognition writes nonsense.
Each recording becomes a "fingerprint" (MFCC features, one row every 10 ms), and
fingerprints are compared with dynamic time warping, which allows for one being slower.
"""

import base64
import io
import wave

import numpy as np

RATE, FRAME, HOP, NFFT, MELS, CEPS = 16_000, 400, 160, 512, 26, 13
MIN_FRAMES, MAX_FRAMES = 20, 800  # 0.2 to 8 seconds of speech
_SCALE = 30  # features are roughly -4 to 4, so they fit in one byte each


class BadRecording(ValueError):
    """The recording can't be used. The message is safe to show to the user."""


def _mel_filters() -> np.ndarray:
    def mel(f):
        return 2595 * np.log10(1 + f / 700)

    edges = 700 * (10 ** (np.linspace(mel(80), mel(7600), MELS + 2) / 2595) - 1)
    bins = np.floor((NFFT + 1) * edges / RATE)
    k = np.arange(NFFT // 2 + 1)
    rows = []
    for lo, mid, hi in zip(bins, bins[1:], bins[2:]):
        rise = (k - lo) / max(1, mid - lo)
        fall = (hi - k) / max(1, hi - mid)
        rows.append(np.clip(np.where(k < mid, rise, fall), 0, None))
    return np.array(rows)


_FILTERS = _mel_filters()
_WINDOW = np.hamming(FRAME)
_DCT = np.cos(np.pi * np.arange(CEPS)[:, None] * (np.arange(MELS) + 0.5) / MELS)


def read_wav(data: bytes) -> np.ndarray:
    try:
        with wave.open(io.BytesIO(data)) as w:
            if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (RATE, 1, 2):
                raise BadRecording("Expected a 16 kHz mono 16-bit WAV recording.")
            pcm = w.readframes(w.getnframes())
    except (wave.Error, EOFError) as e:
        raise BadRecording("Expected a WAV recording.") from e
    return np.frombuffer(pcm[: len(pcm) // 2 * 2], "<i2") / 32768


def trim(pcm: np.ndarray) -> np.ndarray:
    """Cut silence from both ends."""
    n = len(pcm) // HOP
    energy = np.sqrt((pcm[: n * HOP].reshape(n, HOP) ** 2).mean(axis=1))
    loud = np.flatnonzero(energy > energy.max(initial=0) * 0.06)
    if not len(loud):
        return pcm[:0]
    return pcm[max(0, loud[0] - 5) * HOP : min(n, loud[-1] + 6) * HOP]


def fingerprint(pcm: np.ndarray) -> np.ndarray:
    """16 kHz samples -> one normalised row of features every 10 ms."""
    pcm = trim(pcm)
    if len(pcm) < FRAME + MIN_FRAMES * HOP:
        raise BadRecording("I couldn't hear that. Hold the button while speaking.")
    if len(pcm) > FRAME + MAX_FRAMES * HOP:
        raise BadRecording("That was too long. Try one short phrase.")
    sharper = np.append(0.03 * pcm[0], pcm[1:] - 0.97 * pcm[:-1])
    frames = np.lib.stride_tricks.sliding_window_view(sharper, FRAME)[::HOP]
    power = np.abs(np.fft.rfft(frames * _WINDOW, NFFT)) ** 2
    feats = np.log(power @ _FILTERS.T + 1e-10) @ _DCT.T
    spread = feats.std(axis=0)
    return (feats - feats.mean(axis=0)) / np.where(spread > 0, spread, 1)


def pack(feats: np.ndarray) -> str:
    """Fingerprint -> short text the browser can keep."""
    return base64.b64encode(np.clip(np.round(feats * _SCALE), -127, 127).astype(np.int8)).decode()


def unpack(text: str) -> np.ndarray:
    try:
        raw = np.frombuffer(base64.b64decode(text, validate=True), np.int8)
    except ValueError as e:
        raise BadRecording("A saved recording is damaged.") from e
    if len(raw) % CEPS or not 0 < len(raw) <= (MAX_FRAMES + 1) * CEPS:
        raise BadRecording("A saved recording is damaged.")
    return raw.reshape(-1, CEPS) / _SCALE


def distances(spoken: np.ndarray, takes: list[np.ndarray]) -> np.ndarray:
    """How different `spoken` sounds from each take. 0 means the same."""
    return np.concatenate([_dtw(spoken, takes[i : i + 32]) for i in range(0, len(takes), 32)])


def _dtw(spoken: np.ndarray, takes: list[np.ndarray]) -> np.ndarray:
    # Works through all takes at once, one diagonal at a time, so NumPy does the loops.
    lengths = np.array([len(t) for t in takes])
    n, m = len(spoken), lengths.max()
    padded = np.zeros((len(takes), m, CEPS), np.float32)
    for row, take in zip(padded, takes):
        row[: len(take)] = take
    a = spoken.astype(np.float32)
    sq = (a**2).sum(1)[None, :, None] + (padded**2).sum(2)[:, None, :] - 2 * (a @ padded.transpose(0, 2, 1))
    cost = np.sqrt(np.maximum(sq, 0))
    total = np.full((len(takes), n + 1, m + 1), np.inf, np.float32)
    total[:, 0, 0] = 0
    for diagonal in range(2, n + m + 1):
        i = np.arange(max(1, diagonal - m), min(n, diagonal - 1) + 1)
        j = diagonal - i
        c = cost[:, i - 1, j - 1]
        total[:, i, j] = np.minimum(
            total[:, i - 1, j - 1] + 2 * c,
            np.minimum(total[:, i - 1, j], total[:, i, j - 1]) + c,
        )
    return total[np.arange(len(takes)), n, lengths] / (n + lengths)


def nearest(spoken: np.ndarray, phrases: list[list[np.ndarray]]) -> np.ndarray:
    """Distance to each phrase, judged by its closest take."""
    d = distances(spoken, [take for takes in phrases for take in takes])
    ends = np.cumsum([len(takes) for takes in phrases])
    return np.array([part.min() for part in np.split(d, ends[:-1])])


def score(near: np.ndarray, sharpness: float = 12) -> np.ndarray:
    """Distances -> probability of each phrase. Only ranks them: it can't tell that none fits."""
    weights = np.exp(-sharpness * (near - near.min()))
    return weights / weights.sum()


def doubt(near: np.ndarray, known: float | None) -> float:
    """0 to 1: how likely is it that they said something we were never taught? Above 0.5 means unsure.

    A taught phrase is usually much closer than the others. If the best one is barely closer than the
    others typically are (0.82 of their distance or more, measured on simulated speech), probably none fits.
    `known` is Prism's chance that it is a taught phrase, or None if Sarvam is unavailable.
    """
    others = np.median(np.delete(near, near.argmin()))
    by_sound = 1 / (1 + np.exp((0.82 - near.min() / max(others, 1e-6)) / 0.04))
    return float(by_sound if known is None else (by_sound + 1 - known) / 2)


def combine(sound: np.ndarray, words: np.ndarray | None) -> np.ndarray:
    """Join both opinions. If speech recognition is unavailable, sound decides."""
    if words is None:
        return sound
    joint = np.sqrt((sound + 0.01) * (np.asarray(words) + 0.01))
    return joint / joint.sum()
