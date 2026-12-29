import { type BackupPhrase, makeCopy, MAX_EXAMPLES, readCopy } from './backup';
import type { Call } from './call';
import { helpWords, LANGUAGES, message, type Message, STARTER_PICTURES, TOPICS } from './languages';
import { loadClip, mostTalking, readAudio, removeClip, saveClip, SHORTEST } from './own-voice';
import { guessPicture, PICTURES } from './pictures';
import { $, el, languageOptions, picture, post, translate } from './shared';

interface Phrase extends BackupPhrase { id: string; at: number }
interface Example { take: string; heard: string }
interface Guess extends Example { sure: boolean; guesses: { index: number; chance: number }[] }

const langMenu = $<HTMLSelectElement>('lang');
langMenu.append(...languageOptions());
langMenu.value = Object.hasOwn(LANGUAGES, localStorage.lang ?? '') ? localStorage.lang : 'hi-IN';
const words = () => LANGUAGES[langMenu.value];
const ui = (key: Message, values?: Record<string, string | number>) => message(langMenu.value, key, values);
const firstVisit = !localStorage.lang;
let cancelRecording = () => {};
let testing = false;
function localize() {
  document.documentElement.lang = langMenu.value;
  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n]')) node.textContent = ui(node.dataset.i18n as Message);
  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) node.ariaLabel = ui(node.dataset.i18nAria as Message);
  $('mic').ariaLabel = words().hold;
  $('help').replaceChildren(picture('help'), el('span', { textContent: helpWords(langMenu.value) }));
}

// ---- Storage: phrases and sound fingerprints live only in this browser ----
const db = await new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('phir-se-bolo-2', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('phrases', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const store = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
  const q = fn(db.transaction('phrases', mode).objectStore('phrases'));
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
});
const save = (p: Phrase) => store('readwrite', (s) => s.put(p));
const phraseKey = (p: BackupPhrase) => `${p.lang}:${p.text}`;
async function mergeCopy(copy: BackupPhrase[]) {
  // Read and write in one transaction. Keep the current UI untouched if the transaction aborts.
  const merged = await new Promise<Phrase[]>((ok, no) => {
    const tx = db.transaction('phrases', 'readwrite'), s = tx.objectStore('phrases'), all = s.getAll();
    const updates = new Map<string, Phrase>();
    tx.onabort = () => no(tx.error);
    tx.oncomplete = () => ok([...updates.values()]);
    all.onsuccess = () => {
      const existing = new Map<string, Phrase[]>();
      for (const p of (all.result as Phrase[]).sort((a, b) => a.at - b.at)) {
        const key = phraseKey(p), group = existing.get(key);
        if (group) group.push(p);
        else existing.set(key, [p]);
      }
      const append = (p: Phrase, added: BackupPhrase) => {
        p.takes = p.takes.concat(added.takes).slice(-MAX_EXAMPLES);
        p.heard = p.heard.concat(added.heard).slice(-MAX_EXAMPLES);
        if (added.pic && (!p.pic?.startsWith('data:image/') || added.pic.startsWith('data:image/'))) p.pic = added.pic;
      };
      for (const added of copy) {
        const key = phraseKey(added);
        let p = updates.get(key);
        if (!p) {
          const group = existing.get(key);
          p = group ? group[0] : newPhrase(added.text, added.lang);
          for (const duplicate of group?.slice(1) ?? []) { append(p, duplicate); s.delete(duplicate.id); }
          updates.set(key, p);
        }
        append(p, added);
      }
      for (const p of updates.values()) s.put(p);
    };
  });
  const byKey = new Map(merged.map((p) => [phraseKey(p), p]));
  const added = new Set(merged);
  phrases = phrases.filter((p) => {
    const changed = byKey.get(phraseKey(p));
    if (!changed) return true;
    if (changed.id !== p.id) return false;
    Object.assign(p, changed);
    added.delete(changed);
    return true;
  });
  for (const p of added) phrases.push(p);
}
function newPhrase(text: string, lang: string, at = Date.now()): Phrase {
  return { id: crypto.randomUUID(), at, lang, text, takes: [], heard: [], pic: guessPicture(text) };
}
let phrases = (await store<Phrase[]>('readonly', (s) => s.getAll())).sort((a, b) => a.at - b.at);
const inLanguage = () => phrases.filter((p) => p.lang === langMenu.value);
/** The first time a language is used, start it with a few phrases. */
async function addStarters() {
  const lang = langMenu.value, seen = `starters-${lang}`;
  if (localStorage[seen]) return;
  localStorage[seen] = 1;
  if (inLanguage().length) return;
  const starters = LANGUAGES[lang].starters.map((text, i) => ({ ...newPhrase(text, lang, i), pic: STARTER_PICTURES[i] }));
  phrases.push(...starters);
  for (const p of starters) await save(p);
}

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
  tap.port.onmessage = () => {}; // without this, everything heard before the first hold is kept and sent with it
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
function holdToRecord(button: HTMLButtonElement, status: HTMLElement, done: (audio: string, pcm: Float32Array) => Promise<void>, seconds = 9) {
  let chunks: Float32Array[] | null = null, held = false, timer = 0;
  const start = async () => {
    if (held || button.disabled) return;
    cancelRecording();
    cancelRecording = () => void stop(true);
    held = true;
    try {
      const { ctx, tap } = await openMic();
      await ctx.resume();
      if (!held) return;
      call?.quiet(true);
      chunks = [];
      tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (!chunks) return;
        chunks.push(data);
        if (chunks.length % 8) return;
        const loud = Math.min(1, Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length) * 6);
        button.style.setProperty('--level', loud.toFixed(2)); // the ring grows with their voice
      };
      button.classList.add('on');
      status.textContent = ui('listening');
      timer = window.setTimeout(() => void stop(), seconds * 1000);
    } catch { held = false; status.textContent = ui('micDenied'); }
  };
  const stop = async (cancelled = false) => {
    held = false; clearTimeout(timer);
    if (!chunks) return;
    const got = chunks; chunks = null;
    call?.quiet(false);
    button.classList.remove('on');
    button.style.removeProperty('--level');
    if (cancelled) { status.textContent = ui('cancelled'); return; }
    if (got.reduce((n, c) => n + c.length, 0) < mic!.ctx.sampleRate * 0.25) {
      status.textContent = ui('tooShort'); return;
    }
    button.disabled = true;
    const raw = new Float32Array(got.reduce((n, c) => n + c.length, 0));
    let at = 0; for (const c of got) { raw.set(c, at); at += c.length; }
    try {
      const pcm = await to16k(raw, mic!.ctx.sampleRate);
      await done(wav(pcm), pcm);
    } catch (e) { status.textContent = (e as Error).message; }
    finally { button.disabled = false; }
  };
  button.onpointerdown = (e) => { button.setPointerCapture(e.pointerId); start(); };
  button.onpointerup = () => void stop();
  button.onpointercancel = () => void stop(true);
  button.onlostpointercapture = () => { if (held) void stop(true); };
  button.onblur = () => { if (held) void stop(true); };
  button.oncontextmenu = (e) => e.preventDefault();
  button.onkeydown = (e) => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) { e.preventDefault(); start(); } };
  button.onkeyup = (e) => { if ([' ', 'Enter'].includes(e.key)) void stop(); };
}

// ---- The clear voice ----
const voices = new Map<string, string>();
async function playExampleAudio(ctx: AudioContext, audio: string) {
  const buffer = await ctx.decodeAudioData(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer);
  if (ctx.state === 'closed') return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
}
const bytes = async (audio: string) => (await fetch(`data:audio/wav;base64,${audio}`)).arrayBuffer();

let ownClip = await loadClip(); // with this, phrases are said in a copy of their own voice
let ownRest = 0; // when it fails, use the usual voice for a minute instead of making them wait each time
const own = new Map<string, Promise<string>>();
function inOwnVoice(text: string, lang: string) {
  const key = lang + text;
  if (!own.has(key)) {
    own.set(key, post<{ audio: string }>('/api/own-voice', { text, lang, audio: ownClip, agreed: true }).then((r) => r.audio));
    own.get(key)!.catch(() => own.delete(key));
  }
  return own.get(key)!;
}
/** The phrase in their own voice, and in the family's language too if they chose another one. */
async function ownVoice(text: string, lang: string, justForThem = false) {
  if (Date.now() < ownRest && !own.has(lang + text)) throw new Error('resting');
  const to = justForThem ? '' : call?.familyWants() ?? '';
  const inTheirs = async () => {
    const translated = await translate(text, lang, to);
    return { text: translated, lang: to, audio: await inOwnVoice(translated, to) };
  };
  try {
    const [audio, heard] = await Promise.race([
      Promise.all([inOwnVoice(text, lang), to !== lang && Object.hasOwn(LANGUAGES, to) ? inTheirs() : undefined]),
      new Promise<never>((_, no) => setTimeout(no, 5000)),
    ]);
    return { audio, heard };
  } catch (e) { ownRest = Date.now() + 60_000; throw e; }
}
/** Say a phrase, into the call too unless it's just for them to check. The button moves while it speaks. */
async function speak({ text, lang, pic }: BackupPhrase, button: HTMLElement, note = status, justForThem = false, example?: AudioContext) {
  const key = lang + text;
  button.ariaBusy = 'true';
  try {
    const mine = ownClip && !example ? await ownVoice(text, lang, justForThem).catch(() => { note.textContent = ui('ownBusy'); }) : undefined;
    if (!mine && !voices.has(key)) voices.set(key, (await post<{ audio: string }>('/api/say', { text, lang })).audio);
    const audio = mine?.audio ?? voices.get(key)!;
    if (example) await playExampleAudio(example, audio);
    else {
      const heard = mine?.heard;
      if (call) await call.say(
        { text, lang, pic: pic?.startsWith('data:') ? undefined : pic, own: !!mine, translated: heard && { text: heard.text, lang: heard.lang } },
        await bytes(audio), justForThem, heard && await bytes(heard.audio),
      );
      else await new Audio(`data:audio/wav;base64,${audio}`).play();
    }
    button.classList.add('saying');
    setTimeout(() => button.classList.remove('saying'), (audio.length * 0.75) / 48_000 * 1000); // 24 kHz, 2 bytes each
  } catch (e) { if (example?.state !== 'closed') note.textContent = (e as Error).message; }
  button.ariaBusy = 'false';
}

// ---- Learning: keep the last 8 examples of each phrase ----
async function learn(p: Phrase, e: Example) {
  const updated = { ...p, takes: [...p.takes, e.take].slice(-MAX_EXAMPLES), heard: [...p.heard, e.heard].slice(-MAX_EXAMPLES) };
  await save(updated);
  Object.assign(p, updated);
}
async function forget(p: Phrase) {
  phrases = phrases.filter((x) => x !== p);
  await store('readwrite', (s) => s.delete(p.id));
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
let finding = false; // the family is being told to wait
let exampleAudio: AudioContext | undefined;
let guessVersion = 0;
type Part = 'guesses' | 'find' | 'suggested';
/** Show the guesses, the topics or the ideas for one topic. With nothing, all phrases. */
function show(part?: Part) {
  for (const p of ['guesses', 'find', 'suggested'] as const) $(p).hidden = p !== part;
  $('all').hidden = part === 'guesses' || part === 'suggested';
  $('tell').hidden = part !== 'find' && part !== 'suggested';
  $('back').hidden = !part;
  $('talk').classList.toggle('answering', !!part);
}
function startOver() {
  guessVersion++;
  helpStatus.textContent = '';
  if (exampleAudio) {
    void exampleAudio.close();
    exampleAudio = undefined;
    $('talk').classList.remove('example');
  }
  cards.replaceChildren();
  drawBoard();
  show();
  undo = attempt = undefined;
  if (finding) void call?.finding(null); // never mind
  finding = false;
}
$('back').onclick = () => { startOver(); status.textContent = ''; };
/** They tapped a phrase. Right after they said something, that also teaches what it meant. */
async function choose(button: HTMLElement, p: Phrase) {
  const said = attempt;
  if (said && !button.classList.contains('sent')) { // tapping another card moves the lesson there
    for (const b of $('talk').querySelectorAll('.sent')) b.classList.remove('sent');
    button.classList.add('sent');
    const before = undo;
    undo = undefined;
    await before?.();
    const isNew = !phrases.includes(p);
    if (isNew) phrases.push(p);
    undo = async () => {
      await unlearn(p, said);
      if (isNew) await forget(p);
    };
    await learn(p, said);
    drawList();
    if (finding || $('guesses').hidden) status.textContent = ui(p.takes.length < 2 ? 'learnedMore' : 'learned');
    finding = false; // hearing the phrase tells the family
  }
  await speak(p, button);
}
/** A phrase, with a button to listen to it before it goes into the call. */
function phraseRow(p: BackupPhrase, choosePhrase: (button: HTMLElement) => Promise<void>, example?: AudioContext) {
  const card = el('button', { className: 'card', lang: p.lang });
  card.append(picture(p.pic), el('span', { textContent: p.text }));
  card.onclick = () => choosePhrase(card);
  const listen = el('button', { className: 'listen', ariaLabel: ui('listenFirst', { text: p.text }), innerHTML: icon('sound') });
  listen.onclick = () => speak(p, listen, status, true, example);
  const row = el('div', { className: 'guess' });
  row.append(card, listen);
  return row;
}
function pictureTile(pic: string | undefined, text: string) {
  const tile = el('button', { lang: langMenu.value });
  tile.append(picture(pic), el('span', { textContent: text }));
  return tile;
}
function drawBoard() {
  $('hold').textContent = words().hold;
  for (const id of ['hold', 'ask', 'none', 'about', 'topic-name']) $(id).lang = langMenu.value;
  $('about').textContent = words().about;
  $('hold-en').hidden = langMenu.value === 'en-IN';
  $('ask').textContent = words().ask;
  $('none').textContent = words().none;
  $('intro').hidden = testing || inLanguage().some((p) => p.takes.length > 1);
  $('test-help').hidden = !testing;
  $('talk').classList.toggle('untrained', !inLanguage().some((p) => p.takes.length) && !testing);
  $('board').replaceChildren(...inLanguage().map((p) => {
    const tile = pictureTile(p.pic, p.text);
    tile.onclick = () => choose(tile, p);
    return tile;
  }));
}

// ---- "I need help": always there, and only speaks. It never teaches anything or closes the guesses ----
const help = $('help'), helpStatus = $('help-status');
const helpPhrase = (): BackupPhrase => ({ lang: langMenu.value, text: helpWords(langMenu.value), pic: 'help', takes: [], heard: [] });
const helpClips = new Map<string, Promise<void>>(); // on their way
/** Get the clear voice where speak() looks for it. During a call this happens before the first tap. */
function fetchHelp({ lang, text }: BackupPhrase) {
  if (ownClip) void ownVoice(text, lang).catch(() => {});
  const key = lang + text;
  if (voices.has(key)) return Promise.resolve();
  if (!helpClips.has(key)) helpClips.set(key, post<{ audio: string }>('/api/say', { text, lang })
    .then(({ audio }) => { voices.set(key, audio); }).finally(() => helpClips.delete(key)));
  return helpClips.get(key)!;
}
help.onclick = async () => {
  if (help.ariaBusy === 'true' || help.classList.contains('saying')) return; // a shaky hand often taps twice
  const p = helpPhrase();
  let read = false; // they got the words without the voice
  help.ariaBusy = 'true';
  helpStatus.textContent = '';
  try {
    await Promise.race([fetchHelp(p), new Promise((_, no) => setTimeout(no, 5000))]);
    await speak(p, help, helpStatus, false, call ? undefined : exampleAudio);
  } catch { // no voice, or too slow
    if (call?.hasCompany()) read = await call.show(p).then(() => true, () => false);
    helpStatus.textContent = ui(read ? 'helpRead' : 'helpFailed');
    help.ariaBusy = 'false';
  }
  if (!finding || (helpStatus.textContent && !read)) return;
  finding = false; // the phrase replaced "finding the right words" on the family's screen
  if (status.textContent === ui('familyFinding')) status.textContent = '';
};

// ---- When every guess is wrong, only they know what they meant, so they find it themselves: ----
// one of their phrases, or a topic and then an idea for it
$('none').onclick = async () => {
  const before = undo;
  undo = undefined;
  await before?.();
  drawAll();
  findWords();
};
function findWords() {
  $<HTMLDetailsElement>('tell').open = false;
  $<HTMLInputElement>('tell-text').value = '';
  $('topics').replaceChildren(...TOPICS.map((topic, i) => {
    const tile = pictureTile(topic.pic, words().topics[i]);
    tile.onclick = () => suggest(i);
    return tile;
  }));
  drawBoard();
  show('find');
  finding = !!call?.hasCompany();
  status.textContent = finding ? ui('familyFinding') : '';
  if (finding) void call?.finding('');
}
/** Phrases about one topic, the closest in sound first. "More ideas" adds new ones from Sarvam. */
async function suggest(i: number, more = false) {
  const topic = TOPICS[i], usual = words().usual[i], lang = langMenu.value, said = attempt;
  if (!more) {
    seen.clear();
    if (call?.hasCompany()) { finding = true; void call.finding(topic.id); }
  }
  const mine = usual.filter((text) => !seen.has(text));
  $<HTMLButtonElement>('more').disabled = true;
  status.textContent = ui('thinking');
  const texts = await Promise.race([
    post<{ phrases: string[] }>('/api/ideas', { lang, topic: topic.id, heard: said?.heard ?? '', phrases: mine, more }).then((r) => r.phrases, () => mine),
    new Promise<string[]>((done) => setTimeout(done, 5000, mine)), // slow? ours will do, in any order
  ]);
  $<HTMLButtonElement>('more').disabled = false;
  if (attempt !== said || $(more ? 'suggested' : 'find').hidden) return; // they went back, or spoke again
  const fresh = texts.filter((text) => !seen.has(text)).slice(0, 6);
  status.textContent = fresh.length ? '' : ui('noIdeas');
  if (!fresh.length && more) return;
  fresh.forEach((text) => seen.add(text));
  $('topic-name').textContent = words().topics[i];
  $('ideas').replaceChildren(...fresh.map((text) => {
    const known = inLanguage().find((p) => p.text === text);
    const pic = topic.pics[usual.indexOf(text)] ?? guessPicture(text);
    const p = known ?? { ...newPhrase(text, lang), pic: pic === 'say' ? topic.pic : pic };
    return phraseRow(p, (button) => choose(button, p));
  }));
  $('more').onclick = () => suggest(i, true);
  show('suggested');
  $('suggested').scrollIntoView({ block: 'nearest' });
}
const seen = new Set<string>(); // ideas already shown for this topic
$('other-topics').onclick = findWords;
$('tell-form').onsubmit = async (e) => {
  e.preventDefault();
  const typed = $<HTMLInputElement>('tell-text').value.trim(), said = attempt;
  if (!typed || !said) return;
  const text = await inTheirLetters(typed);
  startOver();
  let p = inLanguage().find((x) => x.text === text);
  if (!p) phrases.push(p = newPhrase(text, langMenu.value));
  await learn(p, said);
  drawAll();
  status.textContent = ui(p.takes.length < 2 ? 'learnedMore' : 'learned');
  await speak(p, $('board').children[inLanguage().indexOf(p)] as HTMLElement);
};
/** "chashma de do" -> "चश्मा दे दो". If that fails, keep it as typed. */
const inTheirLetters = (text: string) => translate(text, langMenu.value, langMenu.value).catch(() => text);

const guess = (lang: string, audio: string, phrases: BackupPhrase[]) => post<Guess>('/api/guess', {
  audio, lang, phrases: phrases.map(({ text, takes, heard }) => ({ text, takes, heard })),
});

$('try-example').onclick = async () => {
  open('talk');
  startOver();
  // Unlock playback in the tap handler, before fetching anything (including on Safari).
  const ctx = exampleAudio = new AudioContext();
  $('talk').classList.add('example');
  $('back').hidden = false;
  status.textContent = ui('loadingExample');
  try {
    await ctx.resume();
    const response = await fetch('/example.json');
    if (!response.ok) throw new Error(ui('exampleFailed'));
    const { lang, audio, phrases: samples } = await response.json() as {
      lang: string; audio: string; phrases: Omit<BackupPhrase, 'lang'>[];
    };
    if (exampleAudio !== ctx) return;
    const phrases = samples.map((p) => ({ ...p, lang }));
    status.textContent = ui('exampleHelp');
    const [result] = await Promise.all([guess(lang, audio, phrases), playExampleAudio(ctx, audio)]);
    if (exampleAudio !== ctx) return;
    cards.replaceChildren(...result.guesses.map(({ index }) => {
      const p = phrases[index];
      return phraseRow(p, (button) => speak(p, button, status, true, ctx), ctx);
    }));
    show('guesses');
  } catch (e) {
    if (exampleAudio !== ctx) return;
    startOver();
    status.textContent = (e as Error).message;
  }
};

holdToRecord($('mic'), status, async (audio) => {
  startOver();
  const known = inLanguage().filter((p) => p.takes.length);
  if (!known.length) { status.textContent = ui('firstTeach'); return; }
  status.textContent = ui('thinking');
  const version = guessVersion;
  const result = await guess(langMenu.value, audio, known);
  if (exampleAudio || version !== guessVersion) return;
  attempt = { take: result.take, heard: result.heard };
  status.textContent = result.sure ? '' : ui('unsure');
  cards.replaceChildren(...result.guesses.map(({ index }) => {
    const p = known[index];
    return phraseRow(p, (button) => choose(button, p));
  }));
  show('guesses');
  const first = known[result.guesses[0].index];
  if (ownClip && result.sure) void ownVoice(first.text, first.lang).catch(() => {}); // likely the next tap, so get it ready
});

// ---- Call: the family opens a link, and tapped phrases play into the call ----
const callStatus = $('call-status'), startButton = $<HTMLButtonElement>('call');
const callLink = () => `${location.origin}/join.html#${call?.code}`;
startButton.onclick = async () => {
  startButton.disabled = true;
  callStatus.textContent = ui('starting');
  try {
    const { stream, ctx } = await openMic().catch(() => { throw new Error(ui('micDenied')); });
    void fetchHelp(helpPhrase()).catch(() => {}); // so the first tap is quick
    const { startCall } = await import('./call');
    call = await startCall({
      mic: stream.getAudioTracks()[0], ctx,
      onStatus: (t) => {
        callStatus.textContent = callMessage(t);
        const joined = !!call?.hasCompany();
        if (joined && !$('callbar').classList.contains('joined')) {
          status.textContent = ui('justTalk');
          if (ownClip) setTimeout(() => void fetchHelp(helpPhrase()).catch(() => {}), 1000); // in the family's language too, once we know it
        }
        $('callbar').classList.toggle('joined', joined);
      },
      onEnd: (why) => { call = undefined; finding = false; callStatus.textContent = callMessage(why); $('in-call').hidden = true; startButton.hidden = false; $('callbar').classList.remove('joined'); },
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
    if (navigator.share) await navigator.share({ title: ui('joinTitle'), url });
    else { await navigator.clipboard.writeText(url); $('share').textContent = ui('copied'); setTimeout(() => { $('share').textContent = ui('share'); }, 2000); }
  } catch (e) { if ((e as Error).name !== 'AbortError') $<HTMLInputElement>('link').select(); }
};
$('hang-up').onclick = () => call?.hangUp();

// ---- Teach ----
const teachStatus = $('teach-status');
const copyFile = $<HTMLInputElement>('copy-file'), openCopy = $<HTMLButtonElement>('open-copy');
$('save-copy').onclick = () => {
  try {
    const url = URL.createObjectURL(makeCopy(phrases));
    el('a', { href: url, download: 'phir-se-bolo-copy.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (e) { teachStatus.textContent = (e as Error).message; }
};
openCopy.onclick = () => copyFile.click();
copyFile.onchange = async () => {
  const file = copyFile.files?.[0];
  copyFile.value = '';
  if (!file) return;
  openCopy.disabled = true;
  try {
    const copy = await readCopy(file);
    try {
      await mergeCopy(copy);
    } catch {
      throw new Error(ui('copyFailed'));
    }
    startOver();
    drawList();
    teachStatus.textContent = ui('copyOpened');
  } catch (e) { teachStatus.textContent = (e as Error).message; }
  finally { openCopy.disabled = false; }
};

// ---- Their own voice, from an old recording ----
const ownStatus = $('own-status'), ownFile = $<HTMLInputElement>('own-file'), ownAgree = $<HTMLInputElement>('own-agree');
function drawOwn() { $('own-add').hidden = !!ownClip; $('own-ready').hidden = !ownClip; }
async function setClip(clip?: string) {
  await (clip ? saveClip(clip) : removeClip());
  ownClip = clip;
  ownRest = 0;
  own.clear();
  ownAgree.checked = false;
  drawOwn();
}
async function useRecording(all: Float32Array) {
  if (!ownAgree.checked) { ownStatus.textContent = ui('ownNeedsYes'); return; }
  const { pcm, seconds } = mostTalking(all);
  if (seconds < SHORTEST) { ownStatus.textContent = ui('ownShort'); return; }
  await setClip(wav(pcm));
  ownStatus.textContent = ui('ownOn');
}
ownAgree.onchange = () => { ownStatus.textContent = ''; };
$('own-choose').onclick = () => { if (ownAgree.checked) ownFile.click(); else ownStatus.textContent = ui('ownNeedsYes'); };
ownFile.onchange = async () => {
  const file = ownFile.files?.[0];
  ownFile.value = '';
  if (!file) return;
  ownStatus.textContent = ui('thinking');
  await readAudio(file).then(useRecording).catch(() => { ownStatus.textContent = ui('ownFailed'); });
};
holdToRecord($('own-record'), ownStatus, (_audio, pcm) => useRecording(pcm), 14);
$('own-hear').onclick = () => { const p = inLanguage()[0] ?? newPhrase(words().starters[0], langMenu.value); void speak(p, $('own-hear'), ownStatus, true); };
$('own-remove').onclick = async () => { await setClip(); ownStatus.textContent = ui('ownRemoved'); };
drawOwn();

const icon = (name: string) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
function drawList() {
  $('list').replaceChildren(...inLanguage().map((p) => {
    const li = el('li', {});
    const pick = el('button', { className: 'pick', ariaLabel: ui('changePicture', { text: p.text }) });
    pick.append(picture(p.pic));
    pick.onclick = () => choosePicture(p);
    const rec = el('button', {});
    const label = () => {
      const n = p.takes.length;
      rec.className = n < 2 ? 'rec' : 'rec known';
      rec.innerHTML = icon('mic') + ui(n === 0 ? 'record' : n === 1 ? 'recordAgain' : 'recorded', { n });
    };
    label();
    holdToRecord(rec, teachStatus, async (audio) => {
      teachStatus.textContent = ui('thinking');
      await learn(p, await post<Example>('/api/learn', { audio, lang: p.lang }));
      label();
      drawBoard();
      teachStatus.textContent = ui('saved') + ' ' + ui(p.takes.length < 2 ? 'secondHelp' : 'readyHelp');
    });
    const bin = el('button', { className: 'bin', ariaLabel: ui('delete', { text: p.text }), innerHTML: icon('bin') });
    bin.onclick = async () => {
      if (!confirm(ui('confirmDelete', { text: p.text }))) return;
      await forget(p);
      drawAll();
    };
    li.append(pick, el('span', { className: 'text', textContent: p.text, lang: p.lang }), bin, rec);
    return li;
  }));
}
function drawAll() { drawList(); drawBoard(); }
langMenu.onchange = async () => {
  cancelRecording();
  localStorage.lang = langMenu.value;
  lessonPhrase = undefined;
  spoken = [];
  drawSpoken();
  localize();
  if (call) void fetchHelp(helpPhrase()).catch(() => {});
  startOver();
  status.textContent = teachStatus.textContent = ownStatus.textContent = '';
  await addStarters();
  drawAll();
  if (!$('lesson').hidden) drawLesson();
};
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const box = $<HTMLInputElement>('new'), typed = box.value.trim();
  if (!typed) return;
  box.value = '';
  const p = newPhrase(await inTheirLetters(typed), langMenu.value);
  phrases.push(p);
  await save(p);
  drawAll();
  teachStatus.textContent = ui('added', { text: p.text });
  $('list').lastElementChild?.scrollIntoView({ block: 'center' });
};

// ---- Teach by talking: a family member says the phrases, checks them, then adds them ----
let spoken: string[] = []; // heard but not saved yet
const listStatus = $('list-status');
const bare = (text: string) => text.replace(/[\s.,?!।]+/g, ' ').trim().toLowerCase();
function drawSpoken() {
  listStatus.textContent = '';
  $('spoken').hidden = !spoken.length;
  $('spoken-list').replaceChildren(...spoken.map((text) => {
    const li = el('li', {});
    const bin = el('button', { className: 'bin', ariaLabel: ui('delete', { text }), innerHTML: icon('bin') });
    bin.onclick = () => { spoken = spoken.filter((t) => t !== text); drawSpoken(); };
    li.append(picture(guessPicture(text)), el('span', { className: 'text', textContent: text, lang: langMenu.value }), bin);
    return li;
  }));
}
/** Without the ones we already have. */
function onlyNew(texts: string[]) {
  const have = new Set(inLanguage().map((p) => bare(p.text)));
  return texts.filter((text) => !have.has(bare(text)) && have.add(bare(text)));
}
holdToRecord($('say-list'), listStatus, async (audio) => {
  const lang = langMenu.value;
  listStatus.textContent = ui('thinking');
  const { phrases: texts } = await post<{ phrases: string[] }>('/api/list', { audio, lang });
  if (lang !== langMenu.value) return;
  const before = spoken.length;
  spoken = onlyNew([...spoken, ...texts]); // saying more adds to the list
  drawSpoken();
  if (!texts.length) listStatus.textContent = ui('listEmpty');
  else if (spoken.length <= before) listStatus.textContent = ui('listKnown');
  else $('spoken').scrollIntoView({ block: 'nearest' });
}, 25);
$('add-list').onclick = async () => {
  const added = onlyNew(spoken).map((text, i) => newPhrase(text, langMenu.value, Date.now() + i));
  spoken = [];
  drawSpoken();
  for (const p of added) { phrases.push(p); await save(p); }
  drawAll();
  listStatus.textContent = ui('listAdded');
};

// ---- Pictures: one of our drawings, or their own photo, which never leaves this device ----
const pics = $<HTMLDialogElement>('pics'), photo = $<HTMLInputElement>('photo');
let choosing: Phrase | undefined;
function choosePicture(p: Phrase) { choosing = p; pics.showModal(); }
async function setPicture(pic: string) {
  if (choosing) { choosing.pic = pic; await save(choosing); }
  pics.close();
  drawAll();
}
$('pic-grid').append(...Object.entries(PICTURES).map(([id, { name }]) => {
  const b = el('button', { ariaLabel: name });
  b.append(picture(id));
  b.onclick = () => setPicture(id);
  return b;
}));
$('pics-close').onclick = () => pics.close();
photo.onchange = async () => {
  const file = photo.files?.[0];
  photo.value = '';
  if (!file) return;
  try {
    const image = await createImageBitmap(file), side = Math.min(image.width, image.height), size = 320;
    const canvas = el('canvas', { width: size, height: size });
    canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
    await setPicture(canvas.toDataURL('image/jpeg', 0.85));
  } catch { pics.close(); teachStatus.textContent = ui('photoFailed'); }
};

// ---- One phrase, two saved takes, then a fresh test ----
let lessonPhrase: Phrase | undefined;
function drawLesson() {
  const p = lessonPhrase, n = Math.min(p?.takes.length ?? 0, 2);
  $('lesson-title').textContent = ui(p ? 'recordTitle' : 'choosePhrase');
  $('lesson-help').textContent = ui(!p ? 'chooseHelp' : n === 0 ? 'recordHelp' : n === 1 ? 'secondHelp' : 'readyHelp');
  $('lesson-choices').hidden = !!p;
  $('lesson-record').hidden = !p;
  $('lesson-leave').textContent = ui(n ? 'leaveLesson' : 'skipLesson');
  $('lesson-status').textContent = '';
  if (!p) {
    $('lesson-choices').replaceChildren(...inLanguage().map((p) => {
      const tile = pictureTile(p.pic, p.text);
      tile.onclick = () => {
        lessonPhrase = p;
        localStorage.lessonPhrase = p.id;
        drawLesson();
      };
      return tile;
    }));
    return;
  }
  $('lesson-phrase').replaceChildren(picture(p.pic), el('h2', { textContent: p.text, lang: p.lang }));
  $('lesson-count').textContent = ui('progress', { n });
  $<HTMLProgressElement>('lesson-progress').value = n;
  $('lesson-mic-label').textContent = ui(n ? 'recordAgain' : 'record');
  $('lesson-mic').hidden = n >= 2;
  $('lesson-test').hidden = n < 2;
}
holdToRecord($('lesson-mic'), $('lesson-status'), async (audio) => {
  const p = lessonPhrase;
  if (!p) return;
  $('lesson-status').textContent = ui('thinking');
  await learn(p, await post<Example>('/api/learn', { audio, lang: p.lang }));
  drawAll();
  if (lessonPhrase === p && !$('lesson').hidden) {
    drawLesson();
    $('lesson-status').textContent = ui('saved');
    if (p.takes.length >= 2) $('lesson-test').focus();
  }
});
function beginLesson() {
  lessonPhrase = inLanguage().find((p) => p.id === localStorage.lessonPhrase);
  open('lesson');
  drawLesson();
}
function testPhrase() {
  testing = true;
  open('talk');
  startOver();
  status.textContent = '';
  $('mic').focus();
}
$('lesson-test').onclick = testPhrase;
$('lesson-change').onclick = () => { cancelRecording(); lessonPhrase = undefined; delete localStorage.lessonPhrase; drawLesson(); };
$('lesson-leave').onclick = () => open('talk');
$('start').onclick = beginLesson;
$('continue').onclick = () => { localStorage.lang = langMenu.value; beginLesson(); };
$('welcome-example').onclick = () => $('try-example').click();

function callMessage(value: string) {
  const keys: Record<string, Message> = {
    'Waiting for them to join...': 'waiting',
    'They left the call. Waiting for them to come back...': 'waitingReturn',
    'Connection lost. Reconnecting...': 'reconnecting', 'Tap here to hear them': 'hearThem',
    'Call ended.': 'callEnded', 'Nobody was on the call, so it ended.': 'aloneEnded',
    'The call was cut off. Please start it again.': 'cutOff',
  };
  if (keys[value]) return ui(keys[value]);
  return value.startsWith('On a call, ') ? ui('onCall', { time: value.slice(11) }) : value;
}
function open(tab: string) {
  cancelRecording();
  startOver();
  status.textContent = '';
  if (tab !== 'talk') testing = false;
  for (const t of ['welcome', 'lesson', 'talk', 'teach']) $(t).hidden = t !== tab;
  $('help-bar').hidden = tab !== 'talk';
  for (const t of ['talk', 'teach']) $(`tab-${t}`).setAttribute('aria-pressed', String(t === tab));
  $('main-nav').hidden = tab === 'welcome' || tab === 'lesson';
  drawBoard();
  scrollTo(0, 0);
}
for (const tab of ['talk', 'teach']) $(`tab-${tab}`).onclick = () => { testing = false; open(tab); };
window.addEventListener('pagehide', () => cancelRecording());
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelRecording(); });
await addStarters();
for (const p of phrases) p.pic ??= STARTER_PICTURES[LANGUAGES[p.lang].starters.indexOf(p.text)] ?? guessPicture(p.text); // saved before there were pictures
localize();
drawAll();
open(firstVisit && !phrases.some((p) => p.takes.length) ? 'welcome' : 'talk');
// Best effort only: a browser may refuse persistence. Backups remain available under Teach.
void navigator.storage?.persist?.().catch(() => {});
