import { features, soundScores, combine } from './match.js';

const $ = (id) => document.getElementById(id);
const STARTERS = ['रवि, कब आओगे?', 'चाय चाहिए', 'पानी दे दो', 'पैर में दर्द है', 'दवाई दे दो', 'तुम्हारी याद आती है'];

// ---- Storage: phrases and recordings live only in this browser ----
const db = await new Promise((ok, no) => {
  const r = indexedDB.open('phir-se-bolo', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('phrases', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const store = (mode, fn) => new Promise((ok, no) => {
  const q = fn(db.transaction('phrases', mode).objectStore('phrases'));
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
const save = (p) => store('readwrite', (s) => s.put(p));
let phrases = (await store('readonly', (s) => s.getAll())).sort((a, b) => a.at - b.at);
const newPhrase = (text, at = Date.now()) => ({ id: crypto.randomUUID(), at, text, takes: [], heard: [] });
if (!phrases.length) {
  phrases = STARTERS.map((t, i) => newPhrase(t, i));
  await Promise.all(phrases.map(save));
}
$('lang').value = localStorage.lang || 'hi-IN';
$('lang').onchange = () => { localStorage.lang = $('lang').value; };

// ---- Recording: 16 kHz mono ----
let mic;
async function openMic() {
  if (mic) return mic;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext(); // Firefox needs the microphone's own rate
  const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
    process([i]) { if (i[0]) this.port.postMessage(i[0].slice()); return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap');
  ctx.createMediaStreamSource(stream).connect(tap);
  mic = { ctx, tap };
  return mic;
}
async function to16k(pcm, rate) {
  if (rate === 16000 || !pcm.length) return pcm;
  const off = new OfflineAudioContext(1, Math.ceil((pcm.length * 16000) / rate), 16000);
  const buf = off.createBuffer(1, pcm.length, rate);
  buf.copyToChannel(pcm, 0);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
function wav(pcm) {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const s = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return v.buffer;
}
/** Hold to record (mouse, touch, space or enter). */
function holdToRecord(button, status, done) {
  let chunks = null, held = false, timer;
  const start = async () => {
    if (held || button.disabled) return;
    held = true;
    try {
      const { ctx, tap } = await openMic();
      await ctx.resume();
      if (!held) { status.textContent = 'Microphone is ready. Hold the button and speak.'; return; }
      chunks = [];
      tap.port.onmessage = (e) => chunks?.push(e.data);
      button.classList.add('on');
      status.textContent = 'Listening...';
      timer = setTimeout(stop, 25_000);
    } catch { held = false; status.textContent = 'Please allow the microphone, then try again.'; }
  };
  const stop = async () => {
    held = false; clearTimeout(timer);
    if (!chunks) return;
    const got = chunks; chunks = null;
    button.classList.remove('on');
    const raw = new Float32Array(got.reduce((n, c) => n + c.length, 0));
    let at = 0; for (const c of got) { raw.set(c, at); at += c.length; }
    const pcm = await to16k(raw, mic.ctx.sampleRate);
    const sound = features(pcm);
    if (sound.length < 20) { status.textContent = "I couldn't hear that. Hold the button while speaking."; return; }
    button.disabled = true;
    try { await done(pcm, sound); } catch (e) { status.textContent = e.message; }
    button.disabled = false;
  };
  button.onpointerdown = (e) => { button.setPointerCapture(e.pointerId); start(); };
  button.onpointerup = button.onpointercancel = stop;
  button.oncontextmenu = (e) => e.preventDefault();
  button.onkeydown = (e) => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) { e.preventDefault(); start(); } };
  button.onkeyup = (e) => { if ([' ', 'Enter'].includes(e.key)) stop(); };
}

// ---- Server ----
async function post(path, body, type = 'application/json') {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': type }, body });
  const out = await r.json();
  if (!r.ok) throw new Error(out.error);
  return out;
}
const hear = async (pcm) => (await post(`/api/hear?lang=${$('lang').value}`, wav(pcm), 'audio/wav')).heard;
const voices = new Map();
async function speak(text) {
  const lang = $('lang').value, key = lang + text;
  if (!voices.has(key)) voices.set(key, (await post('/api/say', JSON.stringify({ text, lang }))).audio);
  await new Audio(`data:audio/wav;base64,${voices.get(key)}`).play();
}

// ---- Talk ----
const taught = () => phrases.filter((p) => p.takes.length);
function clearCards() { $('cards').replaceChildren(); $('ask').hidden = $('none').hidden = true; }
$('none').onclick = () => { clearCards(); $('status').textContent = 'Okay. Hold the button and say it again.'; };

holdToRecord($('mic'), $('status'), async (pcm, sound) => {
  clearCards();
  const known = taught();
  if (known.length < 2) { $('status').textContent = 'First, record at least two phrases under Teach.'; return; }
  $('status').textContent = 'Thinking...';
  const bySound = soundScores(sound, known);
  let heard = '', byWords = null;
  try {
    heard = await hear(pcm);
    if (heard) byWords = (await post('/api/guess', JSON.stringify({ heard, phrases: known.map(({ text, heard }) => ({ text, heard })) }))).probabilities;
  } catch (e) { console.warn('Using sound only:', e.message); }
  const best = combine(bySound, byWords).map((p, i) => [p, known[i]]).sort((a, b) => b[0] - a[0]).slice(0, 3);
  $('status').textContent = '';
  $('ask').hidden = $('none').hidden = false;
  for (const [, phrase] of best) {
    const card = Object.assign(document.createElement('button'), { className: 'card', textContent: phrase.text });
    let learned = false;
    card.onclick = async () => {
      document.querySelectorAll('.card').forEach((c) => c.classList.toggle('sent', c === card));
      if (!learned) { // every tap teaches the app how they say it
        learned = true;
        phrase.takes = [...phrase.takes, sound].slice(-8);
        phrase.heard = [...phrase.heard, heard].slice(-8);
        await save(phrase);
      }
      try { await speak(phrase.text); } catch (e) { $('status').textContent = e.message; }
    };
    $('cards').append(card);
  }
});

// ---- Teach ----
function drawList() {
  $('list').replaceChildren(...phrases.map((p) => {
    const li = document.createElement('li');
    const name = Object.assign(document.createElement('span'), { textContent: p.text });
    const rec = Object.assign(document.createElement('button'), { textContent: `Hold to record (${p.takes.length})` });
    const del = Object.assign(document.createElement('button'), { textContent: '✕', ariaLabel: `Delete ${p.text}` });
    holdToRecord(rec, $('teach-status'), async (pcm, sound) => {
      const heard = await hear(pcm).catch(() => '');
      p.takes.push(sound); p.heard.push(heard);
      await save(p);
      rec.textContent = `Hold to record (${p.takes.length})`;
      $('teach-status').textContent = p.takes.length < 2 ? 'Saved. Once more, please.' : 'Saved.';
    });
    del.onclick = async () => {
      if (!confirm(`Delete "${p.text}" and its recordings?`)) return;
      phrases = phrases.filter((x) => x !== p);
      await store('readwrite', (s) => s.delete(p.id)); drawList();
    };
    li.append(name, rec, del);
    return li;
  }));
}
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('new').value.trim();
  if (!text) return;
  const p = newPhrase(text); phrases.push(p); await save(p);
  $('new').value = ''; drawList();
};
for (const tab of ['talk', 'teach']) $(`tab-${tab}`).onclick = () => {
  for (const t of ['talk', 'teach']) { $(t).hidden = t !== tab; $(`tab-${t}`).setAttribute('aria-pressed', t === tab); }
};
drawList();
