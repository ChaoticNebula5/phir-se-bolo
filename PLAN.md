# Plan

For everyone on the team and their coding agents. Read this and [README.md](README.md) before changing anything. If the code and this file disagree, trust the code and fix this file.

**Deadline: 30 December 2026, 12 AM IST. 29 December is the last full day.**

## The goal

A calling app for people whose speech is unclear, for example after a stroke. During a call they speak, the app shows its three best guesses from phrases their family has taught it, they tap one, and the family hears it in a clear voice.

It only guesses phrases it has been taught. It does not try to understand any new sentence, and it is not a medical device.

## Pick up here

**Dhruv is away on 27 and 28 December.** Anyone on the team, or their coding agent, can continue from this file alone.

1. **Get access.** You need to be a collaborator on this repo. Dhruv adds people at *Settings → Collaborators*.
2. **Get your own keys.** A Sarvam key from https://indus.sarvam.ai/key-management goes in your own `.env`. For calls, make a free LiveKit Cloud project or run LiveKit locally (README, "Calls"). You don't need the keys of the live site.
3. **Pick the first task below with an open owner**, put your name on it, and give your agent this: *"Read README.md and PLAN.md, then do task N. Follow the rules."*
4. **Pushing to `main` updates https://phir-se-bolo.vercel.app in about 30 seconds.** Open the site afterwards and try it. If it broke, run `git revert HEAD` and push.

**Every day needs at least one real commit before midnight IST** (daily commits earn points, and all five days earn a bonus). Tasks 9 to 12 are small enough for one evening each.

**When something new works on the live site**, send "Update your project" on the hackathon page with the same details as before. Reviews take about 3 hours and stop between 12 AM and 8 AM. Tick only the Sarvam products we really use. Today that is Prism, Saaras, Bulbul and Mayura.

## What works today

Checked on the live site on 26 December:

- Teach phrases, guess, speak the chosen one, learn from the tap, undo a wrong tap
- Say "I'm not sure" when it doesn't sound like a taught phrase. **It says this too often**, see task 6
- Tap a picture card to say a phrase without speaking. Listen to a guess before sending it
- Call family with a link. Works between a laptop and an iPhone on different networks. **Not tried between two phones yet**
- The family picks a language and hears the phrase in it (tested Hindi to Tamil)
- When every guess is wrong, type what was meant, or the family types it on a call, and the app learns it
- A team member tried it with their own clear voice and reports the right phrase was always in the top three. Everything else is simulated speech. Not tested with anyone who has unclear speech

| File | Job |
|---|---|
| `app/match.py` | Sound fingerprints (MFCC), comparison (dynamic time warping), joining the two scores |
| `app/sarvam.py` | Every call to Sarvam: Saaras, Prism, Bulbul, Mayura |
| `app/main.py` | FastAPI routes, input checks, request limits |
| `app/calls.py` | Passes for joining a LiveKit call |
| `web/src/call.ts` | The call itself, used by both sides |
| `web/src/join.ts` | The family's page, opened from the link |
| `web/src/app.ts` | Recording, Teach and Talk screens, storage in the browser |
| `web/src/languages.ts` | First phrases and the speaker's words on screen, for each language |
| `web/src/pictures.ts` | The drawings, and which words pick which drawing |
| `web/src/shared.ts` | Small helpers used by both pages |
| `web/static/` | HTML and CSS. The `.js` files are built, so never edit or commit them |
| `scripts/simulate.py` | Accuracy check with simulated speech |
| `tests/` | Fast tests that never call Sarvam |

| Route | Takes | Returns |
|---|---|---|
| `POST /api/learn` | `lang`, `audio` | `take` (fingerprint), `heard` |
| `POST /api/guess` | `lang`, `audio`, `phrases` | `guesses` (top 3), `sure`, `take`, `heard` |
| `POST /api/say` | `lang`, `text` | `audio` |
| `POST /api/translate` | `lang`, `to`, `text` | `text`. Also fixes Hindi typed in English letters |
| `POST /api/call` | `room`, or nothing to start a new call | `url`, `token`, `room` |

`audio` is base64 WAV, 16 kHz, mono, 16-bit.

## Setup

Follow "Run it" in the README. Each person uses their own Sarvam API key in their own `.env`. Before every commit:

```bash
npm --prefix web run build
uv run python -m pytest
```

If you change matching, also run the simulation (it uses a few rupees of credit) and compare with the table in the README:

```bash
uv run --env-file .env python -m scripts.simulate
```

## Rules

1. **Stack:** Python for the server and all audio logic, TypeScript for the browser. Ask the team before adding a framework, a paid service or a large dependency.
2. **Sarvam docs first.** Read https://docs.sarvam.ai/api/developer-tools/build-with-ai.md before writing Sarvam code. Look up models and parameters instead of guessing. All Sarvam calls go in `app/sarvam.py`.
3. **Never commit** `.env`, API keys, or anyone's voice recordings.
4. **Privacy:** the server must not save or log audio, fingerprints or phrases. If that changes, update the README's Privacy section in the same commit.
5. **Honest claims.** Don't write that something works with real patients, or in a language, unless we tested it. Label simulated results as simulated.
6. **Sound matching must work alone** when Sarvam is slow or down.
7. **Commits:** say what changed and why. No AI co-author lines or "generated by" trailers.
8. **One task, one branch** (`task-4-translation`), then a pull request. Keep `main` working. Put your name on a task below before starting it.

## The look

Yellow, black, green and red, like an STD/PCO phone booth, with one typeface (Anek) for every script. Keep it that way:

- Black means press, green means call, red means recording or hang up. Nothing else is red.
- White is only for things you can tap, type in or read as an answer.
- No gradients, shadows, emoji, or decoration that doesn't say something. New drawings go in `pictures.ts` with the same thick black outline.
- The person using it may be old, may not read well, and may have a shaky hand. Big targets, few words, pictures first.
- Check at 320, 390 and 1280 pixels wide, and with a long phrase in Malayalam or Tamil.

## Tasks

### For people (an agent can't do these)

**1. Call between two phones** · Owner: _open_ · 10 minutes
One iPhone and one Android, one on Wi-Fi and one on mobile data, in different rooms. Talk for two minutes and send three phrases. Write down: any echo on loudspeaker, how long the clear voice takes, and whether guesses stay right while the other person talks.

**2. Test with real voices** · Owner: _open_ · 30 minutes per person
Teach six phrases, twice each, including the similar "पानी दे दो", "दवाई दे दो" and "खाना दे दो". Say each one five times. Count: first, in the top three, or not there. Repeat with a fan or TV on. Put a table in the README that describes people only in general terms, such as "2 team members, clear speech". If someone with unclear speech wants to try, get their clear consent first, stop whenever they want, and keep names and recordings out of this repo.

**3. Check the languages** · Owner: _open_ · 5 minutes per language
Everything in `web/src/languages.ts` except Hindi and English is a draft. Read your language's lines out loud. Fix what nobody would say, and note in the README who checked it ("checked by a native speaker").

**4. Submission** · Owner: _open_ · 29 December
The final form comes through Discord 1 to 2 days before the end. Everyone on the team must be registered on Luma. Record a new demo video, because the [current one](https://youtu.be/pBIEQ_2zvHU) shows the old design. Open every link in a private window. Submit by 8 PM.

### For an agent

**5. Watch the free limits** · Owner: _open_
See how long the first visit takes after an hour without visitors. After a few quiet minutes it was fine: 0.4 s for the page and 0.2 s for the server. Check that two devices don't share one request limit (60 a minute, `protect()` in `app/main.py`).

**6. Make "I'm not sure" less nervous** · Owner: Dhruv, needs numbers from the live site
`doubt()` in `app/match.py` was tuned on simulated speech. With a real voice it doubted guesses that were right. Each guess on the live site logs one line with numbers only: `doubt 0.57, known 0.51, nearest [3.04, 3.42, 3.77]`. Collect about 20 lines from *Vercel → phir-se-bolo → Logs* for phrases that were taught and 10 for phrases that weren't, then move the cut-off (0.82 and 0.04 in `doubt()`). Run `scripts.simulate` before and after. **Done when** taught phrases are doubted less than one time in ten.

**9. The family says it instead of typing** · Owner: _open_ · good for 27 December
Typing Hindi is hard for many people. On the family's "What did they mean?" form (`web/src/join.ts`), add a hold-to-speak button that fills the text box, so they can still correct it.
- Move `openMic`, `to16k`, `wav` and `holdToRecord` from `web/src/app.ts` into a new `web/src/record.ts` and use them on both pages.
- Add a route `POST /api/write` (`lang`, `audio` → `text`) that calls Saaras in its normal transcribing mode, not `verbatim`. Look the mode up in the docs. Don't log the text.
- **Done when** a test covers the route and a phrase spoken on the family's page is learned on the other side.

**10. Move what it learned to another phone** · Owner: _open_ · good for 28 December
A phrase taught on one device exists only there. Under Teach, add "Save a copy" (downloads one JSON file with phrases, examples and pictures) and "Open a copy" (merges it: same language and text joins, keep the last 8 examples). Check the file's shape before saving anything. No server and no accounts. **Done when** a copy from a laptop works on a phone.

**11. Add to the home screen** · Owner: _open_ · small
A web manifest, PNG icons made from `web/static/icon.svg` (180, 192, 512), and `apple-touch-icon`. Name "Phir Se Bolo", colour `#ffc619`. **Done when** it opens full screen from the home screen on iPhone and Android and the microphone still works.

**12. The rest of the speaker's screen in their language** · Owner: _open_
The big words are already in 11 languages. The small status lines ("Listening...", "I'm not sure...", "Learned it.") are only in English. Move them to `languages.ts`, starting with Hindi. Fall back to English when a language has none.

### Done

7\. New design with picture cards and "listen first". 8\. Family teaches a missed phrase. Also: "I'm not sure", the public link, translation for the family, first phrases in 11 languages.

### Only if everything above is done
- Sarvam 105B: suggest phrases to teach from a short description of the person's day.
- Voice cloning: use the person's own earlier voice for the clear speech, only with their consent.

## Decisions made

- **Calls:** LiveKit Cloud. Its secret stays on the server. The free plan stops new calls once the monthly minutes run out, so keep some for judging.
- **Hosting:** Vercel, because the team wants a free host.
- **Translation:** Mayura (`mayura:v1`, `classic-colloquial`, `fully-native`). `sarvam-translate:v1` turned "पानी दे दो" into "Two of water".
- **Two people per call:** LiveKit Cloud let a third person in despite our limit, so `app/calls.py` checks who is on the call before giving out a pass. Keep that check.

## Timeline

| Day | Aim |
|---|---|
| 26 Dec | Done: call, public link, translation, new design |
| 27 Dec | Tasks 1 and 3. Task 9 |
| 28 Dec | Task 2. Tasks 6 and 10. Watch Discord for the final form |
| 29 Dec | No new features after noon. New demo video, README, submit by 8 PM |
