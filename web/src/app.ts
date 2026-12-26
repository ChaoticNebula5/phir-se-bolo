import type { Call } from './call';

interface Phrase { id: string; at: number; lang: string; text: string; takes: string[]; heard: string[] }
interface Example { take: string; heard: string }
interface Guess extends Example { sure: boolean; guesses: { index: number; chance: number }[] }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>) =>
  Object.assign(document.createElement(tag), props);
const langMenu = $<HTMLSelectElement>('lang');
const STARTERS = ['रवि, कब आओगे?', 'चाय चाहिए', 'पानी दे दो', 'पैर में दर्द है', 'दवाई दे दो', 'तुम्हारी याद आती है'];

// ---- Storage: phrases and sound fingerprints live only in this browser ----
const db = await new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('phir-se-bolo-2', 1);
  r.onupgradeneeded = () => {
    const phrases = r.result.createObjectStore('phrases', { keyPath: 'id' });
    STARTERS.forEach((text, i) => phrases.add(newPhrase(text, 'hi-IN', i)));
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const store = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
  const q = fn(db.transaction('phrases', mode).objectStore('phrases'));
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
});
const save = (p: Phrase) => store('readwrite', (s) => s.put(p));
function newPhrase(text: string, lang: string, at = Date.now()): Phrase {
  return { id: crypto.randomUUID(), at, lang, text, takes: [], heard: [] };
}
let phrases = (await store<Phrase[]>('readonly', (s) => s.getAll())).sort((a, b) => a.at - b.at);
langMenu.value = localStorage.lang || 'hi-IN';
const inLanguage = () => phrases.filter((p) => p.lang === langMenu.value);

// ---- Recording: 16 kHz mono ----
let mic: { ctx: AudioContext; tap: AudioWorkletNode; stream: MediaStream } | undefined;
let call: Call | undefined;
async function openMic() {
  if (mic) return mic;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext(); // Firefox needs the microphone's own rate
  const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
    process([i]) { if (i[0]) this.port.postMessage(i[0].slice()); return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap');
  ctx.createMediaStreamSource(stream).connect(tap);
  mic = { ctx, tap, stream };
  return mic;
}
async function to16k(pcm: Float32Array<ArrayBuffer>, rate: number) {
  if (rate === 16000 || !pcm.length) return pcm;
  const off = new OfflineAudioContext(1, Math.ceil((pcm.length * 16000) / rate), 16000);
  const buf = off.createBuffer(1, pcm.length, rate);
  buf.copyToChannel(pcm, 0);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
/** Samples -> base64 WAV */
function wav(pcm: Float32Array) {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const s = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  let out = '';
  for (const b of new Uint8Array(v.buffer)) out += String.fromCharCode(b);
  return btoa(out);
}
/** Hold to record (mouse, touch, space or enter). */
function holdToRecord(button: HTMLButtonElement, status: HTMLElement, done: (audio: string) => Promise<void>) {
  let chunks: Float32Array[] | null = null, held = false, timer = 0;
  const start = async () => {
    if (held || button.disabled) return;
    held = true;
    try {
      const { ctx, tap } = await openMic();
      await ctx.resume();
      if (!held) { status.textContent = 'Microphone is ready. Hold the button and speak.'; return; }
      call?.quiet(true);
      chunks = [];
      tap.port.onmessage = (e) => chunks?.push(e.data);
      button.classList.add('on');
      status.textContent = 'Listening...';
      timer = window.setTimeout(stop, 9_000);
    } catch { held = false; status.textContent = 'Please allow the microphone, then try again.'; }
  };
  const stop = async () => {
    held = false; clearTimeout(timer);
    if (!chunks) return;
    const got = chunks; chunks = null;
    call?.quiet(false);
    button.classList.remove('on');
    const raw = new Float32Array(got.reduce((n, c) => n + c.length, 0));
    let at = 0; for (const c of got) { raw.set(c, at); at += c.length; }
    const pcm = await to16k(raw, mic!.ctx.sampleRate);
    button.disabled = true;
    try { await done(wav(pcm)); } catch (e) { status.textContent = (e as Error).message; }
    button.disabled = false;
  };
  button.onpointerdown = (e) => { button.setPointerCapture(e.pointerId); start(); };
  button.onpointerup = button.onpointercancel = () => void stop();
  button.oncontextmenu = (e) => e.preventDefault();
  button.onkeydown = (e) => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) { e.preventDefault(); start(); } };
  button.onkeyup = (e) => { if ([' ', 'Enter'].includes(e.key)) void stop(); };
}

// ---- Server ----
async function post<T>(path: string, body: object): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error ?? 'Something went wrong. Please try again.');
  return out;
}
const voices = new Map<string, string>();
async function speak({ text, lang }: Phrase) {
  const key = lang + text;
  if (!voices.has(key)) voices.set(key, (await post<{ audio: string }>('/api/say', { text, lang })).audio);
  const sound = `data:audio/wav;base64,${voices.get(key)}`;
  if (call && mic) await call.say({ text, lang }, await (await fetch(sound)).arrayBuffer(), mic.ctx);
  else await new Audio(sound).play();
}

// ---- Learning: keep the last 8 examples of each phrase ----
async function learn(p: Phrase, e: Example) {
  p.takes = [...p.takes, e.take].slice(-8);
  p.heard = [...p.heard, e.heard].slice(-8);
  await save(p);
}
async function unlearn(p: Phrase, e: Example) {
  const i = p.takes.lastIndexOf(e.take);
  if (i < 0) return;
  p.takes.splice(i, 1);
  p.heard.splice(i, 1);
  await save(p);
}

// ---- Talk ----
const status = $('status'), cards = $('cards');
let undo: (() => Promise<void>) | undefined; // takes back what the last tap taught
let attempt: Example | undefined; // the last thing they said, until we know what it meant
let asking = false;
function clearCards() {
  cards.replaceChildren();
  $('ask').hidden = $('none').hidden = true;
  undo = attempt = undefined;
  $('meant').hidden = true;
  if (asking) void call?.ask(); // never mind
  asking = false;
}
$('none').onclick = async () => {
  await undo?.();
  const missed = attempt;
  clearCards();
  drawList();
  if (missed && call?.hasCompany()) { attempt = missed; await askFamily(); }
  else status.textContent = 'Okay. Hold the button and say it again, or add the phrase under Teach.';
};

// ---- When every guess is wrong, the family can say what was meant ----
async function askFamily() {
  asking = true;
  $('meant').hidden = true;
  status.textContent = "I asked them what you meant. You can also hold the button and say it again.";
  await call?.ask(langMenu.value);
}
function familySays(text: string) {
  if (!attempt) return;
  asking = false;
  status.textContent = '';
  $('meant-text').textContent = text;
  $('meant').hidden = false;
}
$('no').onclick = askFamily;
$('yes').onclick = async () => {
  const text = $('meant-text').textContent!, said = attempt;
  if (!said) return;
  clearCards();
  let p = inLanguage().find((x) => x.text === text);
  if (!p) phrases.push(p = newPhrase(text, langMenu.value));
  await learn(p, said);
  drawList();
  status.textContent = p.takes.length < 2 ? 'Learned it. Record it once more under Teach, so I know it better.' : 'Learned it.';
  try { await speak(p); } catch (e) { status.textContent = (e as Error).message; }
};

holdToRecord($('mic'), status, async (audio) => {
  clearCards();
  const known = inLanguage().filter((p) => p.takes.length);
  if (known.length < 2) { status.textContent = 'First, record at least two phrases under Teach.'; return; }
  status.textContent = 'Thinking...';
  const result = await post<Guess>('/api/guess', {
    audio, lang: langMenu.value, phrases: known.map(({ text, takes, heard }) => ({ text, takes, heard })),
  });
  attempt = { take: result.take, heard: result.heard };
  status.textContent = result.sure ? '' : "I'm not sure. If it's none of these, tap the button below them.";
  $('ask').textContent = result.sure ? 'Did you mean...?' : 'Is it one of these?';
  $('ask').hidden = $('none').hidden = false;
  for (const { index } of result.guesses) {
    const phrase = known[index];
    const card = el('button', { className: 'card', textContent: phrase.text });
    card.onclick = async () => {
      if (!card.classList.contains('sent')) { // every tap teaches; tapping another card moves the lesson there
        for (const c of cards.children) c.classList.toggle('sent', c === card);
        const before = undo;
        undo = () => unlearn(phrase, result);
        await before?.();
        await learn(phrase, result);
        drawList();
      }
      try { await speak(phrase); } catch (e) { status.textContent = (e as Error).message; }
    };
    cards.append(card);
  }
});

// ---- Call: the family opens a link, and tapped phrases play into the call ----
const callStatus = $('call-status'), startButton = $<HTMLButtonElement>('call');
const callLink = () => `${location.origin}/join.html#${call?.code}`;
startButton.onclick = async () => {
  startButton.disabled = true;
  callStatus.textContent = 'Starting...';
  try {
    const { stream } = await openMic().catch(() => { throw new Error('Please allow the microphone, then try again.'); });
    const { startCall } = await import('./call');
    call = await startCall({
      mic: stream.getAudioTracks()[0],
      onStatus: (t) => { callStatus.textContent = t; },
      onMeant: familySays,
      onEnd: (why) => { call = undefined; asking = false; callStatus.textContent = why; $('in-call').hidden = true; startButton.hidden = false; },
    });
    $<HTMLInputElement>('link').value = callLink();
    startButton.hidden = true; $('in-call').hidden = false;
    status.textContent = '';
  } catch (e) { callStatus.textContent = (e as Error).message; }
  startButton.disabled = false;
};
$('share').onclick = async () => {
  const url = callLink();
  try {
    if (navigator.share) await navigator.share({ title: 'Join my call', url });
    else { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied'; setTimeout(() => { $('share').textContent = 'Send link'; }, 2000); }
  } catch (e) { if ((e as Error).name !== 'AbortError') $<HTMLInputElement>('link').select(); }
};
$('hang-up').onclick = () => call?.hangUp();

// ---- Teach ----
function drawList() {
  $('list').replaceChildren(...inLanguage().map((p) => {
    const li = el('li', {});
    const label = () => `Hold to record (${p.takes.length})`;
    const rec = el('button', { textContent: label() });
    const del = el('button', { textContent: '✕', ariaLabel: `Delete ${p.text}` });
    holdToRecord(rec, $('teach-status'), async (audio) => {
      await learn(p, await post<Example>('/api/learn', { audio, lang: p.lang }));
      rec.textContent = label();
      $('teach-status').textContent = p.takes.length < 2 ? 'Saved. Once more, please.' : 'Saved.';
    });
    del.onclick = async () => {
      if (!confirm(`Delete "${p.text}" and its recordings?`)) return;
      phrases = phrases.filter((x) => x !== p);
      await store('readwrite', (s) => s.delete(p.id));
      drawList();
    };
    li.append(el('span', { textContent: p.text }), rec, del);
    return li;
  }));
}
langMenu.onchange = () => { localStorage.lang = langMenu.value; clearCards(); drawList(); };
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const box = $<HTMLInputElement>('new'), text = box.value.trim();
  if (!text) return;
  const p = newPhrase(text, langMenu.value);
  phrases.push(p);
  await save(p);
  box.value = '';
  drawList();
};
for (const tab of ['talk', 'teach']) $(`tab-${tab}`).onclick = () => {
  for (const t of ['talk', 'teach']) { $(t).hidden = t !== tab; $(`tab-${t}`).setAttribute('aria-pressed', String(t === tab)); }
};
drawList();

