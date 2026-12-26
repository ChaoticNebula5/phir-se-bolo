// A two-person LiveKit call. Used by the person calling (app.ts) and the family (join.ts).
import { Room, RoomEvent, Track, DisconnectReason } from 'livekit-client';

const ALONE_LIMIT = 10 * 60_000; // a forgotten tab shouldn't use up the free minutes

export interface Phrase { text: string; lang: string }
interface Options {
  code?: string; // leave out to start a new call
  mic: MediaStreamTrack;
  onStatus: (text: string) => void;
  onPhrase?: (p: Phrase) => void;
  onAsk?: (lang: string | null) => void; // they want help with a phrase, or no longer do
  onMeant?: (text: string) => void; // the family's answer
  onEnd: (why: string) => void;
}
export type Call = Awaited<ReturnType<typeof startCall>>;

export async function startCall({ code, mic, onStatus, onPhrase, onAsk, onMeant, onEnd }: Options) {
  const r = await fetch('/api/call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: code ?? null }) });
  const pass = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(pass.error ?? 'The call could not start. Please try again.');

  const room = new Room();
  const voice = mic.clone(); // so the call can be muted without stopping the recorder
  const speakers = new Set<HTMLMediaElement>();
  let met = false, ended = false, clock = 0, alone = 0, since = 0, clear: { ctx: AudioContext; out: MediaStreamAudioDestinationNode } | undefined;
  let playing: AudioBufferSourceNode | undefined;

  const send = (topic: 'phrase' | 'ask' | 'meant', body: Partial<Phrase>) =>
    room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(body)), { reliable: true, topic });

  function finish(why: string) {
    if (ended) return;
    ended = true;
    clearInterval(clock); clearTimeout(alone);
    playing?.stop();
    voice.stop();
    speakers.forEach((s) => s.remove());
    void room.disconnect();
    onEnd(why);
  }
  function refresh() {
    clearInterval(clock); clearTimeout(alone);
    if (ended) return;
    if (!room.remoteParticipants.size) {
      since = 0;
      onStatus(met ? 'They left the call. Waiting for them to come back...' : 'Waiting for them to join...');
      alone = window.setTimeout(() => finish('Nobody was on the call, so it ended.'), ALONE_LIMIT);
      return;
    }
    met = true;
    since ||= Date.now(); // keeps counting through a reconnection
    const tick = () => { const s = Math.floor((Date.now() - since) / 1000); onStatus(`On a call, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); };
    tick();
    clock = window.setInterval(tick, 1000);
  }

  room
    .on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind !== Track.Kind.Audio) return;
      const s = track.attach();
      speakers.add(s); document.body.append(s);
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((s) => { speakers.delete(s); s.remove(); }))
    .on(RoomEvent.ParticipantConnected, refresh)
    .on(RoomEvent.ParticipantDisconnected, () => { onAsk?.(null); refresh(); })
    .on(RoomEvent.Reconnecting, () => { clearInterval(clock); onStatus('Connection lost. Reconnecting...'); })
    .on(RoomEvent.Reconnected, refresh)
    .on(RoomEvent.DataReceived, (data, _from, _kind, topic) => {
      try {
        const { text, lang } = JSON.parse(new TextDecoder().decode(data));
        const said = typeof text === 'string' ? text.trim().slice(0, 200) : '';
        if (topic === 'ask') onAsk?.(typeof lang === 'string' ? lang : null);
        else if (topic === 'meant' && said) onMeant?.(said);
        else if (topic === 'phrase' && said && typeof lang === 'string') onPhrase?.({ text: said, lang });
      } catch { /* not a message we know, ignore it */ }
    })
    .on(RoomEvent.Disconnected, (reason) => finish(reason === DisconnectReason.CLIENT_INITIATED ? 'Call ended.' : 'The call was cut off. Please start it again.'));

  try {
    await room.connect(pass.url, pass.token);
    if (room.remoteParticipants.size > 1) throw new Error('Third person');
    await room.startAudio();
    await room.localParticipant.publishTrack(voice, { source: Track.Source.Microphone });
  } catch (e) {
    ended = true;
    voice.stop();
    void room.disconnect();
    console.error(e);
    throw new Error('Could not connect the call. Please try again.');
  }
  refresh();

  return {
    code: pass.room as string,
    hangUp: () => finish('Call ended.'),
    hasCompany: () => room.remoteParticipants.size > 0,
    /** Ask the family what was meant. No language means never mind. */
    ask: (lang?: string) => send('ask', { lang }),
    meant: (text: string) => send('meant', { text }),
    /** Turn the other person down, so they aren't recorded while someone holds the button. */
    quiet(on: boolean) { speakers.forEach((s) => { s.volume = on ? 0.1 : 1; }); },
    /** Play a clear voice here and into the call, and show the words on the other screen. */
    async say(phrase: Phrase, wav: ArrayBuffer, ctx: AudioContext) {
      if (!clear) {
        clear = { ctx, out: ctx.createMediaStreamDestination() };
        await room.localParticipant.publishTrack(clear.out.stream.getAudioTracks()[0], { source: Track.Source.ScreenShareAudio, name: 'clear-voice', dtx: false });
      }
      const sound = await ctx.decodeAudioData(wav);
      await ctx.resume();
      await send('phrase', phrase);
      playing?.stop();
      const src = playing = ctx.createBufferSource();
      src.buffer = sound;
      src.connect(clear.out); src.connect(ctx.destination);
      voice.enabled = false; // or their microphone would pick it up and the family would hear it twice
      src.onended = () => { if (playing === src) { playing = undefined; voice.enabled = true; } };
      src.start();
    },
  };
}
