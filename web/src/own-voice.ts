// An old recording of the person, from when their speech was clear. Kept only on this device,
// in a database of its own so the taught phrases are never at risk.
const RATE = 16_000, FRAME = RATE / 10, LONGEST = 14 * RATE;
export const SHORTEST = 6; // seconds. Sarvam suggests 10 to 15
const MAX_BYTES = 25 * 1024 * 1024;

const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
  const r = indexedDB.open('phir-se-bolo-voice', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('clip');
  r.onerror = () => no(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction('clip', mode), q = fn(tx.objectStore('clip'));
    tx.oncomplete = () => { r.result.close(); ok(q.result); };
    tx.onabort = () => { r.result.close(); no(tx.error); };
  };
});
/** Base64 WAV, 16 kHz. */
export const loadClip = () => run<string | undefined>('readonly', (s) => s.get(1)).catch(() => undefined);
export const saveClip = (clip: string) => run('readwrite', (s) => s.put(clip, 1));
export const removeClip = () => run('readwrite', (s) => s.delete(1));

/** The part of a recording with the most talking in it, up to 14 seconds. */
export function mostTalking(pcm: Float32Array) {
  const loud: number[] = [];
  for (let at = 0; at + FRAME <= pcm.length; at += FRAME) {
    let sum = 0;
    for (let i = at; i < at + FRAME; i++) sum += pcm[i] ** 2;
    loud.push(Math.sqrt(sum / FRAME));
  }
  const quiet = loud.reduce((a, b) => Math.max(a, b), 0) * 0.08;
  const talks = loud.map((x) => Number(x > 0.002 && x > quiet)), size = Math.min(talks.length, LONGEST / FRAME);
  let now = talks.slice(0, size).reduce((a, b) => a + b, 0), best = now, start = 0;
  for (let i = size; i < talks.length; i++) {
    now += talks[i] - talks[i - size];
    if (now > best) { best = now; start = i - size + 1; }
  }
  return { pcm: pcm.slice(start * FRAME, (start + size) * FRAME), seconds: best / 10 };
}
export async function readAudio(file: File) {
  if (file.size > MAX_BYTES) throw new Error('too large');
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer()); // also resamples
  const mono = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) sound.getChannelData(c).forEach((x, i) => { mono[i] += x / sound.numberOfChannels; });
  return mono;
}
