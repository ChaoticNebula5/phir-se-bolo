import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hear, guess, say } from './sarvam.js';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const LANGS = new Set(['hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te', 'en'].map((l) => `${l}-IN`));
const MAX_AUDIO = 1_000_000; // about 30 s of 16 kHz WAV, the Saaras REST limit
const PER_MINUTE = 60;

class Bad extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function body(req, limit) {
  const parts = []; let size = 0;
  for await (const p of req) {
    size += p.length;
    if (size > limit) throw new Bad(413, 'That recording is too long.');
    parts.push(p);
  }
  return Buffer.concat(parts);
}
async function jsonBody(req) {
  try { return JSON.parse(await body(req, 100_000)); } catch (e) { throw e instanceof Bad ? e : new Bad(400, 'Bad JSON'); }
}
const lang = (l) => { if (!LANGS.has(l)) throw new Bad(400, 'Unknown language'); return l; };
const isText = (s, max) => typeof s === 'string' && s.trim() && s.length <= max;

// A public link spends real credits, so each visitor gets a budget.
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
function spend(req) {
  const ip = req.socket.remoteAddress, n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  if (n > PER_MINUTE) throw new Bad(429, 'Too many tries. Please wait a minute.');
}

// Recordings pass straight through to Sarvam. Nothing is saved or logged here.
const api = {
  '/api/hear': async (req, url) => {
    const wav = await body(req, MAX_AUDIO);
    if (wav.subarray(0, 4).toString() !== 'RIFF') throw new Bad(400, 'Expected a WAV recording');
    return { heard: await hear(wav, lang(url.searchParams.get('lang'))) };
  },
  '/api/guess': async (req) => {
    const { heard, phrases } = await jsonBody(req);
    if (!isText(heard, 1000)) throw new Bad(400, 'Nothing was heard');
    if (!Array.isArray(phrases) || phrases.length < 2 || phrases.length > 100 ||
      !phrases.every((p) => isText(p?.text, 200) && Array.isArray(p.heard) && p.heard.every((h) => typeof h === 'string' && h.length <= 1000)))
      throw new Bad(400, 'Bad phrase list');
    return { probabilities: await guess(heard, phrases) };
  },
  '/api/say': async (req) => {
    const { text, lang: l } = await jsonBody(req);
    if (!isText(text, 200)) throw new Bad(400, 'Bad text');
    return { audio: await say(text, lang(l)) };
  },
};

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (status, type, data) => res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(data);
  try {
    if (req.method === 'POST' && Object.hasOwn(api, url.pathname)) {
      spend(req);
      return send(200, 'application/json', JSON.stringify(await api[url.pathname](req, url)));
    }
    if (req.method !== 'GET') throw new Bad(405, 'Not allowed');
    const file = normalize(join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC) || !TYPES[extname(file)]) throw new Bad(404, 'Not found');
    const data = await readFile(file).catch(() => { throw new Bad(404, 'Not found'); });
    send(200, TYPES[extname(file)], data);
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e.message);
    const msg = e instanceof Bad ? e.message : e.status === 402 ? 'Out of Sarvam credits.' : 'Something went wrong. Please try again.';
    if (!res.headersSent) send(e instanceof Bad ? e.status : 502, 'application/json', JSON.stringify({ error: msg }));
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  server.listen(port, () => console.log(`Phir Se Bolo: http://localhost:${port}`));
}
