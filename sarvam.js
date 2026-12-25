// All calls to Sarvam live here. The API key never leaves the server.
const BASE = 'https://api.sarvam.ai';

async function call(path, init) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error('SARVAM_API_KEY is not set');
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'api-subscription-key': key, ...init.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const err = new Error(`Sarvam ${path} returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const json = (body) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** Saaras: what does this recording sound like? Verbatim, so odd sounds are kept. */
export async function hear(wav, lang) {
  const form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', 'saaras:v4');
  form.append('mode', 'verbatim');
  form.append('language_code', lang);
  const out = await call('/speech-to-text', { method: 'POST', body: form });
  return out.transcript ?? '';
}

/** Prism: which of this person's phrases did they most likely mean? */
export async function guess(heard, phrases) {
  const criteria = {};
  phrases.forEach((p, i) => {
    const before = p.heard.filter(Boolean).slice(-4).map((h) => `"${h}"`).join(', ');
    criteria[`p${i}`] = before
      ? `They meant "${p.text}". Earlier, speech recognition wrote this phrase as: ${before}`
      : `They meant "${p.text}".`;
  });
  const out = await call('/v2/systemone', json({
    model: 'sarvam-prism',
    state: { speech_recognition_wrote: heard },
    questions: {
      phrase: {
        type: 'choice',
        instructions:
          'The speaker has unclear speech, so speech recognition often writes the wrong words. ' +
          'Compare by sound with how each phrase was written before. Which phrase did they mean?',
        criteria,
      },
    },
  }));
  const probs = out.answers.phrase.probabilities;
  return phrases.map((_, i) => probs[`p${i}`] ?? 0);
}

/** Bulbul: say the chosen phrase clearly. Returns base64 WAV. */
export async function say(text, lang, opts = {}) {
  const out = await call('/text-to-speech', json({
    model: 'bulbul:v4-flash',
    text,
    language_code: lang,
    speaker: 'suman_hi_companion',
    speech_sample_rate: 24000,
    ...opts,
  }));
  return out.audios[0];
}
