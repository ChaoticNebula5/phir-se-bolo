// The family's page: open the link, tap Join, talk. Nothing to install.
import { startCall, type Call, type Phrase } from './call';
import { helpWords, TOPICS } from './languages';
import { $, el, languageOptions, picture, post, translate } from './shared';

const join = $<HTMLButtonElement>('join'), leave = $('leave'), status = $('status'), said = $('said');
const finding = $('finding'), hearIn = $<HTMLSelectElement>('hear-in');
const code = location.hash.slice(1);
let call: Call | undefined, speaker: AudioContext | undefined, latest = 0;

hearIn.append(...languageOptions());
hearIn.value = localStorage.hearIn ?? '';
hearIn.onchange = () => { localStorage.hearIn = hearIn.value; call?.muteClear(!!hearIn.value); call?.tellHearIn(); };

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
    finding.hidden = true;
    mic?.getTracks().forEach((t) => t.stop());
    call = undefined;
    status.textContent = why;
    leave.hidden = true; join.hidden = join.disabled = false;
    join.textContent = 'Join again';
  };
  try {
    call = await startCall({
      code, mic: mic.getAudioTracks()[0], onEnd: done, onPhrase: hear, hearIn: () => hearIn.value,
      onStatus: (t) => { status.textContent = t; },
      onFinding: (id) => {
        finding.hidden = id === null;
        if (id === null) return;
        $('hint').hidden = true;
        const topic = TOPICS.find((t) => t.id === id);
        $('finding-pic').replaceChildren(picture(topic?.pic));
        $('finding-about').textContent = topic ? `It's about ${topic.english}. You can help by asking something they can answer with yes or no.` : 'One moment, please.';
      },
    });
    call.muteClear(!!hearIn.value);
    join.hidden = true; leave.hidden = false;
  } catch (e) { done((e as Error).message); }
};

/** Show the phrase, and when they chose another language, translate it and say it in that one. */
async function hear({ text, lang, pic, own, heard }: Phrase) {
  const turn = ++latest, to = hearIn.value;
  playing?.stop();
  const ready = heard?.lang === to ? heard : undefined; // already in our language, in their own voice
  const other = !!to && to !== lang && !ready;
  call?.muteClear(other);
  finding.hidden = $('hint').hidden = true;
  const words = el('span', { textContent: ready?.text ?? text, lang: ready?.lang ?? lang });
  const card = el('div', {});
  if (pic) card.append(picture(pic));
  card.append(words);
  if (ready) card.append(el('small', { textContent: text, lang }));
  if (own && !other) card.append(el('small', { className: 'own', textContent: 'A computer copy of their own voice' }));
  said.prepend(card);
  while (said.children.length > 4) said.lastChild?.remove();
  if (!other) return;
  try {
    const translated = text === helpWords(lang) ? helpWords(to) : await translate(text, lang, to); // Mayura turned it into a question in Telugu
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

leave.onclick = () => call?.hangUp();
