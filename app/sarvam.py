"""Every call to Sarvam. The API key never leaves the server."""

import os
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


@cache
def _client() -> AsyncSarvamAI:
    return AsyncSarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], timeout=20)


async def hear(wav: bytes, lang: str) -> str:
    """Saaras: what does this sound like? Verbatim, so odd sounds are kept."""
    out = await _client().speech_to_text.transcribe(
        file=("speech.wav", wav, "audio/wav"), model="saaras:v4", mode="verbatim", language_code=lang
    )
    return out.transcript or ""


async def guess(heard: str, phrases: list[tuple[str, list[str]]]) -> list[float]:
    """Prism: which (phrase, earlier transcripts) did they most likely mean?"""
    criteria = {}
    for i, (text, earlier) in enumerate(phrases):
        criteria[f"p{i}"] = f'They meant "{text}".'
        if seen := ", ".join(f'"{h}"' for h in [h for h in earlier if h][-4:]):
            criteria[f"p{i}"] += f" Earlier, speech recognition wrote this phrase as: {seen}"
    out = await _client().decisions.create(
        model="sarvam-prism",
        state={"speech_recognition_wrote": heard},
        questions={
            "phrase": {
                "type": "choice",
                "instructions": (
                    "The speaker has unclear speech, so speech recognition often writes the wrong words. "
                    "Compare by sound with how each phrase was written before. Which phrase did they mean?"
                ),
                "criteria": criteria,
            }
        },
    )
    probabilities = out.answers["phrase"].probabilities
    return [probabilities.get(f"p{i}", 0.0) for i in range(len(phrases))]


async def say(text: str, lang: str, **options) -> str:
    """Bulbul: say it clearly. Returns base64 WAV."""
    out = await _client().text_to_speech.convert(
        text=text, language_code=lang, model="bulbul:v4-flash", speaker=VOICES[lang], speech_sample_rate=24000, **options
    )
    return out.audios[0]
