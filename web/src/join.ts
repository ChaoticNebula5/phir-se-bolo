// The family's page: open the link, tap Join, talk. Nothing to install.
import { startCall, type Call, type Phrase } from './call';
import { $, el, languageOptions, picture, post, translate } from './shared';

const join = $<HTMLButtonElement>('join'), leave = $('leave'), status = $('status'), said = $('said');
const asked = $<HTMLFormElement>('asked'), answer = $<HTMLInputElement>('answer'), hearIn = $<HTMLSelectElement>('hear-in');
const code = location.hash.slice(1);
let call: Call | undefined, speaker: AudioContext | undefined, latest = 0, theirLang = '';

hearIn.append(...languageOptions());
hearIn.value = localStorage.hearIn ?? '';
hearIn.onchange = () => { localStorage.hearIn = hearIn.value; call?.muteClear(!!hearIn.value); };

if (!/^[\w-]{16}$/.test(code)) {
  join.hidden = $('hear').hidden = true;
  status.textContent = 'This link is incomplete. Ask them to send it again.';
}
join.onclick = async () => {
  join.disabled = true;
  status.textContent = 'Connecting...';
  speaker ??= new AudioContext(); // phones only allow sound that starts from a tap
  void speaker.resume();
  let mic: MediaStream | undefined;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    status.textContent = 'Please allow the microphone, then tap Join again.';
    join.disabled = false;
    return;
  }
  const done = (why: string) => {
    asked.hidden = true;
    mic?.getTracks().forEach((t) => t.stop());
    call = undefined;
    status.textContent = why;
    leave.hidden = true; join.hidden = join.disabled = false;
    join.textContent = 'Join again';
  };
  try {
    call = await startCall({
      code, mic: mic.getAudioTracks()[0], onEnd: done, onPhrase: hear,
      onStatus: (t) => { status.textContent = t; },
      onAsk: (lang) => {
        asked.hidden = !lang;
        if (!lang) return;
        theirLang = lang;
        answer.value = '';
        answer.lang = hearIn.value || lang;
        answer.placeholder = `Type it in ${new Intl.DisplayNames('en', { type: 'language' }).of(answer.lang.split('-')[0])}`;
        asked.scrollIntoView({ block: 'center' });
      },
    });
    call.muteClear(!!hearIn.value);
    join.hidden = true; leave.hidden = false;
  } catch (e) { done((e as Error).message); }
};

/** Show the phrase, and when they chose another language, translate it and say it in that one. */
async function hear({ text, lang, pic }: Phrase) {
  const turn = ++latest, to = hearIn.value;
  const other = !!to && to !== lang;
  call?.muteClear(other);
  asked.hidden = $('hint').hidden = true;
  const words = el('span', { textContent: text, lang });
  const card = el('div', {});
  if (pic) card.append(picture(pic));
  card.append(words);
  said.prepend(card);
  while (said.children.length > 4) said.lastChild?.remove();
  if (!other) return;
  try {
    const translated = await translate(text, lang, to);
    words.textContent = translated; words.lang = to;
    card.append(el('small', { textContent: text, lang }));
    await say(translated, to, turn);
  } catch { await say(text, lang, turn).catch(() => { status.textContent = "The clear voice didn't play. Read the words above."; }); }
}
const voices = new Map<string, Promise<AudioBuffer>>();
let playing: AudioBufferSourceNode | undefined;
async function say(text: string, lang: string, turn: number) {
  const key = lang + text;
  if (!voices.has(key)) voices.set(key, (async () => {
    const { audio } = await post<{ audio: string }>('/api/say', { text, lang });
    return speaker!.decodeAudioData(await (await fetch(`data:audio/wav;base64,${audio}`)).arrayBuffer());
  })());
  const sound = await voices.get(key)!.catch((e) => { voices.delete(key); throw e; });
  if (turn !== latest || !call) return; // they've said something newer, or hung up
  playing?.stop();
  playing = speaker!.createBufferSource();
  playing.buffer = sound;
  playing.connect(speaker!.destination);
  playing.start();
}

asked.onsubmit = async (e) => {
  e.preventDefault();
  const text = answer.value.trim();
  if (!text) return;
  asked.hidden = true;
  await call?.meant(await translate(text, answer.lang, theirLang).catch(() => text));
};
$('dont-know').onclick = () => { asked.hidden = true; };
leave.onclick = () => call?.hangUp();
