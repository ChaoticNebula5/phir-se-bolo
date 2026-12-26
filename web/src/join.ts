// The family's page: open the link, tap Join, talk. Nothing to install.
import { startCall, type Call } from './call';

const $ = (id: string) => document.getElementById(id)!;
const join = $('join') as HTMLButtonElement, leave = $('leave'), status = $('status'), said = $('said');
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
      onPhrase: ({ text, lang }) => {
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
leave.onclick = () => call?.hangUp();
