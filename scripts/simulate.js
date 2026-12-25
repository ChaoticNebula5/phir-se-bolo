// A sanity check, NOT proof that this works for real people.
// Bulbul reads each phrase in three slightly different ways and ffmpeg slows and muffles
// them. In the "worn consonants" levels Bulbul is also given text whose consonants are
// softened or dropped, a little differently each time. Two takes teach, the third is guessed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { hear, guess, say } from '../sarvam.js';
import { features, soundScores, combine } from '../public/match.js';

const PHRASES = ['रवि, कब आओगे?', 'चाय चाहिए', 'पैर में दर्द है', 'पानी दे दो', 'खाना खा लिया?', 'मुझे नींद आ रही है',
  'दवाई दे दो', 'टीवी चला दो', 'बाहर जाना है', 'तुम्हारी याद आती है', 'पंखा बंद करो', 'डॉक्टर को बुलाओ'];
const TAKES = [{ pace: 0.95, temperature: 0.8 }, { pace: 1.1, temperature: 1.0 }, { pace: 0.85, temperature: 0.9 }];
const LEVELS = {
  clear: ['anull', 'anull', 'anull'],
  slurred: ['atempo=0.80,lowpass=f=1500,tremolo=f=5:d=0.4', 'atempo=0.72,lowpass=f=1300,tremolo=f=4:d=0.5', 'atempo=0.77,lowpass=f=1400,tremolo=f=6:d=0.4'],
  'very slurred': ['atempo=0.65,lowpass=f=800:p=2,aecho=0.8:0.7:45:0.5,tremolo=f=5:d=0.5', 'atempo=0.58,lowpass=f=700:p=2,aecho=0.8:0.7:55:0.5,tremolo=f=4:d=0.6', 'atempo=0.62,lowpass=f=750:p=2,aecho=0.8:0.7:50:0.5,tremolo=f=6:d=0.5'],
};
const SOFT = { क: 'ह', ख: 'ह', ग: 'ह', घ: 'ह', च: 'श', छ: 'श', ज: 'य', झ: 'य', ट: 'ल', ठ: 'ल', ड: 'ल', ढ: 'ल', त: 'ल', थ: 'ह',
  द: 'ल', ध: 'ल', प: 'व', फ: 'ह', ब: 'व', भ: 'व', र: 'य', स: 'ह', श: 'ह' };
const HARDER = { ...SOFT, क: 'अ', ग: 'अ', ख: 'अ', र: 'अ', न: 'म', द: 'अ', त: 'अ', ट: 'अ', ड: 'अ', ल: 'य', च: 'ह', ज: 'अ' };
// Each take leaves a different few consonants intact, because nobody slurs the same way twice.
const wear = (text, map, take) => { let n = 0; return [...text].map((ch) => (map[ch] && (n++ + take) % 5 ? map[ch] : ch)).join('')
  .replace(/अ([ािीुूेैोौ])/g, (_, v) => ({ 'ा': 'आ', 'ि': 'इ', 'ी': 'ई', 'ु': 'उ', 'ू': 'ऊ', 'े': 'ए', 'ै': 'ऐ', 'ो': 'ओ', 'ौ': 'औ' })[v]).replace(/्(?=[अ-औ])/g, ''); };
const WORN = { 'worn consonants': SOFT, 'very worn consonants': HARDER };
mkdirSync('tmp', { recursive: true });
const pcm = (wav) => { const b = readFileSync(wav); const at = b.indexOf('data') + 8;
  return Float32Array.from({ length: (b.length - at) >> 1 }, (_, i) => b.readInt16LE(at + i * 2) / 32768); };
const top = (p, i, n) => p.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, n).some(([, k]) => k === i);

for (const [i, text] of PHRASES.entries()) for (const [t, o] of TAKES.entries())
  for (const [name, spoken] of [['', text], ...Object.entries(WORN).map(([k, m]) => [k, wear(text, m, t)])])
    if (!existsSync(`tmp/${name}${i}-${t}.wav`)) writeFileSync(`tmp/${name}${i}-${t}.wav`, Buffer.from(await say(spoken, 'hi-IN', o), 'base64'));

for (const k of Object.keys(WORN)) LEVELS[k] = LEVELS.slurred;
for (const [level, fx] of Object.entries(LEVELS)) {
  if (process.argv[2] && !level.includes(process.argv[2])) continue;
  const data = [];
  for (const [i, text] of PHRASES.entries()) {
    const takes = [], heard = [];
    for (let t = 0; t < 3; t++) {
      const f = `tmp/out-${i}-${t}.wav`;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `tmp/${WORN[level] ? level : ''}${i}-${t}.wav`, '-af', fx[t], '-ar', '16000', '-ac', '1', '-bitexact', f]);
      takes.push(features(pcm(f)));
      heard.push(await hear(readFileSync(f), 'hi-IN'));
    }
    data.push({ text, takes, heard });
  }
  const phrases = data.map((d) => ({ text: d.text, takes: d.takes.slice(0, 2), heard: d.heard.slice(0, 2) }));
  const n = { exact: 0, sound1: 0, sound3: 0, prism1: 0, prism3: 0, both1: 0, both3: 0 };
  const clean = (s) => s.replace(/[\s?,.।!]/g, '');
  for (const [i, d] of data.entries()) {
    const s = soundScores(d.takes[2], phrases), w = await guess(d.heard[2], phrases), c = combine(s, w);
    n.exact += clean(d.heard[2]) === clean(d.text);
    n.sound1 += top(s, i, 1); n.sound3 += top(s, i, 3); n.prism1 += top(w, i, 1); n.prism3 += top(w, i, 3); n.both1 += top(c, i, 1); n.both3 += top(c, i, 3);
    if (WORN[level]) console.log(`   ${d.text}  ->  Saaras wrote: ${d.heard[2] || '(nothing)'}`);
  }
  console.log(level, `(of ${data.length})`, n);
}
