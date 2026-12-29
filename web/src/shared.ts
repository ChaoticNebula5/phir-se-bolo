// Used by both pages.
import { helpWords, LANGUAGES } from './languages';
import { draw } from './pictures';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>) =>
  Object.assign(document.createElement(tag), props);

export async function post<T>(path: string, body: object): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error ?? 'Something went wrong. Please try again.');
  return out;
}

/** Same words in another language. Also turns Hindi typed in English letters into Hindi letters. */
export async function translate(text: string, lang: string, to: string) {
  if (text === helpWords(lang)) return helpWords(to); // Mayura turned it into a question in Telugu
  const typedInEnglish = lang !== 'en-IN' && /^[\x00-\x7f]+$/.test(text);
  if (lang === to && !typedInEnglish) return text;
  return (await post<{ text: string }>('/api/translate', { text, lang, to })).text;
}

/** One of our drawings, or the family's own photo. */
export function picture(pic = 'say') {
  if (pic.startsWith('data:')) return el('img', { className: 'pic', src: pic, alt: '' });
  return el('span', { className: 'pic', innerHTML: draw(pic) });
}
export const languageOptions = () => Object.entries(LANGUAGES).map(([value, { name }]) => el('option', { value, textContent: name }));
