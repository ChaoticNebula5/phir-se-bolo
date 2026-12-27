// The whole app in real browsers: teach three phrases, call, guess, undo a wrong tap, find a phrase by topic,
// and hear it in Tamil on the family's side. Uses a few rupees of Sarvam credit and about 2 LiveKit minutes.
//   node test.mjs                                      tests http://localhost:8080
//   URL=https://phir-se-bolo.vercel.app node test.mjs  tests the live site
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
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

mkdirSync(shots, { recursive: true });
const local = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
try {
  const demo = await local.newPage({ viewport: phone.viewport });
  watch('example', demo);
  await demo.addInitScript(() => {
    window.played = [];
    window.micRequests = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const audible = this.buffer.getChannelData(0).some((sample) => Math.abs(sample) > 0.01);
      const running = this.context.state === 'running';
      this.addEventListener('ended', () => window.played.push(audible && running), { once: true });
      return start.apply(this, args);
    };
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (...args) => { window.micRequests++; return getUserMedia(...args); };
  });
  await demo.goto(url);
  await demo.locator('#board button').first().waitFor();
  async function copyDownload(page) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save a copy' }).click();
    return JSON.parse(readFileSync(await (await pending).path(), 'utf8'));
  }
  await demo.getByRole('button', { name: 'Teach', exact: true }).click();
  const fresh = await copyDownload(demo);
  await demo.getByRole('button', { name: 'Talk', exact: true }).click();

  const sent = demo.waitForRequest((r) => r.url().endsWith('/api/guess'));
  await demo.getByRole('button', { name: 'Try an example' }).click();
  const fixture = (await sent).postDataJSON();
  const guesses = demo.locator('#cards .card');
  await guesses.first().waitFor({ timeout: 45_000 });
  assert.equal(await guesses.count(), 3);
  assert.match(await demo.locator('#status').textContent(), /computer-made voice/i);
  await demo.waitForFunction(() => window.played[0] === true);
  await demo.screenshot({ path: `${shots}example.png` });
  await guesses.filter({ hasText: 'चाय चाहिए' }).click();
  await demo.waitForFunction(() => window.played[1] === true, null, { timeout: 30_000 });
  assert.equal(await demo.evaluate(() => window.micRequests), 0);
  await demo.reload();
  await demo.locator('#board button').first().waitFor();
  await demo.getByRole('button', { name: 'Teach', exact: true }).click();
  assert.deepEqual(await copyDownload(demo), fresh, 'The example changed saved phrases');
  step('two taps play unclear and clear audio with no microphone, without saving the example');

  const desktop = await local.newPage({ viewport: { width: 1280, height: 900 } });
  watch('copy desktop', desktop);
  await desktop.goto(url);
  await desktop.locator('#board button').first().waitFor();
  await desktop.getByRole('button', { name: 'Teach', exact: true }).click();
  async function openCopy(page, data, message = /^Opened the copy/) {
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open a copy' }).click();
    await (await picker).setFiles({ name: 'copy.json', mimeType: 'application/json',
      buffer: typeof data === 'string' || Buffer.isBuffer(data) ? Buffer.from(data) : Buffer.from(JSON.stringify(data)) });
    await page.waitForFunction((pattern) => !document.getElementById('open-copy').disabled &&
      new RegExp(pattern).test(document.getElementById('teach-status').textContent), message.source);
  }
  const photo = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const incoming = { ...fixture.phrases[1], lang: 'hi-IN', pic: photo,
    takes: Array.from({ length: 8 }, (_, i) => fixture.phrases[1].takes[i % 2]),
    heard: Array.from({ length: 8 }, (_, i) => `incoming ${i}`) };
  const tamil = { ...fixture.phrases[0], lang: 'ta-IN', text: 'எனக்கு இப்போது கொஞ்சம் தண்ணீர் வேண்டும்', pic: 'water' };
  await openCopy(desktop, { version: 1, phrases: [incoming, tamil] });
  const downloaded = await copyDownload(desktop);
  await openCopy(demo, { version: 1, phrases: [{ ...incoming, takes: incoming.takes.slice(0, 1), heard: ['old'] }] });
  await openCopy(demo, downloaded);
  await demo.reload();
  await demo.locator('#board button').first().waitFor();
  await demo.getByRole('button', { name: 'Teach', exact: true }).click();
  const restored = await copyDownload(demo);
  assert.deepEqual(restored.phrases.filter((p) => p.text === incoming.text), [incoming], 'Merge must retain exactly the last eight pairs and the photo');
  assert.deepEqual(restored.phrases.find((p) => p.text === tamil.text), tamil);
  await demo.selectOption('#lang', tamil.lang);
  await demo.locator('#list li', { hasText: tamil.text }).waitFor();
  await demo.setViewportSize({ width: 320, height: 844 });
  await demo.screenshot({ path: `${shots}copy.png` });
  for (const page of [desktop, demo]) {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow in Teach');
  }
  const invalid = /^That is not a valid Phir Se Bolo copy/;
  for (const bad of [
    { ...incoming, lang: 'toString' }, { ...incoming, text: 'x'.repeat(201) },
    { ...incoming, heard: ['unpaired'] }, { ...incoming, takes: [...incoming.takes, incoming.takes[0]] },
    { ...incoming, takes: ['malformed', ...incoming.takes.slice(1)] }, { ...incoming, pic: 'https://example.test/photo.png' },
    { ...incoming, pic: 'unknown-drawing' }, { ...incoming, takes: 8 },
  ]) {
    await openCopy(demo, { version: 1, phrases: [{ ...incoming, text: 'must not appear' }, bad] }, invalid);
  }
  await openCopy(demo, '{"broken":', invalid);
  await openCopy(demo, Buffer.alloc(20 * 1024 * 1024 + 1), /^That copy is too large/);
  assert.deepEqual(await copyDownload(demo), restored, 'An invalid copy changed saved phrases');
  assert.deepEqual(problems, []);
  step('desktop copy restores on a narrow phone layout, merges eight paired takes and a photo, rejects bad files atomically');
} finally {
  await local.close();
}
if (process.argv.includes('--local-features-only')) process.exit(0);

assert(existsSync(`${tmp}browser-call.wav`), 'First run: uv run --env-file .env python -m tests.browser.voices');
rmSync(profile, { recursive: true, force: true });

// ---- Teach. A fake microphone plays one file per browser, so each recording opens its own ----
for (const [i, text] of taught) for (const take of [0, 1]) {
  const browser = await chromium.launchPersistentContext(profile, { ...phone, args: flags(`browser-${i}-${take}.wav`) });
  const page = browser.pages()[0];
  watch('teach', page);
  await page.goto(url);
  await page.locator('#board button').first().waitFor();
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
