// The whole app in real browsers: teach three phrases, call, guess, undo a wrong tap, find a phrase by topic,
// and hear it in Tamil on the family's side. Uses a few rupees of Sarvam credit and about 2 LiveKit minutes.
//   node test.mjs                                      tests http://localhost:8080
//   URL=https://phir-se-bolo.vercel.app node test.mjs  tests the live site
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';

const url = process.env.URL ?? 'http://localhost:8080';
const tmp = new URL('../../tmp/', import.meta.url).pathname, shots = `${tmp}shots/`, profile = `${tmp}browser-profile`;
const taught = [[0, 'रवि, कब आओगे?'], [1, 'चाय चाहिए'], [3, 'पानी दे दो']];
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] };
const flags = (file) => ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--autoplay-policy=user-gesture-required', // the strictest browsers
  ...(file ? [`--use-file-for-fake-audio-capture=${tmp}${file}%noloop`] : [])];
const problems = [];
function watch(name, page) {
  page.on('pageerror', (e) => problems.push(`${name}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${name}: ${r.status()} ${r.url()}`); });
}
async function hold(page, button, ms) {
  await button.scrollIntoViewIfNeeded();
  const b = await button.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
const step = (text) => console.log(`ok  ${text}`);

assert(existsSync(`${tmp}browser-call.wav`), 'First run: uv run --env-file .env python -m tests.browser.voices');
rmSync(profile, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });

// ---- Teach. A fake microphone plays one file per browser, so each recording opens its own ----
for (const [i, text] of taught) for (const take of [0, 1]) {
  const browser = await chromium.launchPersistentContext(profile, { ...phone, args: flags(`browser-${i}-${take}.wav`) });
  const page = browser.pages()[0];
  watch('teach', page);
  await page.goto(url);
  await page.click('#tab-teach');
  await hold(page, page.locator('li', { hasText: text }).locator('.rec'), 4000);
  await page.waitForFunction(() => document.getElementById('teach-status').textContent.startsWith('Saved'), null, { timeout: 20_000 });
  await browser.close();
}
step('taught three phrases, twice each');

// ---- Call ----
const speakerBrowser = await chromium.launchPersistentContext(profile, { ...phone, args: flags('browser-call.wav') });
const familyBrowser = await chromium.launch({ args: flags() });
const speaker = speakerBrowser.pages()[0], family = await (await familyBrowser.newContext(phone)).newPage();
watch('speaker', speaker); watch('family', family);
const examples = () => speaker.evaluate(() => new Promise((ok) => { // phrase -> how many recordings it learned from
  const open = indexedDB.open('phir-se-bolo-2');
  open.onsuccess = () => {
    const all = open.result.transaction('phrases').objectStore('phrases').getAll();
    all.onsuccess = () => { open.result.close(); ok(Object.fromEntries(all.result.filter((p) => p.takes.length).map((p) => [p.text, p.takes.length]))); };
  };
}));
const before = Object.fromEntries(taught.map(([, text]) => [text, 2]));
try {
  await speaker.goto(url);
  await speaker.waitForSelector('#board button');
  const started = Date.now();
  await speaker.click('#call');
  await speaker.waitForSelector('#in-call:visible', { timeout: 20_000 });
  await family.goto(await speaker.inputValue('#link'));
  await family.selectOption('#hear-in', 'ta-IN');
  await family.click('#join');
  await family.waitForSelector('#leave:visible', { timeout: 20_000 });
  await speaker.waitForSelector('#callbar.joined');
  step('both are on the call');

  const sent = speaker.waitForRequest((r) => r.url().endsWith('/api/guess'));
  await speaker.waitForTimeout(Math.max(0, 11_500 - (Date.now() - started))); // the recording speaks after 12 s
  await hold(speaker, speaker.locator('#mic'), 5000);
  const seconds = ((await sent).postDataJSON().audio.length * 0.75) / 32_000;
  assert(seconds < 6, `Held 5 s but sent ${seconds.toFixed(1)} s`);
  await speaker.waitForSelector('#cards .card', { timeout: 30_000 });
  const guesses = await speaker.locator('#cards .card').allTextContents();
  assert(guesses.includes(taught[0][1]), `Right phrase missing from ${guesses}`);
  await speaker.screenshot({ path: `${shots}guesses.png` });
  step(`guessed ${guesses.join(' / ')}`);

  await speaker.locator('.listen').first().click();
  await speaker.waitForTimeout(2500);
  assert.equal(await family.locator('#said > div').count(), 0, 'Listening first must not reach the family');
  step('listening first stays private');

  await speaker.locator('#cards .card', { hasText: 'चाय' }).click();
  await family.waitForSelector('#said small', { timeout: 20_000 });
  await family.screenshot({ path: `${shots}family.png` });
  assert.match(await family.locator('#said span[lang=ta-IN]').first().textContent(), /[\u0b80-\u0bff]/, 'Not in Tamil');
  assert(await family.evaluate(() => [...document.querySelectorAll('audio')].every((a) => !a.paused)), 'The family cannot hear');
  step('the family gets it in Tamil');

  await speaker.click('#none');
  await family.waitForSelector('#finding:visible');
  assert.deepEqual(await examples(), before, 'The wrong tap was not undone');
  await speaker.screenshot({ path: `${shots}topics.png` });
  await speaker.locator('#topics button').nth(3).click();
  await speaker.waitForSelector('#ideas .card:visible', { timeout: 10_000 });
  await family.waitForFunction(() => document.getElementById('finding-about').textContent.includes('family'));
  await speaker.screenshot({ path: `${shots}ideas.png` });
  step('wrong tap undone, topic shown to the family');

  const idea = speaker.locator('#ideas .card').first(), text = await idea.textContent();
  await idea.click();
  await family.waitForSelector('#finding', { state: 'hidden' });
  await speaker.waitForFunction(() => document.getElementById('status').textContent.startsWith('Learned'));
  assert.equal((await examples())[text], (before[text] ?? 0) + 1, 'Did not learn the new phrase');
  step(`learned "${text}" from one example`);

  await speaker.click('#hang-up');
  await speaker.waitForSelector('#call:visible');
  assert.deepEqual(problems, []);
  console.log(`\nAll good. Look at the screenshots in ${shots}`);
} catch (e) {
  await speaker.screenshot({ path: `${shots}failed-speaker.png` });
  await family.screenshot({ path: `${shots}failed-family.png` });
  console.error(problems.join('\n'));
  throw e;
} finally {
  await speakerBrowser.close();
  await familyBrowser.close();
}
