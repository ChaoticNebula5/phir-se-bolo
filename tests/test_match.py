import numpy as np
import pytest

from app import match

A, B = [300, 900, 500], [1200, 400, 2000]


def word(tones, seconds):
    """A fake word: a few tones in a row, at any speed."""
    n = int(seconds * match.RATE / len(tones))
    t = np.arange(n * len(tones)) / match.RATE
    f = np.repeat(tones, n)
    return 0.3 * np.sin(2 * np.pi * f * t) + 0.15 * np.sin(2 * np.pi * f * 2.7 * t)


def test_same_word_said_slowly_is_closer_than_another_word():
    said = match.fingerprint(word(A, 0.6))
    slow_a, b = match.distances(said, [match.fingerprint(word(A, 0.9)), match.fingerprint(word(B, 0.6))])
    assert slow_a < b


def test_distance_does_not_depend_on_the_other_takes():
    said, short, long = (match.fingerprint(word(*w)) for w in [(A, 0.6), (B, 0.5), (A, 1.4)])
    together = match.distances(said, [short, long])
    alone = [match.distances(said, [t])[0] for t in (short, long)]
    np.testing.assert_allclose(together, alone, rtol=1e-5)
    assert match.distances(said, [said])[0] < 0.01


def test_score_adds_up_to_one_and_picks_the_right_phrase():
    a, b = match.fingerprint(word(A, 0.6)), match.fingerprint(word(B, 0.6))
    s = match.score(match.nearest(match.fingerprint(word(B, 0.8)), [[a, a], [b]]))
    assert s.sum() == pytest.approx(1)
    assert s.argmax() == 1


def test_doubt_rises_when_nothing_stands_out_or_prism_disagrees():
    clear, flat = np.array([1.5, 2.9, 3.0]), np.array([2.9, 3.0, 3.1])
    assert match.doubt(clear, None) < 0.5 < match.doubt(flat, None)
    assert match.doubt(clear, 0.95) < match.doubt(clear, 0.05)
    assert match.doubt(flat, 0.95) < match.doubt(flat, 0.05)
    assert match.doubt(np.array([2.3, 3.2]), None) < 0.5  # works with only two phrases taught
    assert 0 <= match.doubt(np.zeros(2), None) <= 1


def test_fingerprint_survives_being_saved():
    f = match.fingerprint(word(A, 0.6))
    assert np.abs(match.unpack(match.pack(f)) - f).max() < 0.5


@pytest.mark.parametrize("pcm", [np.zeros(16000), np.zeros(0), word(A, 12)])
def test_silence_and_long_recordings_are_refused(pcm):
    with pytest.raises(match.BadRecording):
        match.fingerprint(pcm)


def test_sound_decides_alone_without_speech_recognition():
    sound = np.array([0.2, 0.8])
    assert match.combine(sound, None) is sound
    assert match.combine(np.array([0.5, 0.5]), [0.1, 0.9]).argmax() == 1
