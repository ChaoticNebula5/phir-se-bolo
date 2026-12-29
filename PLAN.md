# Plan

Everything the team and your coding agents need to carry on. Read this and [README.md](README.md) before changing anything. If the code and this file disagree, trust the code and fix this file.

**Deadline: 30 December 2026, 12 AM IST. 29 December is the last full day.**

1. [Start here](#start-here) · 2. [Every day](#every-day) · 3. [Tasks](#tasks) · 4. [Hackathon](#hackathon) · 5. [How it works](#how-it-works) · 6. [Checking your work](#checking-your-work) · 7. [Rules](#rules) · 8. [The look](#the-look) · 9. [When something breaks](#when-something-breaks) · 10. [Decisions made](#decisions-made)

**The app in one example.** Dadi's speech is unclear. She is on a call and Ravi doesn't understand her. She holds the button and says it again. The app shows three guesses from phrases it was taught. She taps "चाय चाहिए", and Ravi hears it in a clear voice, in Tamil if he likes. If all three are wrong, she picks a topic from pictures and finds the phrase there.

It never guesses freely, it only offers phrases from a list, and the speaker always picks. It is not a medical device.

## Start here

I'm (Dhruv) away on 27 and 28 December. You don't need me or my laptop for anything below.

**1. Accept the invite** to this repo. It's in your email, or at https://github.com/ChaoticNebula5/phir-se-bolo/invitations.

**2. Install** [Git](https://git-scm.com), [uv](https://docs.astral.sh/uv/) (it brings Python), [Node.js 20 or newer](https://nodejs.org) and, only for the simulation and browser test, ffmpeg.

**3. Get your own keys.** Never ask for or share the live site's keys.

| Key | Where | Needed for |
|---|---|---|
| `SARVAM_API_KEY` | https://indus.sarvam.ai/key-management | everything |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | a free project at https://cloud.livekit.io, then Settings → Keys | calls |

**4. Run it:**

```bash
git clone https://github.com/ChaoticNebula5/phir-se-bolo
cd phir-se-bolo
cp .env.example .env        # paste your keys into .env
npm --prefix web ci
npm --prefix web run build
uv run --env-file .env uvicorn app.main:app --port 8080
```

Open http://localhost:8080. After changing anything in `web/src`, run the build again and refresh. For a call on one computer, open the link in a second browser window.

**5. Check that your pushes reach the live site. Do this first, on 26 December, while I'm around.** Make a tiny real change (a typo or a better phrase), push it to `main`, and see whether https://phir-se-bolo.vercel.app changes within a minute. Vercel's free plan has rules about who may deploy, and its documentation isn't clear for public repos like ours. Only my pushes have been tried.

- A green tick next to your commit on GitHub means it's live.
- A red cross from Vercel means it refused your push. The code is still safe on GitHub and the commit still counts. Message me, and I'll press *Redeploy* or push from my account.

**6. Give your agent a task:**

> Read README.md and PLAN.md completely. Then do task A7. Follow the rules, run every check in "Checking your work", and update PLAN.md and README.md in the same change.

## Every day

- [ ] `git pull --rebase` before you start
- [ ] **At least one real commit on `main` before midnight IST.** 25 to 28 December are done. Only the 29th is left, and a missed day loses the five-day bonus. Commit by 10 PM, not 11:59
- [ ] Try the live site: one guess and one call. If it's broken, fixing it comes before any new task
- [ ] Look at Discord for the day's checkpoint form and for the final submission form
- [ ] When something new works on the live site, send "Update your project" ([what to fill in](#update-your-project))
- [ ] Post about it, then add the link on the hackathon page ([ideas](#posts))
- [ ] Tick off what you finished here

| Day | Aim |
|---|---|
| 25 and 26 Dec | Done: idea, guessing, calls, public link, translation, new design, finding untaught phrases |
| 27 Dec | P1. A1 and A2 |
| 28 Dec | Prioritise A7 and A3. Run P2 and P3; use P2 results for A5. Fit in A4 if time allows. Watch for the final form |
| 29 Dec | A8 to A11 are done. P1 first, then P2 and P6. No new features after noon. README, submit by 8 PM |

## Tasks

Put your name on a task before starting, so two people don't do the same one. Prioritise **P1** for call reliability and **A7** for first-time use.

### For people (an agent can't do these)

**P1. Call between two phones** · Worked on 29 Dec, tried by Dhruv. Loudspeaker echo and other languages still to note down
One iPhone and one Android, one on Wi-Fi and one on mobile data, in different rooms. A laptop and an iPhone already work. Teach three phrases on one phone, call, talk for two minutes, and send three phrases. Also try "None of these" and "Clear voice in" with another language. Write down here: any echo on loudspeaker, how long the clear voice takes, and whether guesses stay right while the other person talks.

**P2. Test with real voices** · Owner: _open_ · 28 Dec
Each person teaches six phrases, twice each, including the similar "पानी दे दो", "दवाई दे दो" and "खाना दे दो". For each phrase, compare guessing with only the first teaching recording against guessing with both. Use the same five fresh test utterances for both comparisons; don't let the tests add teaching examples. Count: first, in the top three, not there, and how often it said "I'm not sure". Repeat with a fan or TV on. Put a table in the README that describes people only in general terms, such as "3 team members, clear speech". Report whether the second recording helped; one visitor's experience isn't an accuracy benchmark.
If someone with unclear speech wants to try it, get their clear consent first, stop whenever they want, and keep names and recordings out of this repo.

**P3. Check the languages** · Owner: _open_ · 28 Dec
Only Hindi and English in `web/src/languages.ts` have been checked. The other nine are drafts. Read your language's lines out loud and fix what nobody would say. Hindi and English have 12 phrases per topic and the others 4, so add 8 more if you can. The first four must stay in the same order, because each has its own picture. Then write in the README which languages a native speaker checked.

**P4. New demo video** · Done 28 Dec: https://youtu.be/B9UAhwTOQHU. [What it shows](#demo-video)

**P5. Final submission** · Owner: _open_ · 29 Dec, [checklist below](#final-submission)

**P6. Watch a new visitor try onboarding** · Owner: _open_ · 29 Dec, after A7
Ask someone new to the site to start on a phone in a private window. Without coaching, can they choose and later change the website language, teach a phrase twice, and find where to test it with a new recording? Note where they hesitate or need help. Also check that they can try the example without granting microphone access.

### For an agent

**A1. Try it in one tap, without a microphone** · Owner: _coding agent_ · 27 Dec · Implemented
A visitor, such as a judge, must record two phrases before anything happens. Many will leave first.
- On the first screen, next to "Teach it a phrase", add "Try an example".
- It plays a short unclear recording, shows the three guesses, and lets them tap the right one to hear it clearly. It must work with no microphone permission.
- Make the example with the computer voices from `scripts/simulate.py`: a small script writes `web/static/example.json` with three taught phrases (`text`, `pic`, `takes`, `heard`) and one more recording to guess. Say "computer-made voice" on the screen. Don't commit anyone's real voice.
- Send it to the normal `/api/guess` and show the result with `phraseRow()` in `web/src/app.ts`. Leave `attempt` empty so nothing is learned, and don't save the example phrases.
- **Done when** a private window goes from opening the site to hearing a clear phrase in two taps, and `tests/browser/test.mjs` covers it.

**A2. Move what it learned to another phone** · Owner: _coding agent_ · 27 Dec · Implemented; physical phone transfer still to try
Everything taught is saved in one browser on one device (see [Where things are saved](#where-things-are-saved)). A family that teaches on a laptop can't use it on Dadi's phone.
- Under Teach, add "Save a copy", which downloads one JSON file with the phrases, examples and pictures, and "Open a copy", which adds them.
- When a phrase with the same language and text exists, join them and keep the last 8 examples.
- Check the file before saving anything: size, types, lengths, a known language, at most 8 examples, pictures only as one of our names or a `data:image/` address. A bad file must change nothing.
- Say on the screen that the file holds their phrases and how they sound, so they send it only to family.
- No server and no accounts. **Done when** a copy from a laptop works on a phone, and a broken file shows a clear message.

**A3. The rest of the speaker's screen in their language** · Owner: _coding agent_ · 28 Dec · Implemented
Speaker prompts, recording states, navigation, call status, and onboarding are in `languages.ts`, with Hindi translations and per-prompt English fallback for the other languages. Server error messages can still appear in English. P3's native-speaker review remains open.

**A4. Add to the home screen** · Owner: _coding agent_ · 28 Dec · Implemented; physical iPhone/Android installation and microphone check pending
A web manifest, PNG icons made from `web/static/icon.svg` (180, 192, 512) and an `apple-touch-icon`. Name "Phir Se Bolo", colour `#ffc619`. Also call `navigator.storage.persist()`, because browsers can clear saved data on their own: Safari may do it after 7 days without a visit, unless the site is on the home screen. **Done when** it opens full screen on iPhone and Android and the microphone still works.

**A5. Make "I'm not sure" less nervous** · Owner: _open_ · 28 Dec, after P2
`doubt()` in `app/match.py` was tuned on simulated speech and doubts real voices too often. One cause is fixed: the first hold of a call used to include everything the microphone had heard since the call began.
Every guess prints one line with only numbers: `doubt 0.57, known 0.51, nearest [3.04, 3.42, 3.77]`. When you run it on your computer it's in the terminal. Collect about 20 lines for taught phrases and 10 for phrases that weren't taught, then move the two numbers in `doubt()` (0.82 and 0.04). Run the simulation before and after. **Done when** taught phrases are doubted less than one time in ten and most untaught ones are still caught.

**A6. Check the free limits** · Owner: _open_ · small
Time the first visit after an hour without visitors. Check that two devices don't share one request limit (60 a minute, `protect()` in `app/main.py`).

**A7. Guide first-time visitors from language choice to their first test** · Owner: _coding agent_ · 28 Dec · Implemented; P6 visitor check pending
A first-time visitor found the languages on screen overwhelming, couldn't easily find or understand Teach and Test, and got poor guesses after teaching with just one recording. Take inspiration from Duolingo's mobile onboarding: one decision per screen, one obvious next action, and visible progress.
- Start with a compact **Website language** selector that shows only the current language until opened. Remember the choice and let visitors change it later from the main screen. Keep this separate from **Clear voice in**, which controls what the listener hears. Put new prompts in `languages.ts` and use A3's English fallback.
- After language choice, make **Teach a phrase** the main action and keep **Try an example** available without microphone access. Returning visitors should land on the main screen, with Teach and Test easy to find, instead of repeating setup.
- Guide the visitor through choosing a phrase and recording it twice. Show progress as `0 of 2`, `1 of 2`, and `2 of 2`; after the first successful recording, explain that a second example helps the app recognise their speech. Don't count a failed or cancelled recording, and let people leave and resume without losing a saved take.
- After the second successful teaching recording, offer **Test your phrase** as the next action. Ask for a fresh recording and show the normal guesses for the speaker to choose from. This is guidance for first-time setup, not a new minimum that blocks existing phrases or calls. Use P2 to measure the benefit before claiming an accuracy improvement.
- **Done when** the browser test covers the remembered language, the first-to-second recording transition (including retry or resume), the handoff to Test, and the microphone-free example. Use P6 to check whether the flow makes sense without help.

Since A11, the Teach tab is called My phrases, and Test has no tab: it is the next step after teaching a phrase twice. Guided teaching saves each take, discards cancelled captures, and leaves progress unchanged on failure. The first phrase can be tested immediately; with only one candidate it is always labelled unsure, without changing the multi-phrase matching thresholds. P2 and P3 still need people, and A5 stays blocked on P2 evidence. No accuracy improvement is claimed.

**A8. "I need help" always on screen** · Done 29 Dec
It stays at the top of the Talk screen, before and during a call. One tap says it in the speaker's language, using our own wording for each language (`helpWords()` in `languages.ts`). It only speaks, so never call it "SOS" or "emergency".

**A9. Their own voice** · Done 29 Dec · Still to try: a real old voice note on an iPhone and on Android
Under My phrases → Speak in your own voice. Needs 10 to 15 seconds of clear talking and a ticked box that the person agreed. `web/src/own-voice.ts` keeps the best 14 seconds. If the voice doesn't answer in 5 seconds, the usual voice speaks for the next minute.
Voice cloning adds nonsense after very short phrases. `app/own_voice.py` fixes that: it sends the best 6 seconds, asks for the phrase twice and keeps the first one. Checked by transcribing 148 phrases in all 11 languages.

**A10. Teach by talking** · Done 29 Dec
Under My phrases → Add a phrase. A family member says what the person often asks for, checks the list and adds it.

**A11. Fewer things to press** · Done 29 Dec
Three steps on the first screen, two tabs instead of three, and the less-used parts of My phrases are closed until tapped.

### Feedback we got

| From | They said | What we did |
|---|---|---|
| A first-time visitor, 27 Dec | Too many languages at once, couldn't find Teach and Test, poor guesses after one recording | A7: one step at a time, two recordings, then a test. Live |
| Another builder, 28 Dec | Loves that people can tap a phrase or picture when speaking is hard | |
| Same | A short guide for Talk and Teach | Live since 28 Dec (A7) |
| Same | When unsure, show 2 or 3 likely phrases | It already does. "I'm not sure" comes with three guesses |
| Same | Let the user confirm before it's spoken | It already does: nothing is said until they tap, and the speaker button lets them listen first. They missed it, so in P6 watch whether people notice that button |
| Same | An always-visible "I need help" | Live since 29 Dec (A8) |
| Dhruv, 29 Dec | "I also get confused what to press and where" | A11. Each screen now has one clear next step |

## Hackathon

Page: https://www.sarvam.ai/year-end-hackathon · Questions: https://www.sarvam.ai/year-end-hackathon/faq · Track: **Call Family More**

### What counts

Judges decide 90% of the result and leaderboard points 10%. Both use the same five questions, 0 to 10 each:

| Question | Where we stand | What would help |
|---|---|---|
| **Does it work?** Someone can use the main feature from start to finish | Yes, on the live site, and in two taps without a microphone | P1 |
| **Sarvam depth** Sarvam is at the heart, not one small call | Eight products, each with a real job | Say why each one is needed |
| **Usefulness** It solves a real problem for the track | Calls stop when nobody understands | P2 |
| **Originality** | It learns one person, instead of asking the person to speak better | Show the topic flow in the video |
| **Polish** Easy to use, clear README and demo | New design, guided start, README with pictures | P6 |

| Points | For | Status |
|---|---|---|
| 10 → 30 → 50 | Started, Building, Shipped. Only the latest counts | Building. Shipped comes with the final submission |
| 10 each for the first 3 products, then 5 each | Products the code really uses | 5 counted: 40. Three more are in the code: 15 after the next update |
| 5 a day, plus 15 for all five days | Commits in the public repo | 25 to 28 done. The 29th is worth 20 |
| 2 per language, up to 10 | Indian languages that work in the app | 10 in the menu, plus English |
| 10 | Live link | Sent |
| 10, plus 5 for a README with setup steps | Demo video | Sent |
| 4 per post, up to 5 a day | Posts about the build | 5 counted. Room for 5 on the 29th |
| 10, once | Product feedback form | Done |
| up to 50 | The five questions above | 46 of 50 |

**On 29 December, morning:** 211 points, rank 659. Still open: 20 for the last commit and streak, 15 for the three new products, 20 for posts, 20 for the final submission.

### Update your project

On the hackathon page, "Send your update". Reviews take about 3 hours and stop from 12 AM to 8 AM IST. Always use **the same registered email and team name as before**, because the points are tied to them. Ask in our group if you don't have them, and don't write them in this public file.

| Field | Value |
|---|---|
| GitHub repo | `https://github.com/ChaoticNebula5/phir-se-bolo` |
| Live link | `https://phir-se-bolo.vercel.app` |
| Demo video | `https://youtu.be/B9UAhwTOQHU` (55 seconds, sent on 28 December) |
| Products | Sarvam 105B, Sarvam Prism, Saaras, Bulbul, Mayura / Sarvam Translate, and new on 29 December: Dictate, Content Studio (voice cloning), Token Factory |

Tick only what the code uses. This is **not** the final submission.

### Answers for checkpoint forms

> **Problem:** Some people's speech becomes unclear because of a medical condition. They know exactly what they want to say, but on a call their family can't understand them and keeps asking "phir se bolo". Slowly, the calls get shorter and stop.
>
> **Solution:** A calling app that learns how one person says their everyday phrases. When a word isn't clear on a call, they hold a button and say it again. They tap the right one from three guesses, and the family hears it in a clear voice, in their own language if they want. If all three are wrong, they pick a topic from pictures and find the phrase there. The family only opens a link.
>
> **Sarvam products:** Saaras v4 writes down what the unclear speech sounds like. Prism decides which saved phrase it most likely is, and sorts the phrases of a topic by sound. Bulbul v4 Flash says the chosen phrase clearly into the call. Mayura translates it for family who speak another language. Sarvam 105B suggests new phrases when none of ours is right, and DeepSeek on Token Factory takes over if it is slow. Dictate turns a family member's description into phrases to teach. Voice cloning says the phrase in the person's own voice, from an old recording and with their consent.
>
> **How it's connected:** The browser records the person and sends it to our Python server. The server calls Saaras, then gives that text and the saved phrases to Prism. We combine Prism's answer with our own sound matching and show three guesses. The tapped phrase goes to Bulbul, and that audio plays into the live call and shows as text on the family's phone.
>
> **15-second recording:** https://www.youtube.com/watch?v=9x_FWriTQHk

Checkpoints 1 and 2 are answered.

**28 December, try another builder's project** (https://tally.so/r/jexAq4, due 11:59 PM). We tried two: [Yaani](https://yaani.angarkar.tech/demo/loan) and [Notice Reader](https://notice-reader.vercel.app/). The post with the builders tagged is the last thing left, and the form needs its link.

> **What it does:** Yaani shows you the costs hidden in a loan or rent agreement, explains them in your language, and asks a question to check that you really understood.
>
> **What we loved:** Tapping "Yes, I understood" isn't enough. In the sample loan you borrow ₹80,000, and it asks how much reaches your bank. The answer is ₹76,400, because of a fee. The design was also really fun to use.

### Posts

X, LinkedIn, Instagram, Threads, YouTube, Reddit, Medium and others count. Tag **@SarvamAI** and **@SarvamForDevs**, add **#SarvamYearEndHackathon**, then add each link under "Add a social post". Say one thing per post, in your own words, with a screenshot from `docs/images/` or a clip.

- The problem: what happens to a phone call when nobody understands you
- The app hears "वंखा वंग लहायो" and offers "पंखा बंद कर दो"
- What happens when all three guesses are wrong (the topic pictures)
- Dadi speaks Hindi, Ravi hears Tamil
- A bug we found: hold the button for 2 seconds, and it sent 39
- An idea we threw away: asking the family what was meant. They're the ones who couldn't understand
- Why it works when speech recognition gets every word wrong
- P1 or P2 results, whatever they are

Only claim what's in the README. Say "computer-made voices" when the numbers come from the simulation.

### Product feedback form

https://tally.so/r/EqK2bo, once, with the registered email. All of this really happened to us:

> - Sarvam Translate (`sarvam-translate:v1`) turned "पानी दे दो" into "Two of water" and "दवाई दे दो" into "Two of the medicines". Mayura with `classic-colloquial` got both right.
> - The Python SDK accepts `reasoning_effort="none"` for `sarvam-105b`, but the API refuses it and only takes low, medium or high.
> - On very unclear speech, Saaras sometimes repeats itself for pages. A length limit would help.
> - `sarvam-105b-conversations` answered in about 0.3 seconds, which made it possible to use it during a live call.
> - Prism worked very well for comparing by sound: it put the right phrase first in 51 of 72 tries where Saaras alone got 1 right.

### Demo video

https://youtu.be/B9UAhwTOQHU, 55 seconds. Every phone screen is recorded from the live site in a real call between two browsers. The voices are computer-made and labelled so, and some waiting time is cut, so don't quote the app's speed from it.

It shows an unclear phrase and "phir se bolo?", the three guesses, the clear voice on the family's side, a phrase it was never taught found by topic, Tamil, teaching a phrase twice, and "Try an example".

If P1 goes well, a short clip of two real phones would make a good extra post. Don't show anyone's email, phone number or open tabs.

### Final submission

The form comes through Discord 1 or 2 days before the end. Only this one counts for the judges.

- [ ] Names of all teammates. Everyone must have registered on Luma before it closed
- [ ] One main track: Call Family More
- [ ] Problem, solution and products, from the answers above
- [ ] Repo, live link and demo video, each opened in a private window
- [ ] Two devices finish a real call on the live site
- [ ] README matches what the app does today
- [ ] Submitted by **8 PM on 29 December**, with a screenshot of the confirmation in our group
- [ ] Nothing pushed to `main` after submitting, unless the site is broken

### Questions judges may ask

| Question | Honest answer |
|---|---|
| Isn't this just speech recognition? | No. In our simulation Saaras alone wrote 0 of 12 worn phrases correctly, and the app still offered the right one every time, because it compares with how this person said it before |
| Did you test with patients? | No. Computer-made voices and our own voices so far |
| What if it's wrong? | Nothing is said until the person taps. They can listen first, and a wrong tap can be undone |
| Why not let AI guess freely? | It would put words in someone's mouth. We tried free suggestions from what was heard and it copied nonsense, so now it only offers clean phrases |
| What do you store? | Nothing on our server. What it learned stays in the person's browser |
| Isn't copying a voice risky? | It needs the person's consent, it only says phrases they tap, and the family sees that it's a computer copy. The recording stays on their device |
| What does the family need? | A browser and the link |

## How it works

The README explains the idea. This is the map for changing it.

| File | Job |
|---|---|
| `app/match.py` | Sound fingerprints (MFCC), comparison (dynamic time warping), joining the two scores |
| `app/sarvam.py` | Every call to Sarvam: Saaras, Prism, Bulbul, Mayura, 105B, Dictate, voice cloning, Token Factory |
| `app/own_voice.py` | Shortens the old recording, and cuts off what voice cloning adds after a phrase |
| `app/main.py` | FastAPI routes, input checks, request limits |
| `app/calls.py` | Passes for joining a LiveKit call |
| `web/src/call.ts` | The call itself, used by both sides |
| `web/src/join.ts` | The family's page, opened from the link |
| `web/src/app.ts` | Recording, Talk and My phrases screens, storage in the browser |
| `web/src/own-voice.ts` | Reads an old recording, keeps the part with most talking, saves it in the browser |
| `web/src/languages.ts` | First phrases, topics with their phrases, and the speaker's words on screen, for each language |
| `web/src/pictures.ts` | The drawings, and which words pick which drawing |
| `web/src/shared.ts` | Small helpers used by both pages |
| `web/static/` | HTML and CSS. The `.js` files are built, so never edit or commit them |
| `scripts/simulate.py` | Accuracy check with simulated speech |
| `scripts/make_example.py` | Rebuild the bundled computer-voice example (`uv run --env-file .env python -m scripts.make_example`) |
| `tests/` | Fast tests that never call Sarvam |
| `tests/browser/` | The whole app in real browsers, against real Sarvam and LiveKit |

| Route | Takes | Returns |
|---|---|---|
| `POST /api/learn` | `lang`, `audio` | `take` (fingerprint), `heard` |
| `POST /api/guess` | `lang`, `audio`, `phrases` | `guesses` (top 3), `sure`, `take`, `heard` |
| `POST /api/say` | `lang`, `text` | `audio` |
| `POST /api/own-voice` | `lang`, `text`, `audio` (5 to 15 s), `agreed: true` | `audio` |
| `POST /api/list` | `lang`, `audio` | `phrases` to check before adding |
| `POST /api/translate` | `lang`, `to`, `text` | `text`. Also fixes Hindi typed in English letters |
| `POST /api/ideas` | `lang`, `topic`, `heard`, `phrases`, `more` | `phrases`, closest in sound first. `more` adds new ones from 105B, or DeepSeek if that fails |
| `POST /api/call` | `room`, or nothing to start a new call | `url`, `token`, `room` |

`audio` is base64 WAV, 16 kHz, mono, 16-bit.

### Where things are saved

| What | Where | Who can see it |
|---|---|---|
| Phrases, sound fingerprints, what Saaras heard, pictures | The browser's IndexedDB `phir-se-bolo-2`, table `phrases` | Only this browser on this device |
| The old recording for "their own voice" | IndexedDB `phir-se-bolo-voice`. Not in a copy | Same. Sent to our server and Sarvam for each new phrase |
| Chosen language, "Clear voice in" | `localStorage` | Same |
| Recordings | Nowhere | Sent to our server and Sarvam for one answer |

**So everyone who opens the site starts fresh.** They get the same first picture cards, which can be tapped straight away, but the app knows nobody's voice yet. This is on purpose: Dadi's recordings only help with Dadi's voice, and would make guesses worse for anyone else. A private window, another browser or another phone also starts fresh. **Try an example** works without teaching; **Save a copy** and **Open a copy** under My phrases move phrases, examples, and photos without a server.

If you change what is saved, keep old data working: people may already have phrases.

### What happens in a call

1. "Call family" asks `/api/call` for a pass. The link is `/join.html#code`. The code never reaches our server's logs, because it is after the `#`.
2. The speaker sends two sounds: their microphone all the time, and a second one for the clear voice, silent until used.
3. A tapped phrase goes as a small message (`phrase`: text, language, picture name), and the clear voice plays into the second sound.
4. While the speaker looks for words, a `finding` message with the topic goes to the family.
5. If the family chose another language, their page mutes the clear voice, translates the text and plays Bulbul itself. With "their own voice", the speaker's page does it instead: the family's page sends its language (`hear-in`), and the translated own voice plays into the call.
6. A call has two people at most and ends after 10 minutes alone.

## Checking your work

Always, before pushing:

```bash
npm --prefix web run build
uv run python -m pytest
```

**After changing anything people see or touch,** run the whole app in real browsers. It teaches phrases with computer voices, makes a call, guesses, undoes a wrong tap, finds a phrase by topic and hears it in Tamil. It uses a few rupees of Sarvam credit.

```bash
npm --prefix tests/browser install
npx --prefix tests/browser playwright install chromium
uv run --env-file .env python -m tests.browser.voices     # once, makes the recordings

node tests/browser/test.mjs                                # http://localhost:8080 must be running
node tests/browser/own-voice.mjs                           # their own voice, also in a call
URL=https://phir-se-bolo.vercel.app node tests/browser/test.mjs   # the live site, after a push
```

Screenshots land in `tmp/shots/`. Look at them. To check only the microphone-free example and phrase copies, run `node tests/browser/test.mjs --local-features-only`. For those checks plus guided onboarding (remembered language, cancelled/failed take, retry, resume, and a fresh test after two takes), run `node tests/browser/test.mjs --onboarding-only`. Both modes still use Sarvam but need no LiveKit or prepared fake microphone recordings; onboarding uses Chromium's synthetic microphone. The full run also tests calls with the prepared computer voices.

**After changing matching or phrases,** run the simulation and compare with the tables in the README:

```bash
uv run --env-file .env python -m scripts.simulate                # Hindi
uv run --env-file .env python -m scripts.simulate ta-IN bn-IN     # other languages
```

**By hand, on a phone:** hold the button, tap a card, listen first, "None of these", a topic, "More ideas", hang up.

## Rules

1. **Stack:** Python for the server and all audio logic, TypeScript for the browser. Ask the team before adding a framework or a large dependency. **Free services only.**
2. **Sarvam docs first.** Read https://docs.sarvam.ai/api/developer-tools/build-with-ai.md before writing Sarvam code. Look up models and parameters instead of guessing. All Sarvam calls go in `app/sarvam.py`.
3. **Never commit** `.env`, API keys, or anyone's voice recordings.
4. **Privacy:** the server must not save or log audio, fingerprints or phrases. If that changes, update the README's Privacy section in the same commit.
5. **Honest claims.** Don't write that something works with real patients, or in a language, unless we tested it. Label simulated results as simulated.
6. **Sound matching must work alone** when Sarvam is slow or down.
7. **Nothing is said for the speaker.** They always tap first.
8. **Commits:** short and plain, like "Fix echo on Android". No AI co-author lines or "generated by" trailers.
9. **`main` is the live site.** Use a branch for anything bigger than a small fix, check it, then merge. Never force-push `main`.

## The look

Yellow, black, green and red, like an STD/PCO phone booth, with one typeface (Anek) for every script. Keep it that way:

- Black means press, green means call, red means recording or hang up. Nothing else is red.
- **One clear next step on each screen,** as the black button. Two people got confused about what to press. Put rarely used things behind a closed row, and don't add a button without checking what can go.
- White is only for things you can tap, type in or read as an answer.
- No gradients, shadows, emoji, or decoration that doesn't say something. New drawings go in `pictures.ts` with the same thick black outline.
- The person using it may be old, may not read well, and may have a shaky hand. Big targets, few words, pictures first.
- Check at 320, 390 and 1280 pixels wide, and with a long phrase in Malayalam or Tamil.

## When something breaks

| Problem | Do this |
|---|---|
| The live site broke after a push | `git revert HEAD`, push, then find the cause |
| Your push didn't go live | See the tick or cross next to the commit on GitHub. [Start here](#start-here), step 5 |
| "Calls aren't set up on this server yet" | The three `LIVEKIT_` keys are missing |
| Calls stopped working for everyone | LiveKit's free minutes for the month may be used up (5,000, counted per person). Message me. Don't leave test calls open |
| "Out of Sarvam credits" | Your own key: add credits. The live site: message me |
| "Too many tries" | 60 requests a minute per address. Wait a minute |
| "Something in that request wasn't right" | The server prints which field, without the content. Usually a recording over 30 seconds |
| No microphone | It needs `https://` or `localhost`. In-app browsers (Instagram, WhatsApp) often block it, so open the link in Chrome or Safari |
| The family hears nothing | Silent switch and volume first. If the screen says "Tap here to hear them", tap it |
| Echo or a whistle | Both devices are in one room. Use earphones |
| Guesses are bad | Too few examples. Record each phrase twice more, in the same place, with the same phone |
| Taught phrases are gone | Another browser, a private window, or cleared data |

Only I can open Vercel (hosting, logs, live keys) and the live LiveKit project. Everything else, you can do.

## Decisions made

- **Never ask the family what was meant.** Only the speaker knows. Help the speaker find it.
- **Calls:** LiveKit Cloud. Its secret stays on the server. The free plan stops new calls once the monthly minutes run out, so keep some for judging.
- **Hosting:** Vercel, because the team wants a free host.
- **Translation:** Mayura (`mayura:v1`, `classic-colloquial`, `fully-native`). `sarvam-translate:v1` turned "पानी दे दो" into "Two of water".
- **Two people per call:** LiveKit Cloud let a third person in despite our limit, so `app/calls.py` checks who is on the call before giving out a pass. Keep that check.
- **Phrases stay on each device.** One person's recordings only help with their own voice.
- **105B never sees what was heard.** It copied the wrong words into its suggestions. It writes clean phrases, and Prism sorts them by sound.
- **Their own voice isn't in a copy.** Copies get sent around, and a voice recording is more private than phrases.
- **The help phrase is never machine-translated.** Mayura turned it into a question in Telugu.
- **Guesses are always shown,** even with "I'm not sure", because the right phrase is often there.
