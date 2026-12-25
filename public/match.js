// Compares recordings by sound, on the device. No words needed, so it still works
// when speech recognition writes nonsense. MFCC features + dynamic time warping.
const RATE = 16000, FRAME = 400, HOP = 160, NFFT = 512, MELS = 26, CEPS = 13;

const hzToMel = (f) => 2595 * Math.log10(1 + f / 700);
const melToHz = (m) => 700 * (10 ** (m / 2595) - 1);

const filters = (() => {
  const lo = hzToMel(80), hi = hzToMel(7600);
  const pts = Array.from({ length: MELS + 2 }, (_, i) =>
    Math.floor(((NFFT + 1) * melToHz(lo + ((hi - lo) * i) / (MELS + 1))) / RATE));
  return Array.from({ length: MELS }, (_, m) => {
    const f = new Float64Array(NFFT / 2 + 1);
    for (let k = pts[m]; k < pts[m + 1]; k++) f[k] = (k - pts[m]) / (pts[m + 1] - pts[m]);
    for (let k = pts[m + 1]; k <= pts[m + 2]; k++) f[k] = (pts[m + 2] - k) / Math.max(1, pts[m + 2] - pts[m + 1]);
    return f;
  });
})();

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k), s = Math.sin(ang * k), a = i + k, b = a + len / 2;
        const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** Cut silence from both ends. */
export function trim(pcm) {
  const step = HOP, energy = [];
  for (let i = 0; i + step <= pcm.length; i += step) {
    let e = 0;
    for (let k = 0; k < step; k++) e += pcm[i + k] ** 2;
    energy.push(Math.sqrt(e / step));
  }
  const limit = Math.max(...energy, 0) * 0.06;
  const first = energy.findIndex((e) => e > limit), last = energy.findLastIndex((e) => e > limit);
  if (first < 0 || limit === 0) return pcm.subarray(0, 0);
  return pcm.subarray(Math.max(0, first - 5) * step, Math.min(energy.length, last + 6) * step);
}

/** 16 kHz mono samples -> one normalised feature vector every 10 ms. */
export function features(input) {
  const pcm = trim(input), rows = [];
  for (let i = 0; i + FRAME <= pcm.length; i += HOP) {
    const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
    for (let k = 0; k < FRAME; k++) {
      const x = pcm[i + k] - 0.97 * (i + k ? pcm[i + k - 1] : 0);
      re[k] = x * (0.54 - 0.46 * Math.cos((2 * Math.PI * k) / (FRAME - 1)));
    }
    fft(re, im);
    const mel = filters.map((f) => {
      let s = 0;
      for (let k = 0; k <= NFFT / 2; k++) if (f[k]) s += f[k] * (re[k] ** 2 + im[k] ** 2);
      return Math.log(s + 1e-10);
    });
    rows.push(Array.from({ length: CEPS }, (_, c) =>
      mel.reduce((s, v, m) => s + v * Math.cos((Math.PI * c * (m + 0.5)) / MELS), 0)));
  }
  for (let c = 0; c < CEPS; c++) {
    const mean = rows.reduce((s, r) => s + r[c], 0) / rows.length;
    const sd = Math.sqrt(rows.reduce((s, r) => s + (r[c] - mean) ** 2, 0) / rows.length) || 1;
    for (const r of rows) r[c] = (r[c] - mean) / sd;
  }
  return rows;
}

/** How different two recordings sound, allowing for one being slower. 0 = the same. */
export function distance(a, b) {
  if (!a.length || !b.length) return Infinity;
  let prev = new Float64Array(b.length + 1).fill(Infinity);
  prev[0] = 0;
  for (let i = 1; i <= a.length; i++) {
    const row = new Float64Array(b.length + 1).fill(Infinity);
    for (let j = 1; j <= b.length; j++) {
      let d = 0;
      for (let c = 0; c < CEPS; c++) d += (a[i - 1][c] - b[j - 1][c]) ** 2;
      d = Math.sqrt(d);
      row[j] = Math.min(prev[j - 1] + 2 * d, prev[j] + d, row[j - 1] + d);
    }
    prev = row;
  }
  return prev[b.length] / (a.length + b.length);
}

/** Closest recording of each phrase -> probabilities that add up to 1. */
export function soundScores(spoken, phrases, sharpness = 12) {
  const d = phrases.map((p) => Math.min(Infinity, ...p.takes.map((t) => distance(spoken, t))));
  const best = Math.min(...d);
  if (!Number.isFinite(best)) return phrases.map(() => 1 / phrases.length);
  const w = d.map((x) => Math.exp(-sharpness * (x - best)));
  const sum = w.reduce((s, x) => s + x, 0);
  return w.map((x) => x / sum);
}

/** Join both opinions. If one is missing, the other decides. */
export function combine(sound, words) {
  if (!words) return sound;
  const w = sound.map((s, i) => Math.sqrt((s + 0.01) * (words[i] + 0.01)));
  const sum = w.reduce((s, x) => s + x, 0);
  return w.map((x) => x / sum);
}
