// Drawings for the phrase cards, made for this app. Plain shapes and a few flat colours, 96 x 96.
const INK = '#1a1710', RED = '#d42a1c', STEEL = '#c3ced6', SHINE = '#eef3f6', BLUE = '#2672b9', GREEN = '#0c7c43', YELLOW = '#ffc619', TEA = '#b8652a', WOOD = '#8a4b22', SKIN = '#a4643c';
const line = (d: string, width = 4, colour = INK) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d: string, colour: string) => `<path d="${d}" fill="${colour}"/>`;
const dot = (x: number, y: number, r: number, colour: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`;

export const PICTURES: Record<string, { name: string; art: string }> = {
  tea: { name: 'Tea', art: // a cutting-chai glass
    line('M40 8c-5 5 5 8 0 13M54 8c-5 5 5 8 0 13') + fill('M24 28h48l-7 60H31z', SHINE) + fill('M26 40h44l-5.200 45H31.200z', TEA) + fill('M26 40h44l-.8 7H26.800z', '#e0a368') +
    line('M37 52l3 30M48 52v30M59 52l-3 30', 3, '#8f4a1b') + line('M24 28h48l-7 60H31z') },
  water: { name: 'Water', art: // a steel tumbler
    fill('M22 26h52l-6 62H28z', STEEL) + fill('M30 34h9l4 46h-8z', SHINE) + `<ellipse cx="48" cy="26" rx="26" ry="8" fill="${BLUE}"/>` + line('M22 26l6 62h40l6-62') +
    `<ellipse cx="48" cy="26" rx="26" ry="8" fill="none" stroke="${INK}" stroke-width="4"/>` + line('M27 76h42', 3) },
  food: { name: 'Food', art: // a thali
    dot(48, 48, 40, STEEL) + dot(48, 48, 33, SHINE) + dot(36, 56, 17, '#dba561') + dot(31, 51, 2.5, WOOD) + dot(41, 60, 2.5, WOOD) + dot(34, 64, 2, WOOD) + dot(62, 34, 10, INK) + dot(62, 34, 7.5, YELLOW) +
    dot(38, 30, 9, INK) + dot(38, 30, 6.500, GREEN) + dot(65, 60, 9, INK) + dot(65, 60, 6.500, RED) + `<circle cx="48" cy="48" r="40" fill="none" stroke="${INK}" stroke-width="4"/>` },
  medicine: { name: 'Medicine', art: // a strip of tablets
    `<g transform="rotate(-14 48 48)"><rect x="22" y="8" width="52" height="80" rx="5" fill="${STEEL}" stroke="${INK}" stroke-width="4"/>` +
    [22, 40, 58, 75].map((y, i) => [36, 60].map((x) => dot(x, y, 7.5, i === 3 && x === 60 ? INK : RED)).join('')).join('') + '</g>' },
  pain: { name: 'Pain', art: // a sore knee
    line('M8 34L52 34L46 74L62 78', 21, INK) + line('M8 34L52 34L46 74L62 78', 14, SKIN) + fill('M4 20h22v28H4z', BLUE) + line('M26 20v28') + line('M66 12l-5 9M80 24l-10 5M82 42l-11-2', 5, RED) },
  come: { name: 'Come home', art: // an auto-rickshaw at the door
    fill('M14 46h66l8 18v12H10V56z', GREEN) + fill('M20 18h42c8 0 12 6 15 28H14V26c0-5 2-8 6-8z', YELLOW) + fill('M26 28h16v18H26zM50 28h13c4 4 6 10 7 18H50z', SHINE) +
    line('M14 46V26c0-5 2-8 6-8h42c8 0 12 6 15 28M10 46h70l8 18v12H10zM46 20v56') + dot(26, 76, 11, INK) + dot(26, 76, 4, STEEL) + dot(74, 76, 11, INK) + dot(74, 76, 4, STEEL) + dot(83, 60, 3.5, YELLOW) },
  love: { name: 'Miss you', art: // a framed photo with a heart
    line('M48 6L30 22M48 6l18 16', 3) + dot(48, 6, 3.5, INK) + `<rect x="12" y="22" width="72" height="66" rx="3" fill="${WOOD}" stroke="${INK}" stroke-width="4"/><rect x="22" y="32" width="52" height="46" fill="#fff"/>` +
    fill('M48 72C34 62 30 56 30 49c0-10 13-13 18-4 5-9 18-6 18 4 0 7-4 13-18 23z', RED) },
  fan: { name: 'Fan', art:
    line('M48 4v26', 5) + [0, 120, 240].map((a) => `<g transform="translate(48 50) scale(1 .62) rotate(${a + 90})"><path d="M8-7L46-11c5 3 5 19 0 22L8 7z" fill="${WOOD}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></g>`).join('') +
    `<ellipse cx="48" cy="48" rx="13" ry="10" fill="${STEEL}" stroke="${INK}" stroke-width="4"/>` },
  tv: { name: 'TV', art:
    line('M34 8l14 14L62 8') + `<rect x="8" y="22" width="80" height="58" rx="7" fill="${RED}" stroke="${INK}" stroke-width="4"/><rect x="16" y="30" width="50" height="42" rx="5" fill="${SHINE}" stroke="${INK}" stroke-width="3"/>` +
    fill('M35 41l16 10-16 10z', INK) + dot(77, 38, 4.500, YELLOW) + dot(77, 52, 4.500, YELLOW) + line('M24 80v8M72 80v8', 5) },
  light: { name: 'Light', art:
    fill('M48 8c17 0 29 12 29 28 0 12-7 18-11 27H30c-4-9-11-15-11-27C19 20 31 8 48 8z', YELLOW) + line('M39 62l-5-22 9 6 5-6 5 6 9-6-5 22', 3) + line('M48 8c17 0 29 12 29 28 0 12-7 18-11 27H30c-4-9-11-15-11-27C19 20 31 8 48 8z') +
    `<rect x="33" y="64" width="30" height="16" rx="3" fill="${STEEL}" stroke="${INK}" stroke-width="4"/>` + line('M33 72h30', 3) + line('M42 86h12', 6) },
  glasses: { name: 'Glasses', art:
    line('M8 36L20 20M88 36L76 20', 5) + `<rect x="6" y="36" width="36" height="32" rx="12" fill="${SHINE}" stroke="${INK}" stroke-width="6"/><rect x="54" y="36" width="36" height="32" rx="12" fill="${SHINE}" stroke="${INK}" stroke-width="6"/>` +
    line('M42 47c3-5 9-5 12 0', 5) + line('M16 54l8-9M64 54l8-9', 4, BLUE) },
  bath: { name: 'Bathroom', art: // a bucket and mug
    line('M20 38C22 4 74 4 76 38', 4) + fill('M16 38h64l-8 50H24z', BLUE) + fill('M16 38h64l-1.500 9h-61z', '#1b5890') + line('M16 38h64l-8 50H24z') + fill('M52 28h26v24H56z', RED) + line('M52 28h26v24H56zM78 33h9v11h-9') },
  bed: { name: 'Sleep', art: // a charpai
    fill('M12 44h72v14H12z', '#e9c98f') + line('M24 44l12 14M36 44l12 14M48 44l12 14M60 44l12 14M36 44L24 58M48 44L36 58M60 44L48 58M72 44L60 58', 2.5, WOOD) + `<rect x="14" y="30" width="24" height="13" rx="6" fill="${RED}" stroke="${INK}" stroke-width="4"/>` +
    line('M12 44h72v14H12z') + line('M12 26v56M84 34v48', 7, INK) + line('M12 27v54M84 35v46', 2, WOOD) },
  phone: { name: 'Phone', art:
    `<rect x="27" y="6" width="42" height="84" rx="8" fill="${INK}"/><rect x="32" y="16" width="32" height="60" fill="${GREEN}"/>` + dot(48, 83, 3, STEEL) +
    `<path transform="translate(35 33) scale(1.100)" d="M5.500 1.500l4 5-2.500 3c1.500 3.500 4 6 7.500 7.500l3-2.500 5 4c0 3-2 5-5 5C9 23.500.5 15 .5 6.500c0-3 2-5 5-5z" fill="#fff"/>` },
  diya: { name: 'Prayer', art:
    fill('M48 8c12 16 13 22 13 28 0 8-6 13-13 13s-13-5-13-13c0-6 1-12 13-28z', YELLOW) + fill('M48 24c6 8 6 11 6 14 0 4-2 7-6 7s-6-3-6-7c0-3 0-6 6-14z', RED) + fill('M8 50h80c-3 20-16 32-28 34H36C24 82 11 70 8 50z', '#b5532b') +
    line('M8 50h80c-3 20-16 32-28 34H36C24 82 11 70 8 50z') + line('M22 64c17 7 35 7 52 0', 3, YELLOW) },
  help: { name: 'Help', art: // a raised hand
    fill('M32 74h34v18H32z', BLUE) + line('M32 74h34v18H32z') + line('M34 52L31 28M45 48L44 16M56 48L58 18M66 54L71 32M36 66L18 50', 17) + fill('M26 46h48l-4 26c-2 5-6 8-12 8H42c-6 0-9-3-11-7z', INK) +
    fill('M31 48h38l-3 22c-1 4-4 6-8 6H43c-4 0-6-2-8-5z', SKIN) + line('M34 52L31 28M45 48L44 16M56 48L58 18M66 54L71 32M36 66L18 50', 10, SKIN) + line('M8 30l8 5M22 10l5 8M79 10l-5 7M90 26l-7 5', 5, RED) },
  say: { name: 'Something else', art:
    fill('M14 12h68v52H48L30 82V64H14z', '#fff') + line('M14 12h68v52H48L30 82V64H14z') + line('M28 30h40M28 45h26', 6, RED) },
};
export const draw = (id: string) => `<svg viewBox="0 0 96 96" aria-hidden="true">${(PICTURES[id] ?? PICTURES.say).art}</svg>`;

// A first guess from the words, so a new phrase rarely starts without a picture. They can always change it.
const WORDS: [string, RegExp][] = [
  ['tea', /चाय|चहा|\btea\b/i], ['water', /पानी|पाणी|\bwater\b/i], ['medicine', /दवा|गोली|औषध|medicine|tablet/i], ['pain', /दर्द|दुख|बुखार|fever|\bhurts?\b|\bpain\b/i],
  ['food', /खाना|रोटी|दाल|फल|भूख|जेवण|\bfood\b|roti|\brice\b|fruit|hungry|\beat\b/i], ['fan', /पंखा|\bfan\b/i], ['tv', /टीवी|\btv\b/i], ['light', /लाइट|बत्ती|\blight\b/i], ['glasses', /चश्मा|चश्मे|glasses/i],
  ['bath', /बाथरूम|नहा|टॉयलेट|साबुन|तौलिया|soap|towel|bath|toilet/i], ['bed', /नींद|सोना|सोने|तकिया|pillow|\bsleep/i], ['phone', /फ़ोन|फोन|\bphone\b/i], ['diya', /पूजा|मंदिर|pray|temple/i], ['love', /याद|प्यार|\bmiss\b|\blove\b/i], ['come', /आओ|आना|\bcom(e|ing)\b/i],
];
export const guessPicture = (text: string) => WORDS.find(([, words]) => words.test(text))?.[0] ?? 'say';
