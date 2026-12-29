# Phir Se Bolo

**Phone calls for people with unclear speech.** After a stroke, many people know exactly what they want to say, but the words come out slurred. On a call, the family keeps asking "phir se bolo" (say it again), and calls get harder for everyone. This app learns how one person says their everyday phrases. When they aren't understood, they say it again, tap what they meant, and the family hears it in a clear voice, in their own language.

**Try it: https://phir-se-bolo.vercel.app** · **[Watch the demo](https://youtu.be/G6BiEXfn7Wg)** (under 2 minutes)

[![Two phones on a call. Papa tapped "I want tea" in Hindi, and Ravi's phone shows and says it in Gujarati](docs/images/demo.jpg)](https://youtu.be/G6BiEXfn7Wg)

The demo was filmed on two iPhones with the live app, with a few screens captured straight from it. The unclear speech is acted by our team, and waiting time is shortened.

Built by team avengerZ for the Sarvam Year-End Hackathon 2026, **Call Family More** track. It works in the browser on a phone or laptop, with nothing to install.

| Hold and speak | Three guesses | None of them? Pick a topic | The family's phone |
|---|---|---|---|
| ![The microphone button is red while it listens](docs/images/speak.png) | ![Three picture cards, each with a button to listen first](docs/images/guesses.png) | ![Topics shown as pictures: food, pain, washing, family](docs/images/topics.png) | ![The phrase in large Tamil letters, with the original Hindi below](docs/images/family.png) |

## Try it in a minute

**Without a microphone:** open the site and tap **See an example**. It plays a computer-made unclear voice. Tap one of the three guesses to hear it clearly. Nothing is saved.

**With your own voice:**

1. Tap **Start** and pick a phrase. Hold the button and say it as unclearly as you like, twice, in the same way.
2. Tap **Test your phrase**, say it once more, and tap the right guess.
3. Tap **Call family** and send the link to another phone. Talk normally. Then hold the button, say the phrase, and tap what you meant. If both phones are in one room, use earphones.

You can change the website language at the top. The family picks the language they hear on their own screen.

## What it does

1. **Teach.** The family records each everyday phrase twice, the way the person says it.
2. **Talk.** On a call, they hold the button and say it again. The app shows its three best guesses, and says "I'm not sure" if it doesn't sound like anything it was taught.
3. **Tap.** They tap the right one, and it is spoken into the call in a clear voice. Nothing is ever said for them without a tap.
4. **Learn.** Every tap saves another example of how they say it.

- **Calls by link.** The other person opens the link in a browser and both talk normally. When a card is tapped, the clear voice plays into the call and the words appear on the other screen. The person's microphone pauses only while the clear voice plays, so it isn't heard twice.
- **11 languages.** The phrase is translated, spoken in the language the family chose, and shown with the original words underneath. If translation fails, they hear the original.
- **When every guess is wrong.** Only the speaker knows what they meant, so they tap **None of these** and pick a topic from pictures: food, pain, washing, family, home or rest. The app shows phrases about it, with the ones that sound closest to what they just said first. **More ideas** asks Sarvam 105B for new ones. Meanwhile the family's screen shows the topic, so they can help with a yes or no question.
- **I need help.** Always at the top of the Talk screen. One tap says it in a clear voice. It only speaks. It doesn't phone or alert anyone.
- **Their own voice.** From a short recording made when the speech was clear, such as an old WhatsApp voice note, the app says the phrases in a computer copy of that voice, in the family's language too. The person has to agree first, and the family's screen says it's a computer copy. If that voice is slow or unavailable, the usual clear voice speaks instead.
- **Teach by talking.** Instead of typing, a family member can say what the person often asks for, like "she asks for tea, then says turn off the fan". The app turns it into phrases, and they check the list before adding it.
- **Without speaking.** Every phrase is a picture card that can be tapped to say it. The small speaker button beside each guess plays it to the person first, without sending it to the call. A card can use one of our drawings or the family's own photo.
- **Typing Hindi in English letters.** "chashma de do" is saved as "चश्मा दे दो".

## Built on eight Sarvam products

| Sarvam product | Job |
|---|---|
| Saaras v4 | Writes down what the speech sounds like |
| Prism | Gives each saved phrase a probability, and says whether it was a known phrase at all. Sorts the phrases of a topic by sound |
| Bulbul v4 Flash | Says the chosen phrase clearly, in 11 languages |
| Sarvam 105B | Thinks of more phrases about a topic when none of ours is right |
| Token Factory (DeepSeek V4.1 Flash) | Does the same job if Sarvam 105B is slow or down, so "More ideas" still works |
| Dictate | Turns a family member's description into a list of phrases |
| Voice cloning | Says the phrase in the person's own voice, from a short old recording |
| Mayura | Translates phrases for the family. The transliteration API next to it turns English letters into Indian scripts |

## How a guess is made

```
 browser (TypeScript)                     server (Python, FastAPI)
 hold and speak ── 16 kHz WAV ──► 1. make a sound fingerprint
 + saved fingerprints                2. compare it with saved ones ─────┐
                                     3. Saaras: write what it hears     │
                                     4. Prism: chance of each phrase ───┤
 three cards ◄───── top 3 ────────── 5. join both opinions ◄────────────┘
 tap one ───────── the phrase ─────► 6. Bulbul: say it clearly
 save this attempt as a new example
```

Two opinions are joined, because they fail in different ways:

- **By sound** ([`app/match.py`](app/match.py)). Turns speech into MFCC features and compares them with dynamic time warping, so speaking slower doesn't matter. It needs no words, so it still works when speech recognition writes nonsense.
- **By what Sarvam heard** ([`app/sarvam.py`](app/sarvam.py)). Saaras writes down what it hears, even if wrong. Prism compares that with what Saaras wrote for each phrase before.

**When nothing fits.** Ranking phrases always produces a winner, even for something never taught. So the app also checks whether the best phrase sounds clearly closer than the others, and asks Prism whether it was one of the known phrases at all. If both together look doubtful, it says so above the guesses. It still shows them, because the right phrase is often there.

If Sarvam's speech recognition can't be reached, the sound match works alone. If someone taps the wrong card, tapping another one or "None of these" takes the lesson back.

Calls use [LiveKit](https://livekit.com): [`web/src/call.ts`](web/src/call.ts) in the browser, and [`app/calls.py`](app/calls.py) to hand out short-lived passes. Each call has a random code and room for two people.

## First results (simulated speech only)

We have **not tested this with people who have unclear speech yet**. For now, Bulbul reads 12 Hindi phrases with softened or missing consonants, then the audio is slowed and muffled. Two recordings teach the app and a third is guessed.

| Simulated speech | Saaras alone, exact | Right phrase first | Right phrase in top 3 |
|---|---|---|---|
| Slurred | 12/12 | 12/12 | 12/12 |
| Worn consonants | 0/12 | 11 or 12/12, varies by run | 12/12 |
| Very worn consonants | 0/12 | 12/12 | 12/12 |

To test "I'm not sure", each phrase is also said to an app that was never taught it:

| Simulated speech | Never-taught phrases caught | Taught phrases wrongly refused |
|---|---|---|
| Slurred | 34/36 | 0/36 |
| Worn consonants | 35/36 | 4/36 |
| Very worn consonants | 31/36 | 6/36 |

The cut-off was chosen using these same recordings, so expect worse on new voices.

**When it was never taught.** We said 72 Hindi phrases (12 for each topic, worn consonants) and picked the right topic. Saaras alone wrote 1 of 72 correctly. Prism put the right phrase first 51 times, and in the first six, which is one screen, 69 times. This only covers phrases that are in the app's own list.

<details>
<summary><b>The other ten languages</b> (six phrases each)</summary>

The same check with six starter phrases per language and worn consonants (English is only slurred):

| Language | Right phrase first | In top 3 | Never-taught caught | Taught wrongly refused |
|---|---|---|---|---|
| English | 6/6 | 6/6 | 18/18 | 0/18 |
| Bengali | 6/6 | 6/6 | 17/18 | 6/18 |
| Gujarati | 6/6 | 6/6 | 17/18 | 0/18 |
| Kannada | 6/6 | 6/6 | 18/18 | 0/18 |
| Malayalam | 5/6 | 6/6 | 15/18 | 1/18 |
| Marathi | 6/6 | 6/6 | 17/18 | 1/18 |
| Odia | 6/6 | 6/6 | 18/18 | 3/18 |
| Punjabi | 6/6 | 6/6 | 13/18 | 0/18 |
| Tamil | 6/6 | 6/6 | 18/18 | 0/18 |
| Telugu | 6/6 | 6/6 | 18/18 | 1/18 |

Six phrases is a small test, and computer voices are far more regular than people.

</details>

Real unclear speech varies far more than this. Run it yourself (needs ffmpeg and uses a few rupees of credit):

```bash
uv run --env-file .env python -m scripts.simulate              # Hindi
uv run --env-file .env python -m scripts.simulate ta-IN bn-IN  # other languages
```

## Run it

You need [uv](https://docs.astral.sh/uv/) (it installs Python for you), [Node.js 20 or newer](https://nodejs.org) to build the browser code, and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```bash
cp .env.example .env                       # then add your SARVAM_API_KEY
npm --prefix web ci
npm --prefix web run build
uv run --env-file .env uvicorn app.main:app --port 8080
```

Open http://localhost:8080 and tap **See an example**, or **Start** to record a phrase twice.

### Calls

Calls also need a LiveKit server. Add the URL, key and secret of a [LiveKit Cloud](https://cloud.livekit.io) project to `.env`, or run one on your own computer:

```bash
docker run --rm --network host livekit/livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1
# in .env: LIVEKIT_URL=ws://127.0.0.1:7880  LIVEKIT_API_KEY=devkey  LIVEKIT_API_SECRET=secret
```

Then open the call link in a second browser window. To call between phones, the app must be on an HTTPS address, or browsers block the microphone.

### Tests

```bash
uv run python -m pytest                                 # 64 quick tests, no keys needed

npm --prefix tests/browser install                      # the whole app in real browsers, uses a few rupees of credit
npx --prefix tests/browser playwright install chromium
uv run --env-file .env python -m tests.browser.voices   # once, makes the recordings
node tests/browser/test.mjs                             # teach, call, guess, topics, Tamil
node tests/browser/own-voice.mjs                        # their own voice, also in a call
```

## Privacy

What the app learns (sound fingerprints and text, not the audio) is saved in the browser on that device. A family member's spoken list goes to our server and Sarvam once, and only the phrases they add are saved. For each guess, the recording and the saved examples go to our server, which does not keep them. The recording and the text of the phrases are sent to Sarvam. The app does not upload personal photos. During a call, live audio, the tapped phrases and the chosen topic pass through LiveKit. This app does not record calls or send LiveKit any names.

The old recording for "their own voice" is the one piece of audio the app saves. It stays in that browser, and isn't part of a copy. It is sent to our server and Sarvam each time a new phrase is spoken in that voice. Our server doesn't keep it, and we don't create a saved voice at Sarvam. **Remove it** deletes it from the device.

Browsers can clear saved data, so keep a copy. Use **My phrases → Use this on another phone → Save a copy**, and **Open a copy** if you change phones. A copy contains the phrases, how they sound, and any photos, so share it only with family. Opening a copy is local and merges phrases with the same language and text, retaining the last eight examples. An invalid copy changes nothing.

## Status

- [x] Teach phrases, guess, speak, learn from taps
- [x] Say "I'm not sure" when nothing fits
- [x] Find a phrase it was never taught, by topic (tested between two browsers with simulated speech)
- [x] Live call between a laptop and a phone on different networks
- [x] Public link
- [x] Live call between two iPhones, one of them the speaker's: teach, guess, "I need help", and Hindi heard in Gujarati (a teammate acted the unclear speech)
- [x] Teach by talking, and phrases in the person's own voice (tested on an iPhone with a teammate's voice)
- [ ] Ask families whether the copied voice really sounds like the person
- [ ] Test with people who have unclear speech, with their consent
- [ ] Native speakers check the phrases and translations outside Hindi and English. They are drafts, and some hints on those screens are still in English

The typeface is [Anek](https://github.com/EkType/Anek) (SIL Open Font License). The drawings were made for this app.

This is a communication aid, not a medical device.
