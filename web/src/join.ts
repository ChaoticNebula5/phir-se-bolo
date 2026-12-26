// The family's page: open the link, tap Join, talk. Nothing to install.
import { startCall, type Call } from './call';

const $ = (id: string) => document.getElementById(id)!;
const join = $('join') as HTMLButtonElement, leave = $('leave'), status = $('status'), said = $('said');
const asked = $('asked') as HTMLFormElement, answer = $('answer') as HTMLInputElement;
const code = location.hash.slice(1);
let call: Call | undefined;

if (!/^[\w-]{16}$/.test(code)) {
  join.hidden = true;
  status.textContent = 'This link is incomplete. Ask them to send it again.';
}
join.onclick = async () => {
  join.disabled = true;
  status.textContent = 'Connecting...';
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
      code, mic: mic.getAudioTracks()[0], onEnd: done,
      onStatus: (t) => { status.textContent = t; },
      onAsk: (lang) => {
        asked.hidden = !lang;
        if (!lang) return;
        answer.value = '';
        answer.lang = lang;
        answer.placeholder = `Type it in ${new Intl.DisplayNames('en', { type: 'language' }).of(lang.split('-')[0])}`;
      },
      onPhrase: ({ text, lang }) => {
        asked.hidden = true;
        const p = document.createElement('p');
        p.textContent = text; p.lang = lang;
        said.prepend(p);
        while (said.children.length > 5) said.lastChild?.remove();
        $('hint').hidden = true;
      },
    });
    join.hidden = true; leave.hidden = false;
  } catch (e) { done((e as Error).message); }
};
asked.onsubmit = async (e) => {
  e.preventDefault();
  if (!answer.value.trim()) return;
  await call?.meant(answer.value);
  asked.hidden = true;
};
$('dont-know').onclick = () => { asked.hidden = true; };
leave.onclick = () => call?.hangUp();
