"""Every call to Sarvam. The API key never leaves the server."""

import asyncio
import base64
import json
import os
import re
from functools import cache

from sarvamai import AsyncSarvamAI

from app import own_voice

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
    "hi-IN": "Hindi", "bn-IN": "Bengali", "en-IN": "English", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam",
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


# Which model thinks of phrases, for how many seconds, and how. Together they must fit in the 5 s the browser waits.
IDEA_MODELS = {
    "sarvam-105b-conversations": (2.4, {"max_tokens": 900}),  # this version of 105B answers quickly
    # The backup, an open model on Token Factory. Cut short to be in time: one screen shows only 6 phrases.
    "deepseekv4.1-flash-1017-interactive": (2.1, {"max_tokens": 150, "reasoning_effort": "none"}),
}


def _in_script(text: str, lang: str) -> bool:
    """Models sometimes answer in English letters, or answer English in Hindi letters."""
    return not re.search("[\u0900-\u0dff]", text) if lang == "en-IN" else not text.isascii()


async def needs(topic: str, lang: str, model: str) -> list[str]:
    """What people usually want to say about a topic."""
    out = await _client().chat.completions_v2(
        model=model, temperature=0.5, **IDEA_MODELS[model][1], request_options={"max_retries": 0},
        messages=[{"role": "user", "content": _NEEDS.format(topic=topic, language=LANGUAGES[lang])}],
    )  # it never sees what speech recognition wrote, because it copied the wrong words into its answers
    phrases = [p.strip(" .।") for p in re.findall(r'"([^"\n]+)"', out.choices[0].message.content or "")]
    return [p for p in dict.fromkeys(phrases) if " " in p and len(p) <= 40 and _in_script(p, lang)]


_LIST = """A family member lists what an older relative says often. Return only a JSON array of strings, one for each thing they list, each short and exactly as that relative would say it aloud, in first person. Turn descriptions into the words themselves: "she asks for water" becomes "give me water" and "she complains of the heat" becomes "I feel hot". Write every string in {language}, in {language} script. If they list nothing, return []."""


async def listed(wav: bytes, lang: str) -> list[str]:
    """Dictate: a family member tells us what someone says often. Returns it as phrases, or nothing if there were none."""
    out = await _client().dictate.transcribe(
        file=("speech.wav", wav, "audio/wav"), language_code="or-IN" if lang == "od-IN" else lang,
        output_rules=_LIST.format(language=LANGUAGES[lang]),
    )
    try:
        found = json.loads((out.output and out.output.text) or "[]")
    except ValueError:
        return []
    phrases = [p.strip(" .।\n") for p in found if isinstance(p, str)] if isinstance(found, list) else []
    phrases = [p[0].upper() + p[1:] for p in phrases if p and len(p) <= 200 and _in_script(p, lang)]
    return list(dict.fromkeys(phrases))[:12]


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


async def say_as(text: str, lang: str, clip: bytes) -> str | None:
    """Voice cloning: say it like the person in the clip. The clip goes along each time, so no voice is saved."""
    clip = own_voice.shorten(clip)
    twice = len(text) <= own_voice.TWICE  # see own_voice.py
    if twice:
        once = text if text[-1] in ".?!।" else text + "."
        text = f"{once} {once}"
    for _ in range(2):
        out = await _client().voice_cloning.convert(
            ref_audio=("clip.wav", clip, "audio/wav"), text=text, language_code=lang, speech_sample_rate=24000
        )
        if not twice:
            return out.audio_b64
        if sound := await asyncio.to_thread(own_voice.first_of_two, base64.b64decode(out.audio_b64)):
            return base64.b64encode(sound).decode()
    return None


async def say(text: str, lang: str, **options) -> str:
    """Bulbul: say it clearly. Returns base64 WAV."""
    out = await _client().text_to_speech.convert(
        text=text, language_code=lang, model="bulbul:v4-flash", speaker=VOICES[lang], speech_sample_rate=24000, **options
    )
    return out.audios[0]
