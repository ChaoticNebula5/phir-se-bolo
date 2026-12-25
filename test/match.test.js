import test from 'node:test';
import assert from 'node:assert/strict';
import { features, distance, soundScores, combine, trim } from '../public/match.js';

// Fake "words": a sequence of tones, at any speed.
const word = (tones, secs) => {
  const n = Math.round((secs * 16000) / tones.length);
  return Float32Array.from({ length: n * tones.length }, (_, i) => {
    const f = tones[Math.floor(i / n)], t = i / 16000;
    return 0.3 * Math.sin(2 * Math.PI * f * t) + 0.15 * Math.sin(2 * Math.PI * f * 2.7 * t);
  });
};
const A = [300, 900, 500], B = [1200, 400, 2000];

test('the same word said slowly is closer than a different word', () => {
  const a = features(word(A, 0.6));
  assert.ok(distance(a, features(word(A, 0.9))) < distance(a, features(word(B, 0.6))));
});
test('silence is trimmed and never matches', () => {
  assert.equal(trim(new Float32Array(16000)).length, 0);
  assert.equal(distance(features(new Float32Array(16000)), features(word(A, 0.5))), Infinity);
});
test('scores add up to 1 and the right phrase wins', () => {
  const s = soundScores(features(word(B, 0.8)), [{ takes: [features(word(A, 0.6))] }, { takes: [features(word(B, 0.6))] }]);
  assert.ok(Math.abs(s[0] + s[1] - 1) < 1e-9);
  assert.ok(s[1] > s[0]);
});
test('sound alone decides when speech recognition is unavailable', () => {
  assert.deepEqual(combine([0.2, 0.8], null), [0.2, 0.8]);
  assert.ok(combine([0.5, 0.5], [0.1, 0.9])[1] > 0.5);
});
