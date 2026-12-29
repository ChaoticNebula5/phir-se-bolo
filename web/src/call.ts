// A two-person LiveKit call. Used by the person calling (app.ts) and the family (join.ts).
import { Room, RoomEvent, Track, DisconnectReason } from 'livekit-client';
import { post } from './shared';

const ALONE_LIMIT = 10 * 60_000; // a forgotten tab shouldn't use up the free minutes

export interface Phrase {
  text: string; lang: string;
  pic?: string; // the name of one of our drawings
  own?: boolean; // said in a copy of the person's own voice
  translated?: { text: string; lang: string }; // what is said in the call, when the family asked for another language
}
interface Options {
  code?: string; // leave out to start a new call
  mic: MediaStreamTrack;
  ctx?: AudioContext; // only for the person who sends the clear voice
  onStatus: (text: string) => void;
  onPhrase?: (p: Phrase) => void;
  onFinding?: (topic: string | null) => void; // they're looking for the right words, about this topic if they picked one, or stopped
  onEnd: (why: string) => void;
  hearIn?: () => string; // the language the family wants. Empty for the speaker's own
}
export type Call = Awaited<ReturnType<typeof startCall>>;

export async function startCall({ code, mic, ctx, onStatus, onPhrase, onFinding, onEnd, hearIn }: Options) {
  const pass = await post<{ url: string; token: string; room: string }>('/api/call', { room: code ?? null });

  const room = new Room();
  const voice = mic.clone(); // so the call can be muted without stopping the recorder
  const speakers = new Set<HTMLMediaElement>(), clearSpeakers = new Set<HTMLMediaElement>();
  let clearMuted = false;
  let met = false, ended = false, clock = 0, alone = 0, since = 0, clear = ctx?.createMediaStreamDestination();
  let playing: AudioBufferSourceNode[] = [], familyWants = '';

  const send = (topic: 'phrase' | 'finding' | 'hear-in', body: Phrase | { about: string | null } | { to: string }) =>
    room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(body)), { reliable: true, topic });

  const tellHearIn = () => { if (hearIn) void send('hear-in', { to: hearIn() }).catch(() => {}); };

  function finish(why: string) {
    if (ended) return;
    ended = true;
    clearInterval(clock); clearTimeout(alone);
    playing.forEach((s) => s.stop());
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
    const tick = () => {
      if (!room.canPlaybackAudio) return onStatus('Tap here to hear them');
      const s = Math.floor((Date.now() - since) / 1000); onStatus(`On a call, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    };
    tick();
    clock = window.setInterval(tick, 1000);
  }

  room
    .on(RoomEvent.TrackSubscribed, (track, { source }) => {
      if (track.kind !== Track.Kind.Audio) return;
      const s = track.attach();
      if (source === Track.Source.ScreenShareAudio) { clearSpeakers.add(s); s.muted = clearMuted; }
      speakers.add(s); document.body.append(s);
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((s) => { speakers.delete(s); clearSpeakers.delete(s); s.remove(); }))
    .on(RoomEvent.ParticipantConnected, () => { tellHearIn(); refresh(); })
    .on(RoomEvent.ParticipantDisconnected, () => { familyWants = ''; onFinding?.(null); refresh(); })
    .on(RoomEvent.Reconnecting, () => { clearInterval(clock); onStatus('Connection lost. Reconnecting...'); })
    .on(RoomEvent.Reconnected, () => { tellHearIn(); refresh(); })
    .on(RoomEvent.AudioPlaybackStatusChanged, () => { // some browsers only start sound from a tap
      if (!room.canPlaybackAudio) document.addEventListener('pointerdown', () => void room.startAudio(), { once: true });
      refresh();
    })
    .on(RoomEvent.DataReceived, (data, _from, _kind, topic) => {
      try {
        const { text, lang, pic, about, own, translated, to } = JSON.parse(new TextDecoder().decode(data));
        const short = (t: unknown) => typeof t === 'string' ? t.trim().slice(0, 200) : '';
        const said = short(text);
        if (topic === 'finding') onFinding?.(typeof about === 'string' ? about : null);
        else if (topic === 'hear-in') familyWants = short(to);
        else if (topic === 'phrase' && said && typeof lang === 'string') onPhrase?.({
          text: said, lang, pic: typeof pic === 'string' ? pic : undefined, own: own === true,
          translated: short(translated?.text) && typeof translated.lang === 'string' ? { text: short(translated.text), lang: translated.lang } : undefined,
        });
      } catch { /* not a message we know, ignore it */ }
    })
    .on(RoomEvent.Disconnected, (reason) => finish(reason === DisconnectReason.CLIENT_INITIATED ? 'Call ended.' : 'The call was cut off. Please start it again.'));

  try {
    await room.connect(pass.url, pass.token);
    if (room.remoteParticipants.size > 1) throw new Error('Third person');
    await room.startAudio();
    await room.localParticipant.publishTrack(voice, { source: Track.Source.Microphone });
    // Sent from the start, silent until used, so the other phone gets it while their tap on Join still counts
    if (clear) await room.localParticipant.publishTrack(clear.stream.getAudioTracks()[0], { source: Track.Source.ScreenShareAudio, name: 'clear-voice', dtx: false });
  } catch (e) {
    ended = true;
    voice.stop();
    void room.disconnect();
    console.error(e);
    throw new Error('Could not connect the call. Please try again.');
  }
  tellHearIn();
  refresh();

  return {
    code: pass.room,
    hangUp: () => finish('Call ended.'),
    hasCompany: () => room.remoteParticipants.size > 0,
    /** The language the family chose, or empty. */
    familyWants: () => familyWants,
    tellHearIn,
    /** Tell the family they're finding the right words. The topic can be empty; null means they stopped. */
    finding: (about: string | null) => send('finding', { about }),
    /** Only show the words, for when there is no clear voice to play. */
    show: (phrase: Phrase) => send('phrase', phrase),
    /** Turn the other person down, so they aren't recorded while someone holds the button. */
    quiet(on: boolean) { speakers.forEach((s) => { s.volume = on ? 0.1 : 1; }); },
    /** For family who hear it in their own language instead. */
    muteClear(on: boolean) { clearMuted = on; clearSpeakers.forEach((s) => { s.muted = on; }); },
    /** Play a clear voice here. Unless it's just for them, also play it (or its translation) into the call and show the words on the other screen. */
    async say(phrase: Phrase, wav: ArrayBuffer, justForThem = false, translated?: ArrayBuffer) {
      if (!ctx || !clear) return;
      const [here, there] = await Promise.all([ctx.decodeAudioData(wav), translated && ctx.decodeAudioData(translated)]);
      await ctx.resume();
      if (!justForThem) await send('phrase', phrase);
      const play = (sound: AudioBuffer, ...to: AudioNode[]) => {
        const src = ctx.createBufferSource();
        src.buffer = sound;
        to.forEach((node) => src.connect(node));
        src.onended = () => {
          if (!playing.includes(src)) return; // something newer is playing
          playing = playing.filter((s) => s !== src);
          if (!playing.length) voice.enabled = true;
        };
        src.start();
        return src;
      };
      const before = playing;
      playing = [];
      before.forEach((s) => s.stop());
      voice.enabled = false; // or their microphone would pick it up and the family would hear it twice
      playing = justForThem ? [play(here, ctx.destination)]
        : there ? [play(here, ctx.destination), play(there, clear)] : [play(here, clear, ctx.destination)];
    },
  };
}
