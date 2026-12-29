// Their own voice, in real browsers: add an old recording, call, and hear it in another language.
// Uses a few rupees of Sarvam credit and about 1 LiveKit minute. Run it like test.mjs.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const url = process.env.URL ?? 'http://localhost:8080';
const tmp = new URL('../../tmp/', import.meta.url).pathname, shots = `${tmp}shots/`, old = `${tmp}browser-old.wav`;
assert(existsSync(old), 'First run: uv run --env-file .env python -m tests.browser.voices');
mkdirSync(shots, { recursive: true });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] };
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=user-gesture-required'] });
const mine = await browser.newContext(phone), theirs = await browser.newContext(phone);
const speaker = await mine.newPage(), family = await theirs.newPage();
const problems = [], asked = [];
for (const page of [speaker, family]) {
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => { if (r.method() === 'POST') asked.push(`${page === speaker ? 'speaker' : 'family'} ${new URL(r.url()).pathname}`); });
}
const count = (what) => asked.filter((a) => a === what).length;
const step = (text) => console.log(`ok  ${text}`);
/** How loud the clear voice gets on the family's phone in the next few seconds. */
const loudest = () => family.evaluate(async () => {
  const ctx = new AudioContext(), levels = [...document.querySelectorAll('audio')].map((a) => {
    const meter = ctx.createAnalyser();
    ctx.createMediaStreamSource(a.srcObject).connect(meter);
    return { a, meter, peak: 0 };
  });
  await ctx.resume();
  for (const end = Date.now() + 5000; Date.now() < end; await new Promise((ok) => setTimeout(ok, 30))) {
    for (const l of levels) {
      const x = new Float32Array(l.meter.fftSize);
      l.meter.getFloatTimeDomainData(x);
      if (!l.a.muted) l.peak = Math.max(l.peak, ...x.map(Math.abs));
    }
  }
  return levels.map((l) => l.peak);
});
const newest = () => family.locator('#said > div').first();
try {
  await speaker.goto(url);
  await speaker.click('#continue');
  await speaker.click('#lesson-leave');
  await speaker.click('#tab-teach');
  await speaker.click('#own summary');
  await speaker.click('#own-choose');
  assert.match(await speaker.locator('#own-status').textContent(), /निशान/, 'Must ask for their yes first');
  await speaker.setInputFiles('#own-file', old);
  await speaker.waitForTimeout(500);
  assert.equal(await speaker.locator('#own-ready').isVisible(), false, 'Added without their yes');
  await speaker.check('#own-agree');
  await speaker.screenshot({ path: `${shots}own-voice-add.png`, fullPage: true });
  await speaker.setInputFiles('#own-file', { name: 'broken.opus', mimeType: 'audio/ogg', buffer: Buffer.from('not a recording') });
  await speaker.waitForFunction(() => document.getElementById('own-status').textContent.includes('नहीं खुली'));
  await speaker.setInputFiles('#own-file', old);
  await speaker.locator('#own-ready').waitFor();
  await speaker.click('#own-hear');
  await speaker.locator('#own-hear.saying').waitFor({ timeout: 10_000 });
  assert.equal(count('speaker /api/own-voice'), 1);
  assert.equal(count('speaker /api/say'), 0);
  await speaker.reload();
  await speaker.click('#tab-teach');
  await speaker.click('#own summary');
  assert(await speaker.locator('#own-ready').isVisible(), 'Forgot the recording after a reload');
  await speaker.screenshot({ path: `${shots}own-voice-ready.png`, fullPage: true });
  step('needs their yes, refuses a broken file, says a phrase in the added voice and remembers it');

  await speaker.click('#tab-talk');
  await speaker.click('#call');
  await speaker.waitForSelector('#in-call:visible', { timeout: 20_000 });
  await family.goto(await speaker.inputValue('#link'));
  await family.selectOption('#hear-in', 'ta-IN');
  await family.click('#join');
  await speaker.waitForSelector('#callbar.joined', { timeout: 20_000 });
  await family.waitForFunction(() => document.querySelectorAll('audio').length === 2);
  await speaker.waitForTimeout(1000);

  let tapped = Date.now(), levels = loudest();
  await speaker.locator('#board button', { hasText: 'चाय' }).click();
  await family.waitForSelector('#said .own', { timeout: 10_000 });
  console.log(`    reached the family after ${Date.now() - tapped} ms`);
  assert.match(await newest().locator('span[lang=ta-IN]').textContent(), /[\u0b80-\u0bff]/, 'Not in Tamil');
  assert((await levels)[1] > 0.05, `The family heard nothing: ${await levels}`);
  assert.equal(count('family /api/say') + count('family /api/translate'), 0, 'The family made its own voice too');
  await family.screenshot({ path: `${shots}own-voice-family.png` });
  step('the family hears it in Tamil, in the same voice');

  await family.selectOption('#hear-in', '');
  await speaker.waitForTimeout(500);
  levels = loudest();
  await speaker.locator('#board button', { hasText: 'चाय' }).click();
  await family.waitForFunction(() => document.querySelector('#said > div span[lang]').lang === 'hi-IN');
  assert((await levels)[1] > 0.05, 'The family heard nothing in Hindi');
  step('and in Hindi after switching back');

  // When it isn't available, the usual voice takes over, also for a family that chose another language.
  await speaker.route('**/api/own-voice', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"down"}' }));
  await family.selectOption('#hear-in', 'ta-IN');
  await speaker.waitForTimeout(500);
  await speaker.locator('#board button', { hasText: 'पानी' }).click();
  await family.waitForFunction(() => document.querySelector('#said > div span[lang]').lang === 'ta-IN', null, { timeout: 15_000 });
  assert.equal(await newest().locator('.own').count(), 0, 'Labelled as their voice, but it was the usual one');
  assert.equal(count('family /api/say'), 1);
  step('the usual clear voice takes over when it is down');

  await speaker.click('#tab-teach');
  await speaker.click('#own-remove');
  await speaker.locator('#own-add').waitFor();
  await speaker.click('#tab-talk');
  await speaker.click('#hang-up');
  assert.deepEqual(problems, []);
  console.log('\nAll good.');
} catch (e) {
  await speaker.screenshot({ path: `${shots}failed-speaker.png` });
  await family.screenshot({ path: `${shots}failed-family.png` });
  console.error(problems.join('\n'));
  throw e;
} finally { await browser.close(); }
