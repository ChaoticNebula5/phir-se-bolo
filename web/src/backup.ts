import { LANGUAGES } from './languages';
import { PICTURES } from './pictures';

export interface BackupPhrase { lang: string; text: string; takes: string[]; heard: string[]; pic?: string }
export const MAX_EXAMPLES = 8;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_PHRASES = 1000;
const MAX_PICTURE = 512 * 1024;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const shortText = (value: unknown): value is string => typeof value === 'string' && [...value].length <= 200;

function validTake(value: unknown): value is string {
  // Match the server's packed fingerprint: base64, with 13 bytes per frame and at most 801 frames.
  if (typeof value !== 'string' || value.length > 16_000) return false;
  try {
    if (/[^A-Za-z0-9+/=]/.test(value) || value.length % 4) return false;
    const bytes = atob(value).length;
    return bytes > 0 && bytes % 13 === 0 && bytes <= 801 * 13;
  } catch { return false; }
}

function validPicture(value: unknown): value is string | undefined {
  if (value === undefined) return true;
  if (typeof value !== 'string' || value.length > MAX_PICTURE) return false;
  if (Object.hasOwn(PICTURES, value)) return true;
  const header = /^data:image\/[a-z0-9.+-]+;base64,/i.exec(value);
  if (!header) return false;
  const data = value.slice(header[0].length);
  return !!data && data.length % 4 === 0 && !/[^a-z0-9+/]/i.test(data.replace(/={1,2}$/, ''));
}

function isPhrase(value: unknown): value is BackupPhrase {
  return isObject(value) && typeof value.lang === 'string' && Object.hasOwn(LANGUAGES, value.lang) &&
    shortText(value.text) && !!value.text.trim() && value.text === value.text.trim() &&
    Array.isArray(value.takes) && value.takes.length <= MAX_EXAMPLES && value.takes.every(validTake) &&
    Array.isArray(value.heard) && value.heard.length === value.takes.length && value.heard.every(shortText) &&
    validPicture(value.pic);
}

export function makeCopy(phrases: BackupPhrase[]) {
  if (phrases.length > MAX_PHRASES) throw new Error('Your phrases are too many for one copy (1,000 phrase limit).');
  const file = new Blob([JSON.stringify({ version: 1, phrases: phrases.map(({ lang, text, takes, heard, pic }) => ({ lang, text, takes, heard, pic })) })],
    { type: 'application/json' });
  if (file.size > MAX_BYTES) throw new Error('Your phrases are too large for one copy (20 MB).');
  return file;
}

export async function readCopy(file: File): Promise<BackupPhrase[]> {
  if (file.size > MAX_BYTES) throw new Error('That copy is too large (20 MB limit). Nothing was added.');
  const invalid = 'That is not a valid Phir Se Bolo copy. Nothing was added.';
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { throw new Error(invalid); }
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.phrases) || data.phrases.length > MAX_PHRASES ||
      !data.phrases.every(isPhrase)) throw new Error(invalid);
  return data.phrases;
}
