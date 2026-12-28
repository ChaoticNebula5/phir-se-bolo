# Phir Se Bolo

**Voice calls for people with unclear speech.** After a stroke, many people know exactly what they want to say, but the words come out slurred. Families keep asking "phir se bolo" (say it again). This app learns how one person says their everyday phrases, then helps their family understand them.

**Try it: https://phir-se-bolo.vercel.app**

![The main screen: teach a phrase, try an example, and picture cards for everyday phrases](docs/images/home.png)

Tap **Try an example** to hear a computer-made voice. Tap one of the three guesses to hear it clearly. No microphone permission needed, and the example doesn't change what the app has learned.

1. Choose **Website language**, then **Continue**. Only the selected language is shown until you open the selector; you can change it later in the header.
2. Tap **Teach a phrase**, choose a picture card, and record it twice. Progress goes from **0 of 2** to **2 of 2**. Saved takes survive leaving or reloading, so you can resume.
3. Tap **Test your phrase**, make a fresh recording, and choose the right guess. The test works after just one taught phrase; with no alternatives to compare, it says **I'm not sure**. Testing alone does not teach anything until you choose a guess.
4. Under **Talk**, tap **Call family** and open the link on another phone. Use earphones if both are in the same room. Hold the button, say a phrase and tap the right guess.

Returning visitors go straight to the main screen. **Teach** manages phrases, pictures, and copies; **Test your phrase** stays in the main navigation. Website language is separate from the family's **Clear voice in** choice. Small prompts are available in Hindi and English; the other nine languages use English for prompts that have not been translated. Their phrase lists remain drafts needing native-speaker review.

You can add the site to your phone's home screen. It includes standalone-app metadata and icons, and requests persistent browser storage where supported. This is not an offline app or a guarantee against data being cleared: keep a family-only copy under **Teach**. Home-screen microphone use still needs checking on physical iPhone and Android devices.

[Watch the demo](https://youtu.be/B9UAhwTOQHU) (55 seconds, recorded in the live app, with computer-made voices).

Built for the Sarvam Year-End Hackathon 2026, **Call Family More** track.

## How it looks

| Hold and speak | Three guesses | None of them? Pick a topic | The family's phone |
|---|---|---|---|
| ![The microphone button is red while it listens](docs/images/speak.png) | ![Three picture cards, each with a button to listen first](docs/images/guesses.png) | ![Topics shown as pictures: food, pain, washing, family](docs/images/topics.png) | ![The phrase in large Tamil letters, with the original Hindi below](docs/images/family.png) |

## How it works

1. **Teach:** the family records each everyday phrase twice, the way the person says it.
2. **Talk:** they hold the button and speak. The app shows its three best guesses, and says "I'm not sure" if it doesn't sound like anything it was taught.
3. **Tap:** they tap the right one, and it is spoken in a clear voice.
4. **Learn:** every tap saves another example of how they say it.

**On a call:** tap **Call family** and send the link. The other person opens it in a browser, with nothing to install, and both talk normally. When a card is tapped, the clear voice plays into the call and the words appear on the other screen. The person's own voice is still heard; their microphone only pauses while the clear voice plays, so it isn't heard twice.

**In another language:** the family can choose to hear the clear voice in any of the 11 languages. The phrase is translated, spoken in that language, and shown with the original words underneath. If translation fails, they hear the original.

**When every guess is wrong:** only the speaker knows what they meant, so asking the family to type it wouldn't help. Instead they tap **None of these** and pick a topic from pictures: food, pain, washing, family, home or rest. The app shows common phrases for that topic, with the ones that sound closest to what they just said first. **More ideas** asks Sarvam 105B for new ones. Whatever they tap is said into the call, and the app remembers how they said it. Meanwhile the family's screen shows the topic, so they can help with a yes or no question.

**Without speaking:** every phrase is a picture card that can be tapped to say it. The small speaker button beside each guess plays it to the person first, without sending it to the call. A card can use one of our drawings or the family's own photo.

Typing Hindi in English letters works too: "chashma de do" is saved as "चश्मा दे दो".

## The pipeline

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

| Sarvam product | Job |
|---|---|
| Saaras v4 | Writes down what the speech sounds like |
| Prism | Gives each saved phrase a probability, and says whether it was a known phrase at all. Sorts the phrases of a topic by sound |
| Bulbul v4 Flash | Says the chosen phrase clearly, in 11 languages |
| Sarvam 105B | Thinks of more phrases about a topic when none of ours is right |
| Mayura | Translates phrases for the family. The transliteration API next to it turns English letters into Indian scripts |

Calls use [LiveKit](https://livekit.com): [`web/src/call.ts`](web/src/call.ts) in the browser, and [`app/calls.py`](app/calls.py) to hand out short-lived passes. Each call has a random code and room for two people.

## First results (simulated speech only)

We have **not tested this with real people yet**. For now, Bulbul reads 12 Hindi phrases with softened or missing consonants, then the audio is slowed and muffled. Two recordings teach the app and a third is guessed.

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

**Other languages.** The same check with six starter phrases per language and worn consonants (English is only slurred):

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

Open http://localhost:8080. Try the microphone-free example, or follow **Teach a phrase** through two recordings and **Test your phrase**. Add more everyday phrases under **Teach** whenever you like.

### Calls

Calls also need a LiveKit server. Add the URL, key and secret of a [LiveKit Cloud](https://cloud.livekit.io) project to `.env`, or run one on your own computer:

```bash
docker run --rm --network host livekit/livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1
# in .env: LIVEKIT_URL=ws://127.0.0.1:7880  LIVEKIT_API_KEY=devkey  LIVEKIT_API_SECRET=secret
```

Then open the call link in a second browser window. To call between phones, the app must be on an HTTPS address, or browsers block the microphone.

Tests: `uv run python -m pytest`. A full run in real browsers is in `tests/browser`, see [PLAN.md](PLAN.md#checking-your-work).

## Privacy

What the app learns (sound fingerprints and text, not the audio) is saved in the browser on that device. For each guess, the recording and the saved examples go to our server, which does not keep them. The recording and the text of the phrases are sent to Sarvam. The app does not upload personal photos. During a call, live audio, the tapped phrases and the chosen topic pass through LiveKit. This app does not record calls or send LiveKit any names.

To move what the app learned, use **Teach → Save a copy**, then **Teach → Open a copy** on the other device. A copy contains the phrases, how they sound, and any photos, so share it only with family. Opening a copy is local and merges phrases with the same language and text, retaining the last eight examples. An invalid copy changes nothing.

## Status

- [x] Teach phrases, guess, speak, learn from taps
- [x] Say "I'm not sure" when nothing fits
- [x] Find a phrase it was never taught, by topic (tested between two browsers with simulated speech)
- [x] Live call between a laptop and a phone on different networks
- [x] Public link
- [x] Family can hear phrases in another language (tested Hindi to Tamil between two browsers; translations not checked by native speakers yet)
- [ ] Live call between two phones, including an iPhone
- [ ] Test with people who have unclear speech, with their consent
- [ ] Native speakers check the phrases outside Hindi and English. They are drafts

The typeface is [Anek](https://github.com/EkType/Anek) (SIL Open Font License). The drawings were made for this app.

This is a communication aid, not a medical device.
