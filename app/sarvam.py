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


async def say(text: str, lang: str, **options) -> str:
    """Bulbul: say it clearly. Returns base64 WAV."""
    out = await _client().text_to_speech.convert(
        text=text, language_code=lang, model="bulbul:v4-flash", speaker=VOICES[lang], speech_sample_rate=24000, **options
    )
    return out.audios[0]
