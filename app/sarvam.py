"""Every call to Sarvam. The API key never leaves the server."""

import os
import re
from functools import cache

from sarvamai import AsyncSarvamAI

VOICES = {
    "hi-IN": "suman_hi_companion",
    "bn-IN": "roopa_bn_conversational",
    "en-IN": "aparna_en_companion",
    "gu-IN": "pooja_gu_conversational",
    "kn-IN": "chaitra_kn_conversation",
    "ml-IN": "anagha_ml_companion",
    "mr-IN": "ishita_mr_conversational",
    "od-IN": "rashmita_or_companion",
    "pa-IN": "anand_pa_conversation",
    "ta-IN": "nila_ta_customer",
    "te-IN": "sravani_te_companion",
}

LANGUAGES = {
    "hi-IN": "Hindi", "bn-IN": "Bengali", "en-IN": "Indian English", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam",
    "mr-IN": "Marathi", "od-IN": "Odia", "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu",
}  # fmt: skip


@cache
def _client() -> AsyncSarvamAI:
    return AsyncSarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], timeout=20)


async def hear(wav: bytes, lang: str) -> str:
    """Saaras: what does this sound like? Verbatim, so odd sounds are kept."""
    out = await _client().speech_to_text.transcribe(
        file=("speech.wav", wav, "audio/wav"), model="saaras:v4", mode="verbatim", language_code=lang
    )
    return out.transcript or ""


_COMPARE = (
    "The speaker has unclear speech, so speech recognition often writes the wrong words. "
    "Compare by sound with how each phrase was written before. "
)


async def guess(heard: str, phrases: list[tuple[str, list[str]]]) -> tuple[list[float], float]:
    """Prism: how likely is each (phrase, earlier transcripts), and is it one of them at all?"""
    criteria, known = {}, []
    for i, (text, earlier) in enumerate(phrases):
        criteria[f"p{i}"] = f'They meant "{text}".'
        known.append(f'"{text}"')
        if seen := ", ".join(f'"{h}"' for h in [h for h in earlier if h][-4:]):
            criteria[f"p{i}"] += f" Earlier, speech recognition wrote this phrase as: {seen}"
            known[-1] += f" (written before as {seen})"
    out = await _client().decisions.create(
        model="sarvam-prism",
        state={"speech_recognition_wrote": heard},
        questions={
            "phrase": {
                "type": "choice",
                "instructions": _COMPARE + "Which phrase did they mean?",
                "criteria": criteria,
            },
            "known": {
                "type": "noul",  # Prism's name for a yes/no question
                "instructions": f"{_COMPARE}The known phrases are: {'; '.join(known)}. Did they say one of them?",
                "criteria": {
                    "true": "It sounds like one of the known phrases or how that phrase was written before.",
                    "false": "It sounds like something else.",
                },
            },
        },
    )
    probabilities = out.answers["phrase"].probabilities
    return [probabilities.get(f"p{i}", 0.0) for i in range(len(phrases))], out.answers["known"].noul


_NEEDS = """List 24 short things an older person at home may say to their family about: {topic}.

Each one is about a different need, object or feeling, so together they cover as much as possible. Everyday spoken {language}, in its own script, the way a grandparent talks. In the first person, or asking family for something. 2 to 4 words each.
Answer with only a JSON array of 24 strings."""


async def needs(topic: str, lang: str) -> list[str]:
    """Sarvam 105B: what people usually want to say about a topic. This version of it answers quickly."""
    out = await _client().chat.completions_v2(
        model="sarvam-105b-conversations", temperature=0.5, max_tokens=900,
        messages=[{"role": "user", "content": _NEEDS.format(topic=topic, language=LANGUAGES[lang])}],
    )  # it never sees what speech recognition wrote, because it copied the wrong words into its answers
    phrases = [p.strip(" .।") for p in re.findall(r'"([^"\n]+)"', out.choices[0].message.content or "")]
    return [p for p in dict.fromkeys(phrases) if " " in p and len(p) <= 40 and (lang == "en-IN" or not p.isascii())]


async def closest(heard: str, phrases: list[str]) -> list[str]:
    """Prism: the same phrases, the ones that sound most like what was heard first."""
    chances, _ = await guess(heard, [(p, []) for p in phrases])
    return [p for _, p in sorted(zip(chances, phrases), key=lambda x: -x[0])]


async def translate(text: str, lang: str, to: str) -> str:
    """Write it in another Indian language, the way people talk. Fixes Hindi typed in English letters too."""
    client = _client()
    if lang != "en-IN" and text.isascii():  # "chai chahiye" -> "चाय चाहिए"
        typed = await client.text.transliterate(input=text, source_language_code="en-IN", target_language_code=lang)
        text = typed.transliterated_text
    if to != lang:
        out = await client.text.translate(
            input=text, source_language_code=lang, target_language_code=to, model="mayura:v1",
            mode="classic-colloquial", **({} if to == "en-IN" else {"output_script": "fully-native"}),
        )  # sarvam-translate:v1 turned "give water" into "two of water" here
        text = out.translated_text
    return text


async def say_as(text: str, lang: str, clip: bytes) -> str:
    """Voice cloning: say it like the person in the clip. The clip goes along each time, so no voice is saved."""
    out = await _client().voice_cloning.convert(
        ref_audio=("clip.wav", clip, "audio/wav"), text=text, language_code=lang, speech_sample_rate=24000
    )
    return out.audio_b64


async def say(text: str, lang: str, **options) -> str:
    """Bulbul: say it clearly. Returns base64 WAV."""
    out = await _client().text_to_speech.convert(
        text=text, language_code=lang, model="bulbul:v4-flash", speaker=VOICES[lang], speech_sample_rate=24000, **options
    )
    return out.audios[0]
