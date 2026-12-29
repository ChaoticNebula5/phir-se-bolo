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
  await demo.locator('#welcome:visible').waitFor();
  const fresh = await demo.evaluate(() => new Promise((ok) => {
    const request = indexedDB.open('phir-se-bolo-2');
    request.onsuccess = () => {
      const all = request.result.transaction('phrases').objectStore('phrases').getAll();
      all.onsuccess = () => {
        request.result.close();
        const phrases = all.result.map(({ lang, text, takes, heard, pic }) => ({ lang, text, takes, heard, pic }));
        phrases.sort((a, b) => `${a.lang}:${a.text}`.localeCompare(`${b.lang}:${b.text}`));
        ok({ version: 1, phrases });
      };
    };
  }));
  async function copyDownload(page) {
    const pending = page.waitForEvent('download');
    await page.click('#save-copy');
    const copy = JSON.parse(readFileSync(await (await pending).path(), 'utf8'));
    // IndexedDB reloads can reorder equal-time starter phrases; copy ordering is not a contract.
    copy.phrases.sort((a, b) => `${a.lang}:${a.text}`.localeCompare(`${b.lang}:${b.text}`));
    return copy;
  }
  const sent = demo.waitForRequest((r) => r.url().endsWith('/api/guess'));
  await demo.click('#welcome-example');
  const fixture = (await sent).postDataJSON();
  const guesses = demo.locator('#cards .card');
  await guesses.first().waitFor({ timeout: 45_000 });
  assert.equal(await guesses.count(), 3);
  assert.match(await demo.locator('#status').textContent(), /कंप्यूटर की बनाई आवाज़/);
  await demo.waitForFunction(() => window.played[0] === true);
  await demo.screenshot({ path: `${shots}example.png` });
  await guesses.filter({ hasText: 'चाय चाहिए' }).click();
  await demo.waitForFunction(() => window.played[1] === true, null, { timeout: 30_000 });
  await demo.click('#help');
  await demo.waitForFunction(() => window.played[2] === true, null, { timeout: 30_000 });
  assert.equal(await guesses.count(), 3, '"I need help" closed the example');
  assert.equal(await demo.evaluate(() => window.micRequests), 0);
  await demo.reload();
  await demo.locator('#welcome:visible').waitFor();
  await demo.click('#continue');
  await demo.click('#lesson-leave');
  await demo.click('#tab-teach');
  await demo.click('#move summary');
  assert.deepEqual(await copyDownload(demo), fresh, 'The example changed saved phrases');
  step('two taps play unclear and clear audio with no microphone, without saving the example');

  const desktop = await local.newPage({ viewport: { width: 1280, height: 900 } });
  watch('copy desktop', desktop);
  await desktop.goto(url);
  await desktop.locator('#welcome:visible').waitFor();
  await desktop.selectOption('#lang', 'en-IN');
  await desktop.click('#continue');
  await desktop.click('#lesson-leave');
  await desktop.locator('#board button').first().waitFor();
  await desktop.getByRole('button', { name: 'My phrases', exact: true }).click();
  await desktop.click('#move summary');
  async function openCopy(page, data, message = /^(Opened the copy|कॉपी खुल गई)/) {
    const picker = page.waitForEvent('filechooser');
    await page.click('#open-copy');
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
  await demo.click('#tab-teach');
  await demo.click('#move summary');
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
// ---- Guided onboarding: real microphone capture and API, with one deliberate failed request ----
if (!process.argv.includes('--local-features-only')) {
  const onboarding = await chromium.launch({ args: flags() });
  const context = await onboarding.newContext(phone);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const counts = () => page.evaluate(() => new Promise((ok) => {
    const request = indexedDB.open('phir-se-bolo-2');
    request.onsuccess = () => {
      const all = request.result.transaction('phrases').objectStore('phrases').getAll();
      all.onsuccess = () => { request.result.close(); ok(all.result.filter((p) => p.takes.length).map((p) => p.takes.length)); };
    };
  }));
  try {
    await page.goto(url);
    await page.locator('#welcome:visible').waitFor();
    assert.equal(await page.inputValue('#lang'), 'hi-IN');
    assert.match(await page.locator('[data-i18n=websiteLanguage]').textContent(), /वेबसाइट/);
    assert.equal(await page.locator('#lang').getAttribute('size'), null, 'Language selector should be collapsed');
    await page.selectOption('#lang', 'en-IN');
    await page.click('#continue');
    await page.reload();
    await page.locator('#talk:visible').waitFor();
    assert.equal(await page.inputValue('#lang'), 'en-IN');
    assert.equal(await page.locator('#welcome').isVisible(), false);
    assert.equal(await page.locator('#mic').isVisible(), false, 'First-time main action should be Teach, not an untrained microphone');
    await page.selectOption('#lang', 'hi-IN');
    await page.reload();
    await page.locator('#talk:visible').waitFor();
    assert.equal(await page.inputValue('#lang'), 'hi-IN');
    await page.click('#start');
    await page.locator('#lesson-choices button').nth(0).click();
    assert.equal(await page.locator('#lesson-count').textContent(), '2 में से 0');
    // Pointer cancellation must discard a capture, not teach it.
    await page.locator('#lesson-mic').focus();
    await page.keyboard.down('Space');
    await page.locator('#lesson-mic.on').waitFor();
    await page.locator('#lesson-mic').dispatchEvent('pointercancel');
    await page.keyboard.up('Space');
    assert.deepEqual(await counts(), []);
    assert.equal(await page.locator('#lesson-progress').getAttribute('value'), '0');

    // A failed teaching response leaves progress unchanged and the same button can retry.
    await page.route('**/api/learn', (route) => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Please try again.' }),
    }), { times: 1 });
    await hold(page, page.locator('#lesson-mic'), 1500);
    await page.waitForFunction(() => document.getElementById('lesson-status').textContent === 'Please try again.');
    assert.deepEqual(await counts(), []);
    assert.equal(await page.locator('#lesson-progress').getAttribute('value'), '0');
    await hold(page, page.locator('#lesson-mic'), 2000);
    await page.waitForFunction(() => document.getElementById('lesson-progress').value === 1, null, { timeout: 30_000 });
    assert.match(await page.locator('#lesson-help').textContent(), /दूसरी/);
    assert.deepEqual(await counts(), [1]);
    await page.click('#lesson-leave');
    await page.reload();
    await page.locator('#talk:visible').waitFor();
    await page.click('#start');
    assert.equal(await page.locator('#lesson-progress').getAttribute('value'), '1');
    await page.screenshot({ path: `${shots}onboarding-one.png` });
    await hold(page, page.locator('#lesson-mic'), 2000);
    await page.locator('#lesson-test:visible').waitFor({ timeout: 30_000 });
    assert.equal(await page.locator('#lesson-count').textContent(), '2 में से 2');
    assert.deepEqual(await counts(), [2]);
    await page.screenshot({ path: `${shots}onboarding-ready.png` });
    await page.click('#lesson-test');
    assert.equal(await page.locator('#test-help').isVisible(), true);
    assert.equal(await page.locator('#tab-talk').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#intro').isVisible(), false, 'Nothing should compete with the microphone once a phrase is taught');
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/guess'));
    await hold(page, page.locator('#mic'), 2000);
    const request = (await sent).postDataJSON();
    assert.equal(request.phrases.length, 1, 'Testing must work immediately after teaching just one phrase');
    assert.equal(request.phrases[0].takes.length, 2);
    await page.locator('#cards .card').first().waitFor({ timeout: 30_000 });
    assert.deepEqual(await counts(), [2], 'A fresh test must not teach until the speaker picks');
    assert.match(await page.locator('#status').textContent(), /पक्का नहीं/);
    await page.screenshot({ path: `${shots}onboarding-test.png` });

    // Home-screen assets and responsive surfaces, including long Tamil text and English fallback.
    const manifest = await (await page.request.get(`${url}/manifest.webmanifest`)).json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.name, 'Phir Se Bolo');
    for (const size of [180, 192, 512]) {
      const response = await page.request.get(`${url}/icon-${size}.png`);
      assert.equal(response.status(), 200);
      const png = await response.body();
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
    await page.click('#tab-talk');
    await page.selectOption('#lang', 'ta-IN');
    assert.equal(await page.locator('[data-i18n=websiteLanguage]').textContent(), 'Website language');
    await page.click('#tab-teach');
    await page.click('#more-phrases summary');
    await page.fill('#new', 'எனக்கு இப்போது கொஞ்சம் தண்ணீர் வேண்டும் தயவுசெய்து கொண்டு வாருங்கள்');
    await page.locator('#add button').click();
    await page.locator('#list li').filter({ hasText: 'தயவுசெய்து' }).waitFor();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tab of ['teach', 'talk']) {
        await page.click(`#tab-${tab}`);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tab} overflows at ${width}`);
        await page.screenshot({ path: `${shots}onboarding-${tab}-${width}.png`, fullPage: true });
      }
      await page.click('#start');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Lesson overflows at ${width}`);
      await page.screenshot({ path: `${shots}onboarding-choices-${width}.png`, fullPage: true });
      await page.locator('#lesson-choices button').last().click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Recording overflows at ${width}`);
      await page.screenshot({ path: `${shots}onboarding-record-${width}.png`, fullPage: true });
      await page.click('#lesson-change');
      await page.click('#lesson-leave');
    }
    assert.deepEqual(errors, []);
    step('onboarding remembers language, cancels and retries, resumes one saved take, hands off after two to a fresh test; layouts and install assets pass');
  } catch (e) {
    await page.screenshot({ path: `${shots}failed-onboarding.png`, fullPage: true });
    throw e;
  } finally { await onboarding.close(); }
}
if (process.argv.includes('--onboarding-only')) process.exit(0);
if (process.argv.includes('--local-features-only')) process.exit(0);

assert(existsSync(`${tmp}browser-call.wav`), 'First run: uv run --env-file .env python -m tests.browser.voices');
rmSync(profile, { recursive: true, force: true });

// ---- Teach. A fake microphone plays one file per browser, so each recording opens its own ----
for (const [i, text] of taught) for (const take of [0, 1]) {
  const browser = await chromium.launchPersistentContext(profile, { ...phone, args: flags(`browser-${i}-${take}.wav`) });
  const page = browser.pages()[0];
  watch('teach', page);
  await page.goto(url);
  await page.locator('#welcome:not([hidden]), #talk:not([hidden])').waitFor();
  if (await page.locator('#welcome').isVisible()) { await page.click('#continue'); await page.click('#lesson-leave'); }
  await page.locator('#board button').first().waitFor();
  await page.click('#tab-teach');
  await hold(page, page.locator('li', { hasText: text }).locator('.rec'), 4000);
  await page.waitForFunction(() => document.getElementById('teach-status').textContent.startsWith('सहेज लिया'), null, { timeout: 20_000 });
  await browser.close();
}
step('taught three phrases, twice each');

// ---- Teach by talking: a family member lists phrases. Nothing is saved before "Add these" ----
{
  const browser = await chromium.launch({ args: flags('browser-list.wav') });
  const page = await (await browser.newContext(phone)).newPage();
  watch('list', page);
  const saved = () => page.evaluate(() => new Promise((ok) => {
    const open = indexedDB.open('phir-se-bolo-2');
    open.onsuccess = () => {
      const all = open.result.transaction('phrases').objectStore('phrases').getAll();
      all.onsuccess = () => { open.result.close(); ok(all.result.sort((a, b) => a.at - b.at).map((p) => p.text)); };
    };
  }));
  try {
    await page.goto(url);
    await page.click('#continue');
    await page.click('#lesson-leave');
    await page.click('#tab-teach');
    const before = await saved();
    await page.click('#more-phrases summary');
    await hold(page, page.locator('#say-list'), 11_000); // longer than the 9 s for one phrase
    await page.locator('#spoken li').first().waitFor({ timeout: 20_000 });
    const texts = await page.locator('#spoken .text').allTextContents();
    assert(texts.length >= 3 && texts.some((t) => t.includes('चश्मा')) && texts.some((t) => t.includes('पिंकी')), `Wrong phrases: ${texts}`);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.locator('#say-list').evaluate((b) => b.scrollIntoView({ block: 'start' }));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `The list overflows at ${width}`);
      await page.screenshot({ path: `${shots}list-${width}.png` });
    }
    await page.locator('#spoken .bin').first().click();
    assert.deepEqual(await page.locator('#spoken .text').allTextContents(), texts.slice(1));
    assert.deepEqual(await saved(), before, 'Saved before they were checked');
    await page.click('#add-list');
    await page.locator('#list li', { hasText: texts.at(-1) }).waitFor();
    assert.deepEqual(await saved(), [...before, ...texts.slice(1)]);
    assert.equal(await page.locator('#spoken').isVisible(), false);
    assert.deepEqual(problems, []);
    step(`added by talking: ${texts.slice(1).join(' / ')}`);
  } catch (e) {
    await page.screenshot({ path: `${shots}failed-list.png`, fullPage: true });
    throw e;
  } finally { await browser.close(); }
}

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

  // "I need help" was fetched when the call started. A double tap says it once, and it isn't what the recording meant.
  const fetched = [];
  speaker.on('request', (r) => { if (r.url().endsWith('/api/say')) fetched.push(r.postData()); });
  await speaker.locator('#help').dblclick();
  await family.locator('#said small', { hasText: 'मदद चाहिए' }).waitFor({ timeout: 20_000 });
  await speaker.locator('#help:not(.saying)').waitFor();
  assert.equal(await family.locator('#said > div').count(), 1, 'A double tap was said twice');
  assert.equal(await family.locator('#said span[lang=ta-IN]').first().textContent(), 'உதவி வேணும்');
  assert.deepEqual(fetched, []);
  assert.deepEqual(await examples(), before, '"I need help" taught something');
  assert.equal(await speaker.locator('#cards .card:visible').count(), guesses.length, '"I need help" closed the guesses');
  assert.equal(await speaker.locator('#cards .sent').count(), 0);
  await speaker.screenshot({ path: `${shots}help.png` });
  step('one tap says "I need help" to the family, teaches nothing and keeps the guesses');

  await speaker.locator('#cards .card', { hasText: 'चाय' }).click();
  await family.locator('#said small', { hasText: 'चाय' }).waitFor({ timeout: 20_000 });
  await family.screenshot({ path: `${shots}family.png` });
  assert.match(await family.locator('#said span[lang=ta-IN]').first().textContent(), /[\u0b80-\u0bff]/, 'Not in Tamil');
  assert(await family.evaluate(() => [...document.querySelectorAll('audio')].every((a) => !a.paused)), 'The family cannot hear');
  step('the family gets it in Tamil');

  await speaker.click('#none');
  await family.waitForSelector('#finding:visible');
  assert.deepEqual(await examples(), before, 'The wrong tap was not undone');
  await speaker.screenshot({ path: `${shots}topics.png` });
  await speaker.click('#help');
  await family.waitForSelector('#finding', { state: 'hidden' });
  assert.equal(await speaker.locator('#status').textContent(), '', 'The family no longer sees that they are finding the words');
  await speaker.locator('#topics button').nth(3).click();
  await speaker.waitForSelector('#ideas .card:visible', { timeout: 10_000 });
  await family.waitForFunction(() => document.getElementById('finding-about').textContent.includes('family'));
  await speaker.screenshot({ path: `${shots}ideas.png` });
  step('wrong tap undone, topic shown to the family');

  const idea = speaker.locator('#ideas .card').first(), text = await idea.textContent();
  await idea.click();
  await family.waitForSelector('#finding', { state: 'hidden' });
  await speaker.waitForFunction(() => document.getElementById('status').textContent.startsWith('सीख लिया'));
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
