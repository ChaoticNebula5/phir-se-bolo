// Words on the speaker's screen and first phrases, per language.
// Only the Hindi and English were written by people who speak them. The rest are drafts that need a native speaker's check.
interface Language {
  name: string;
  hold: string; // Hold and speak
  ask: string; // Is this what you meant?
  none: string; // None of these
  starters: string[]; // in the order of STARTER_PICTURES
}
export const STARTER_PICTURES = ['come', 'tea', 'water', 'pain', 'medicine', 'love'];
export const LANGUAGES: Record<string, Language> = {
  'hi-IN': { name: 'हिन्दी', hold: 'दबाकर बोलिए', ask: 'क्या यह कहना था?', none: 'इनमें से कोई नहीं',
    starters: ['रवि, कब आओगे?', 'चाय चाहिए', 'पानी दे दो', 'पैर में दर्द है', 'दवाई दे दो', 'तुम्हारी याद आती है'] },
  'en-IN': { name: 'English', hold: 'Hold and speak', ask: 'Did you mean this?', none: 'None of these',
    starters: ['Ravi, when are you coming?', 'I want tea', 'Give me water', 'My leg hurts', 'Give me my medicine', 'I miss you'] },
  'bn-IN': { name: 'বাংলা', hold: 'চেপে ধরে বলুন', ask: 'এটা বলতে চেয়েছিলেন?', none: 'এগুলোর কোনোটাই নয়',
    starters: ['রবি, কবে আসবে?', 'চা খাব', 'জল দাও', 'পায়ে ব্যথা করছে', 'ওষুধ দাও', 'তোমার কথা মনে পড়ে'] },
  'gu-IN': { name: 'ગુજરાતી', hold: 'દબાવીને બોલો', ask: 'આ કહેવું હતું?', none: 'આમાંથી કોઈ નહીં',
    starters: ['રવિ, ક્યારે આવીશ?', 'ચા જોઈએ છે', 'પાણી આપો', 'પગમાં દુખે છે', 'દવા આપો', 'તારી યાદ આવે છે'] },
  'kn-IN': { name: 'ಕನ್ನಡ', hold: 'ಒತ್ತಿ ಹಿಡಿದು ಮಾತನಾಡಿ', ask: 'ಇದನ್ನು ಹೇಳಬೇಕಿತ್ತಾ?', none: 'ಇವುಗಳಲ್ಲಿ ಯಾವುದೂ ಅಲ್ಲ',
    starters: ['ರವಿ, ಯಾವಾಗ ಬರ್ತೀಯಾ?', 'ಟೀ ಬೇಕು', 'ನೀರು ಕೊಡು', 'ಕಾಲು ನೋಯ್ತಿದೆ', 'ಔಷಧಿ ಕೊಡು', 'ನಿನ್ನ ನೆನಪಾಗ್ತಿದೆ'] },
  'ml-IN': { name: 'മലയാളം', hold: 'അമർത്തിപ്പിടിച്ച് പറയൂ', ask: 'ഇതാണോ പറഞ്ഞത്?', none: 'ഇതൊന്നുമല്ല',
    starters: ['രവി, എപ്പോഴാ വരുന്നത്?', 'ചായ വേണം', 'വെള്ളം തരൂ', 'കാല് വേദനിക്കുന്നു', 'മരുന്ന് തരൂ', 'നിന്നെ ഓർമ്മ വരുന്നു'] },
  'mr-IN': { name: 'मराठी', hold: 'दाबून धरा आणि बोला', ask: 'हे म्हणायचं होतं का?', none: 'यापैकी काहीच नाही',
    starters: ['रवी, कधी येणार?', 'चहा हवा आहे', 'पाणी दे', 'पाय दुखतोय', 'औषध दे', 'तुझी आठवण येते'] },
  'od-IN': { name: 'ଓଡ଼ିଆ', hold: 'ଦବାଇ ଧରି କୁହନ୍ତୁ', ask: 'ଏହା କହିବାକୁ ଚାହୁଁଥିଲେ କି?', none: 'ଏଥିରୁ କୌଣସିଟି ନୁହେଁ',
    starters: ['ରବି, କେବେ ଆସିବ?', 'ଚା ଦରକାର', 'ପାଣି ଦିଅ', 'ଗୋଡ଼ ବିନ୍ଧୁଛି', 'ଔଷଧ ଦିଅ', 'ତୁମ କଥା ମନେ ପଡୁଛି'] },
  'pa-IN': { name: 'ਪੰਜਾਬੀ', hold: 'ਦਬਾ ਕੇ ਬੋਲੋ', ask: 'ਕੀ ਇਹ ਕਹਿਣਾ ਸੀ?', none: 'ਇਹਨਾਂ ਵਿੱਚੋਂ ਕੋਈ ਨਹੀਂ',
    starters: ['ਰਵੀ, ਕਦੋਂ ਆਵੇਂਗਾ?', 'ਚਾਹ ਚਾਹੀਦੀ ਹੈ', 'ਪਾਣੀ ਦੇ ਦਿਓ', 'ਲੱਤ ਦੁਖਦੀ ਹੈ', 'ਦਵਾਈ ਦੇ ਦਿਓ', 'ਤੇਰੀ ਯਾਦ ਆਉਂਦੀ ਹੈ'] },
  'ta-IN': { name: 'தமிழ்', hold: 'அழுத்திப் பிடித்து பேசுங்க', ask: 'இதைத்தான் சொன்னீங்களா?', none: 'இதுல எதுவும் இல்ல',
    starters: ['ரவி, எப்போ வருவ?', 'டீ வேணும்', 'தண்ணி குடு', 'கால் வலிக்குது', 'மருந்து குடு', 'உன் ஞாபகமா இருக்கு'] },
  'te-IN': { name: 'తెలుగు', hold: 'నొక్కి పట్టుకుని మాట్లాడండి', ask: 'ఇదేనా చెప్పాలనుకున్నది?', none: 'వీటిలో ఏదీ కాదు',
    starters: ['రవి, ఎప్పుడు వస్తావు?', 'టీ కావాలి', 'నీళ్ళు ఇవ్వు', 'కాలు నొప్పిగా ఉంది', 'మందు ఇవ్వు', 'నువ్వు గుర్తొస్తున్నావు'] },
};
