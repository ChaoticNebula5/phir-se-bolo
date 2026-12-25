# Phir Se Bolo

**Voice calls for people with unclear speech.** After a stroke, many people know exactly what they want to say, but the words come out slurred. Families keep asking "phir se bolo" (say it again). This app learns how one person says their everyday phrases, then helps their family understand them.

Built for the Sarvam Year-End Hackathon 2026, **Call Family More** track.

## How it works

1. **Teach:** the family records each everyday phrase twice, the way the person says it.
2. **Talk:** they hold the button and speak. The app shows its three best guesses.
3. **Tap:** they tap the right one, and it is spoken in a clear voice.
4. **Learn:** every tap saves another example of how they say it.

## How it guesses

Two opinions are joined, because they fail in different ways:

- **By sound, on the device** ([`public/match.js`](public/match.js)). Compares the recording with earlier ones. It needs no words, so it still works when speech recognition writes nonsense.
- **By what Sarvam heard** ([`sarvam.js`](sarvam.js)). Saaras writes down what it hears, even if wrong. Prism compares that with what Saaras wrote for each phrase before.

If Sarvam can't be reached, the sound match works alone.

| Sarvam product | Job |
|---|---|
| Saaras v4 | Writes down what the speech sounds like |
| Prism | Gives each saved phrase a probability |
| Bulbul v4 Flash | Says the chosen phrase clearly |

## First results (simulated speech only)

We have **not tested this with real people yet**. For now, Bulbul reads 12 Hindi phrases with softened or missing consonants, then the audio is slowed and muffled. Two recordings teach the app and a third is guessed.

| Simulated speech | Saaras alone, exact | Right phrase first | Right phrase in top 3 |
|---|---|---|---|
| Slurred | 12/12 | 12/12 | 12/12 |
| Worn consonants | 0/12 | 11/12 | 12/12 |
| Very worn consonants | 0/12 | 12/12 | 12/12 |

Real unclear speech varies far more than this. Run it yourself with `npm run try` (needs ffmpeg and uses a few rupees of credit).

## Run it

You need [Node.js 22 or newer](https://nodejs.org) and a [Sarvam API key](https://indus.sarvam.ai/key-management). There is nothing to install.

```bash
cp .env.example .env   # then add your SARVAM_API_KEY
npm start              # open http://localhost:8080
npm test
```

Record at least two phrases under **Teach**, then switch to **Talk**.

## Privacy

Voice data stays in the browser on that device. Audio is sent to Sarvam only to be turned into text, and our server does not save it.

## Status

- [x] Teach phrases, guess, speak, learn from taps
- [ ] Live call between two phones
- [ ] Test with people who have unclear speech, with their consent
- [ ] Starter phrases in every language (the voice and language menu covers 11, but only Hindi has been tested)

This is a communication aid, not a medical device.
