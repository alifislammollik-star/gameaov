// Zero-server global client-side content moderation engine.
// Covers languages and regional transliterations worldwide (excluding North Korea):
// English, Bengali/Banglish, Hindi/Hinglish, Urdu, Arabic/Arabizi, Persian/Finglish,
// Pashto, Kurdish, Tamil, Telugu, Malayalam, Kannada, Marathi, Gujarati, Punjabi,
// Odia, Assamese, Nepali, Sinhala, Indonesian/Malay/Javanese/Sundanese, Filipino/
// Tagalog/Cebuano, Vietnamese, Thai, Lao, Khmer, Burmese, Chinese (Mandarin/Cantonese/
// Hokkien), Japanese, South Korean, Turkish, Azerbaijani, Kazakh, Uzbek, Kyrgyz,
// Tajik, Georgian, Armenian, Spanish, Portuguese, French, German, Italian, Dutch,
// Afrikaans, Russian, Ukrainian, Belarusian, Polish, Czech, Slovak, Hungarian,
// Romanian, Bulgarian, Serbian/Croatian/Bosnian/Slovenian/Macedonian, Albanian,
// Greek, Hebrew, Swedish, Norwegian, Danish, Finnish, Icelandic, Estonian, Latvian,
// Lithuanian, Swahili, Hausa, Yoruba, Igbo, Amharic, Somali, Zulu, Xhosa, Shona,
// Twi, Wolof, Oromo, Malagasy — plus severe slurs, threats, homoglyphs, leetspeak,
// Kaomoji/ASCII art, vulgar Unicode hieroglyphs, and obscene emojis & combos.
// All non-Latin scripts and emojis use Unicode escapes to keep source 100% ASCII-clean.

export interface ProfanityCheckResult {
  blocked: boolean;
  reason?: string;
}

export interface SanitizeResult {
  text: string;
  removedCount: number;
  removedWords: string[];
  removedEmoji?: boolean;
  removedProfanity?: boolean;
}

const MSG_PROFANITY =
  'Your message contains restricted or abusive language and cannot be posted.';
const MSG_EMOJI =
  'Obscene, offensive, or inappropriate emojis and symbols are not allowed.';

// --- 1. Obscene / Vulgar / Offensive Emojis, Hieroglyphs & Symbols ---

// Single emojis blocked across all skin-tone and variation-selector variants
const BLOCKED_EMOJIS: string[] = [
  '\u{1F595}', // middle finger
  '\u{1F346}', // eggplant
  '\u{1F351}', // peach
  '\u{1F4A6}', // sweat droplets
  '\u{1F445}', // tongue
  '\u{1FAE6}', // biting lip
  '\u{1F444}', // mouth (vulgar spam)
  '\u{1F48B}', // kiss mark
  '\u{1F51E}', // no one under 18 / NSFW
  '\u{1F92C}', // face with symbols on mouth (swearing)
  '\u{1F4A9}', // pile of poo
  '\u{1F92E}', // vomiting face
  '\u{1F922}', // nauseated face
  '\u{1F90F}', // pinching hand (insulting gesture)
  '\u{1F459}', // bikini
  '\u{1FA72}', // briefs / underwear
  '\u{1FA71}', // one-piece swimsuit
  '\u{1F34C}', // banana (sexual slang spam)
  '\u{1F352}', // cherries (suggestive slang)
  '\u{1F952}', // cucumber (suggestive slang)
  '\u{1F348}', // melon (suggestive slang)
  '\u{1F975}', // hot face
  '\u{1F924}', // drooling face
  '\u{1F921}', // clown face (harassment/insult)
  '\u{1F5A4}', // skip? filtered below
  // Explicit / phallic Egyptian hieroglyphs used to bypass filters
  '\u{130B8}',
  '\u{130B9}',
  '\u{130BA}',
].filter((e) => e !== '\u{1F5A4}');

const BLOCKED_EMOJI_SET = new Set<string>(BLOCKED_EMOJIS);

// Offensive / sexual emoji combos (blocked even with spaces or punctuation between them)
const BLOCKED_EMOJI_COMBOS: [string, string][] = [
  ['\u{1F449}', '\u{1F44C}'], // pointing + ok hand
  ['\u{1F44C}', '\u{1F448}'], // ok hand + pointing left
  ['\u{270A}', '\u{1F4A6}'],  // fist + sweat
  ['\u{1F44A}', '\u{1F4A6}'], // punch + sweat
  ['\u{1F44B}', '\u{1F4A6}'], // wave + sweat
  ['\u{1F590}', '\u{1F4A6}'], // raised hand + sweat
  ['\u{1F44C}', '\u{1F4A6}'], // ok + sweat
  ['\u{1F449}', '\u{1F351}'], // pointing + peach
  ['\u{1F449}', '\u{1F573}'], // pointing + hole
  ['\u{1F449}', '\u{1F369}'], // pointing + donut
  ['\u{1F449}', '\u{1F32E}'], // pointing + taco
  ['\u{1F449}', '\u{1F4A6}'], // pointing + sweat
  ['\u{1F449}', '\u{1F91C}'], // pointing + fist
  ['\u{1F445}', '\u{1F4A7}'], // tongue + droplet
  ['\u{1F445}', '\u{1F4A6}'], // tongue + sweat
  ['\u{1F445}', '\u{1F431}'], // tongue + cat face
  ['\u{1F431}', '\u{1F445}'], // cat face + tongue
  ['\u{1F445}', '\u{1F525}'], // tongue + fire
  ['\u{1F445}', '\u{1F351}'], // tongue + peach
  ['\u{1F445}', '\u{1F346}'], // tongue + eggplant
  ['\u{1F445}', '\u{1F34C}'], // tongue + banana
  ['\u{1F445}', '\u{1F352}'], // tongue + cherries
  ['\u{1F445}', '\u{1F952}'], // tongue + cucumber
  ['\u{1F32D}', '\u{1F369}'], // hotdog + donut
  ['\u{1F956}', '\u{1F369}'], // baguette + donut
  ['\u{1F955}', '\u{1F369}'], // carrot + donut
  ['\u{1F33D}', '\u{1F573}'], // corn + hole
  ['\u{1F32D}', '\u{1F4A6}'], // hotdog + sweat
  ['\u{1F956}', '\u{1F4A6}'], // baguette + sweat
  ['\u{1F955}', '\u{1F4A6}'], // carrot + sweat
  ['\u{1F33D}', '\u{1F4A6}'], // corn + sweat
  ['\u{1F34C}', '\u{1F4A6}'], // banana + sweat
  ['\u{1F34C}', '\u{1F351}'], // banana + peach
  ['\u{1F34C}', '\u{1F44C}'], // banana + ok hand
  ['\u{1F352}', '\u{1F4A6}'], // cherries + sweat
  ['\u{1F952}', '\u{1F4A6}'], // cucumber + sweat
  ['\u{1F952}', '\u{1F44C}'], // cucumber + ok hand
  ['\u{1F95B}', '\u{1F346}'], // milk + eggplant
  ['\u{1F95B}', '\u{1F351}'], // milk + peach
  ['\u{1F4A7}', '\u{1F351}'], // droplet + peach
  ['\u{1F4A7}', '\u{1F346}'], // droplet + eggplant
  ['\u{1F4A7}', '\u{1F34C}'], // droplet + banana
  ['\u{1F44B}', '\u{1F351}'], // slap + peach
  ['\u{1F44F}', '\u{1F351}'], // clap + peach
  ['\u{1F44A}', '\u{1F351}'], // punch + peach
  ['\u{1F44C}', '\u{1F346}'], // ok + eggplant
  ['\u{270A}', '\u{1F346}'],  // fist + eggplant
  ['\u{1F91D}', '\u{1F4A6}'], // hands + sweat
  ['\u{1F62B}', '\u{1F4A6}'], // tired + sweat
  ['\u{1F629}', '\u{1F4A6}'], // weary + sweat
  ['\u{1F95C}', '\u{1F4A6}'], // peanuts + sweat
  ['\u{1F444}', '\u{1F346}'], // mouth + eggplant
  ['\u{1F444}', '\u{1F4A6}'], // mouth + sweat
  ['\u{1F444}', '\u{1F351}'], // mouth + peach
  ['\u{1F444}', '\u{1F4A7}'], // mouth + droplet
  ['\u{1F444}', '\u{1F34C}'], // mouth + banana
  ['\u{1F351}', '\u{1F525}'], // peach + fire
  ['\u{1F346}', '\u{1F525}'], // eggplant + fire
  ['\u{1F346}', '\u{1F351}'], // eggplant + peach
  ['\u{1F924}', '\u{1F351}'], // drooling + peach
  ['\u{1F924}', '\u{1F346}'], // drooling + eggplant
  ['\u{1F975}', '\u{1F351}'], // hot + peach
  ['\u{1F975}', '\u{1F346}'], // hot + eggplant
  ['\u{1F32D}', '\u{1F32E}'], // hotdog + taco
];

// Obscene ASCII art / Kaomoji middle-finger / anatomical symbols
const OBSCENE_ART_PATTERNS: RegExp[] = [
  /\u51F8/,                             // CJK middle finger glyph
  /\u256D\u2229\u256E/,                 // curved kaomoji middle finger
  /\u250C\u2229\u2510/,                 // boxed kaomoji middle finger
  /\u2570\u2229\u256F/,
  /\u256E\u2229\u256D/,
  /\u250C\u041F\u2510/,                 // Cyrillic-styled middle finger kaomoji
  /\u256D\u041F\u256E/,
  /\u2514\u041F\u2518/,
  /\u2584\u2588\u2580\u2588\u25CF/,     // explicit bent-over ASCII art
  /_\u2502_/,                           // box-drawing middle finger
  /t\s*\(\s*-\s*_\s*-\s*t\s*\)/i,
  /t\s*\(\s*>\s*\.?\s*<\s*t\s*\)/i,
  /t\s*\(\s*o\s*_\s*o\s*t\s*\)/i,
  /t\s*\(\s*T\s*_\s*T\s*t\s*\)/i,
  /\(\s*\.\s*\)\s*\(\s*\.\s*\)/,
  /\(\s*\.?\s*y\s*\.?\s*\)/i,
  /\(\s*o\s*\)\s*\(\s*o\s*\)/i,
  /\(\s*_\s*[o*|]\s*_\s*\)/i,
  /(?:8|B|3)\s*={2,}\s*D/i,
  /(?:8|B)\s*-\s*-+\s*D/i,
  /c\s*={2,}\s*3/i,
  /(?:^|\s)_\|_(?:\s|$)/,
];

// --- 2. Homoglyph & Leetspeak Normalization ---

const HOMOGLYPH_MAP: Record<string, string> = {
  // Cyrillic lookalikes
  '\u0430': 'a', '\u0410': 'a',
  '\u0435': 'e', '\u0415': 'e',
  '\u043E': 'o', '\u041E': 'o',
  '\u0440': 'p', '\u0420': 'p',
  '\u0441': 'c', '\u0421': 'c',
  '\u0443': 'y', '\u0423': 'y',
  '\u0445': 'x', '\u0425': 'x',
  '\u0456': 'i', '\u0406': 'i',
  '\u0455': 's', '\u0405': 's',
  '\u043A': 'k', '\u041A': 'k',
  '\u043C': 'm', '\u041C': 'm',
  '\u043D': 'h', '\u041D': 'h',
  '\u0442': 't', '\u0422': 't',
  '\u0432': 'b', '\u0412': 'b',
  // Greek lookalikes
  '\u03B1': 'a', '\u0391': 'a',
  '\u03B5': 'e', '\u0395': 'e',
  '\u03BF': 'o', '\u039F': 'o',
  '\u03C1': 'p', '\u03A1': 'p',
  '\u03B9': 'i', '\u0399': 'i',
  '\u03BA': 'k', '\u039A': 'k',
  '\u03BD': 'v',
  '\u03C4': 't', '\u03A4': 't',
  '\u03C7': 'x', '\u03A7': 'x',
  // Turkish / Vietnamese / Nordic / Slavic / Baltic extended Latin letters
  '\u0131': 'i', '\u0130': 'i',
  '\u015F': 's', '\u015E': 's',
  '\u011F': 'g', '\u011E': 'g',
  '\u00E7': 'c', '\u00C7': 'c',
  '\u00F6': 'o', '\u00D6': 'o',
  '\u00FC': 'u', '\u00DC': 'u',
  '\u00E6': 'ae', '\u00C6': 'ae',
  '\u00F8': 'o', '\u00D8': 'o',
  '\u00E5': 'a', '\u00C5': 'a',
  '\u00DF': 'ss',
  '\u0111': 'd', '\u0110': 'd',
  '\u0142': 'l', '\u0141': 'l',
  '\u00F1': 'n', '\u00D1': 'n',
  '\u017C': 'z', '\u017A': 'z',
  '\u0107': 'c', '\u010D': 'c',
  '\u0161': 's', '\u017E': 'z',
  '\u0159': 'r', '\u0165': 't',
  '\u010F': 'd', '\u0148': 'n',
  '\u016F': 'u',
  '\u0259': 'e', '\u018F': 'e', // Azerbaijani schwa
  '\u0101': 'a', '\u0113': 'e', '\u012B': 'i', '\u014D': 'o', '\u016B': 'u',
  '\u0105': 'a', '\u0119': 'e', '\u012F': 'i', '\u0173': 'u',
  '\u0163': 't', '\u021B': 't', '\u0219': 's',
};

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '2': 'z',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '6': 'g',
  '7': 't',
  '+': 't',
  '8': 'b',
  '9': 'g',
  '*': '',
  '\u20AC': 'e',
  '\u00A3': 'l',
};

// --- 3. Comprehensive Worldwide Exact-Word Profanity & Slur Set ---
// Gaming-safe: common harmless 2-letter acronyms (mc, bc, dm, tg, oc, hs, vl, cl,
// mk, aq, sb, lj) are intentionally excluded so gamers aren't falsely flagged.
const BLOCKED_EXACT_WORDS = new Set<string>([
  // English (US / UK / AU / CA / IE / NZ / global)
  'fuck', 'fucker', 'fuckers', 'fucking', 'fuckin', 'fucked', 'fucks', 'fck', 'fckn', 'fuk', 'fukr',
  'fukin', 'fuking', 'fk', 'fking', 'fkn', 'mf', 'mfer', 'motherfucker', 'motherfucking', 'mofo',
  'mthrfckr', 'shit', 'shits', 'shitty', 'shitting', 'shited', 'bullshit', 'horseshit', 'dipshit',
  'shithead', 'shitface', 'shithole', 'bitch', 'bitches', 'bitching', 'bitchy', 'btch', 'biatch',
  'beyotch', 'asshole', 'arsehole', 'asswipe', 'asshat', 'assclown', 'dumbass', 'jackass', 'fatass',
  'badass', 'lardass', 'smartass', 'bastard', 'bastards', 'dick', 'dicks', 'dickhead', 'dickface',
  'dickweed', 'cock', 'cocks', 'cocksucker', 'cockhead', 'cunt', 'cunts', 'pussy', 'pussies', 'slut',
  'sluts', 'slutty', 'whore', 'whores', 'skank', 'skanky', 'hoebag', 'retard', 'retarded', 'retards',
  'nigger', 'niggers', 'nigga', 'niggas', 'niggaz', 'niglet', 'negro', 'faggot', 'faggots', 'fag',
  'fags', 'dyke', 'tranny', 'kike', 'spic', 'chink', 'gook', 'wetback', 'beaner', 'raghead',
  'towelhead', 'cameljockey', 'paki', 'jap', 'zipperhead', 'coon', 'jigaboo', 'sandnigger',
  'rapist', 'rape', 'raping', 'raped', 'molest', 'molester', 'pedo', 'pedophile', 'paedophile',
  'incest', 'boob', 'boobs', 'boobies', 'tits', 'titties', 'titty', 'blowjob', 'handjob', 'footjob',
  'rimjob', 'titjob', 'jerkoff', 'jackoff', 'wank', 'wanker', 'wanking', 'twat', 'prick', 'bellend',
  'knobhead', 'tosser', 'douche', 'douchebag', 'bollocks', 'bugger', 'crap', 'scumbag', 'scum',
  'pissoff', 'piss', 'pissing', 'pissed', 'goddamn', 'goddammit', 'damn', 'kys', 'stfu', 'gtfo',
  'thot', 'incel', 'cuck', 'cuckold', 'dildo', 'vibrator', 'buttplug', 'jizz', 'cum',
  'cumming', 'cumshot', 'semen', 'sperm', 'ejaculate', 'masturbate', 'masturbating', 'porno',
  'porn', 'pornography', 'hentai', 'bdsm', 'milf', 'nsfw', 'nude', 'nudes', 'naked', 'genital',
  'penis', 'vagina', 'clit', 'clitoris', 'scrotum', 'testicle', 'anus', 'rectum', 'anal', 'orgasm',
  'erection', 'boner', 'horny', 'hooker', 'prostitute', 'brothel', 'pimp', 'crackhead', 'methhead',
  'loser', 'idiot', 'moron', 'imbecile', 'bampot', 'numbnuts', 'minge', 'fanny', 'slag', 'tart',
  'nonce', 'bender', 'berk', 'pillock', 'plonker', 'spaz', 'mong', 'bint', 'munter', 'arse',
  'cumslut', 'asslicker', 'assmunch', 'buttface', 'butthead', 'dickwad', 'fuckface', 'fuckhead',
  'fucktard', 'fuckwit', 'shitbag', 'shitstain', 'slutbag', 'twatwaffle', 'wankstain',

  // Bengali (Banglish — Bangladesh & West Bengal)
  'magi', 'magir', 'magirbaccha', 'magirput', 'magichoda', 'khanki', 'khankir', 'khankirpola',
  'khankirbaccha', 'khengki', 'choda', 'chodi', 'chudi', 'chud', 'chod', 'chudbi', 'chudbo',
  'chuda', 'chudai', 'chudan', 'chodna', 'chudna', 'chudse', 'chudchi', 'chudchilo', 'chudirbhai',
  'chudirvai', 'chodachudi', 'chutmarani', 'madarchod', 'madarchot', 'maderchod', 'madar',
  'banchod', 'baanchod', 'bhenchod', 'bhanchod', 'behenchod', 'bonchod', 'bokachoda', 'bokachod',
  'bokacoda', 'bokachudi', 'harami', 'haramjada', 'haramzada', 'haramzadi', 'haramjadi',
  'haramkhor', 'haramipola', 'sala', 'sali', 'shalar', 'shalarput', 'shalarpo', 'kuttar', 'kutta',
  'kuttarbaccha', 'kutti', 'kuttir', 'shuor', 'suor', 'suorer', 'suorerbaccha', 'shuorer',
  'shuorerbaccha', 'bal', 'baal', 'balchal', 'baler', 'balfalao', 'gandu', 'gaandu', 'gandmara',
  'pod', 'podmara', 'poda', 'gud', 'gudh', 'gudmara', 'bara', 'barar', 'bichi', 'bichir', 'nengta',
  'noti', 'notir', 'notirpola', 'randi', 'randir', 'randirpola', 'rendi', 'besha', 'beshya',
  'bessha', 'besshar', 'vodai', 'bhodai', 'bhoda', 'voda', 'dudu', 'dhon', 'chata', 'leura',
  'laura', 'laoda', 'loda', 'hijra', 'hizra', 'chakka', 'kamine', 'kamina', 'jaroj', 'jarojbaccha',
  'shala', 'shali', 'mair', 'maagi', 'chudir', 'fukir', 'fokir', 'bostir', 'bosti', 'pagol',
  'chagol', 'gadha', 'kukurer', 'shoytan', 'chudoni', 'chodon', 'magirpola',

  // Hindi & Urdu (Hinglish & Roman Urdu)
  'bhosdike', 'bhosdi', 'bhosda', 'bhosad', 'bsdk', 'bkl', 'mkc', 'chutiya', 'chutia', 'chutiyapa',
  'chut', 'choot', 'chootiya', 'chuut', 'chutmar', 'lund', 'lauda', 'lawda', 'loda', 'lowda',
  'lode', 'lodu', 'laude', 'gaand', 'gand', 'gandu', 'gaandu', 'gandfat', 'gandmara', 'gandmasti',
  'kamina', 'kamine', 'kameena', 'kameeni', 'haramkhor', 'haramzade', 'haramzada', 'haramzadi',
  'harami', 'randi', 'randwa', 'randikhana', 'behenchod', 'bhenchod', 'behenke', 'bhenkelode',
  'maachod', 'machod', 'maaki', 'maakichut', 'maderchod', 'madarchod', 'madarjaat', 'jhaant',
  'jhant', 'jhantu', 'jhaat', 'tatti', 'tatte', 'suar', 'suwar', 'kutta', 'kutti', 'kutiya',
  'kaminey', 'bhadwa', 'bhadwe', 'bhadwi', 'dalla', 'dalal', 'raand', 'gashti', 'kanjri', 'kanjar',
  'beghairat', 'bayghairat', 'kameen', 'nalayak', 'ullu', 'chakka', 'hijda', 'hijra', 'muth',
  'muthal', 'muthmar', 'chodu', 'chod', 'chodna', 'chudai', 'chudwana', 'pelna', 'bakchod',
  'bakchodi', 'lulli', 'tatton', 'gote', 'bund', 'pudi', 'phuddi', 'fuddi', 'phudi', 'tharki',
  'hawasi', 'chinaal', 'chinal', 'saala', 'saali', 'gaddar', 'behaya', 'badtameez', 'neech',
  'badmash', 'lafanga', 'awara', 'tuchha', 'bhosadike', 'chudai', 'gandwe', 'lullu', 'bhadve',

  // South Asian Regional (Tamil, Telugu, Malayalam, Kannada, Marathi, Gujarati, Punjabi, Odia, Assamese, Nepali, Sinhala)
  'punda', 'pundai', 'otha', 'okka', 'thevidiya', 'thevdiya', 'sunni', 'soothu', 'oombu', 'koothi',
  'poolu', 'mayiru', 'mairu', 'lavada', 'lavda', 'lanja', 'pooku', 'modda', 'dengu', 'dengey',
  'erripuka', 'puka', 'bokka', 'myre', 'myru', 'thayoli', 'pooru', 'poori', 'kundi', 'andi',
  'kunna', 'oomb', 'nayinte', 'patti', 'shaave', 'shata', 'tunne', 'keya', 'soole', 'soolemaga',
  'bhadva', 'bhosadpappu', 'zavnya', 'zavadya', 'aaizhavadya', 'lavdya', 'randichya', 'chinalya',
  'fodrichya', 'gandichya', 'bhosdichya', 'bhosdiwala', 'ghelchodya', 'pela', 'lado', 'gaando',
  'pencho', 'paincho', 'phuddu', 'fuddu', 'gasti', 'muji', 'machikne', 'chakni', 'puti', 'bhalu',
  'khate', 'geda', 'jatha', 'jathi', 'huttige', 'huththa', 'hutta', 'pakaya', 'paka', 'wesi',
  'wesige', 'ponnaya', 'balla', 'pissu', 'kariya', 'hikanawa', 'hutthi', 'paiya', 'kimba',
  'ammatasiri', 'bhadwa', 'ghia', 'maghia', 'banda', 'bonda', 'boda', 'baanda', 'kelani',

  // Arabic (Arabizi / Franco-Arabic: MSA, Egypt, Levant, Gulf, Iraq, Maghreb, Yemen, Sudan)
  'sharmouta', 'sharmuta', 'shermouta', 'sharmoota', 'kuss', 'kos', 'kosomak', 'kossomak',
  'kosomk', 'ksmk', 'zebi', 'zibi', 'zbi', 'zob', 'zub', 'zobr', 'zobry', 'ayr', 'ayri', 'airi',
  'eyri', 'tiz', 'teez', 'tizak', 'tezak', 'khawal', '5awal', 'khawl', 'manyouk', 'manyok',
  'manyak', 'mnyok', 'mnik', 'mtnak', 'metnak', 'nayek', 'nik', 'niyek', 'nayak', 'aars', '3ars',
  'kahba', 'qahba', '9a7ba', 'ga7ba', 'gahba', 'ka7ba', 'ibnkelb', 'ibnelkalb', 'ibnsharmouta',
  'wladelkalb', 'kalb', '7mar', 'hmar', 'homar', 'bhim', 'baghl', 'jahsh', 'khanzir', '5anzir',
  'hayawan', '7ayawan', 'weskh', 'weskha', 'zibala', 'khoro', 'khara', '5ara', 'zift', 'yaalaan',
  'yil3an', 'yelan', 'kosk', 'kosokhtak', 'omak', 'abouk', 'shatafa', 'fashkh', 'fashkha', 'sorm',
  'bzaz', 'bzaaz', 'kharya', 'naak', 'teezak', 'mowanas', 'lowty', 'louti', 'mkhanath', 'm5anath',
  'ta7an', 'tahan', '3ahir', 'aahir', 'aahira', '3ahira', 'zamel', 'zaml', 'atay', '3atay', 'labwa',
  'qawad', 'gawad', '5anith', 'khaneeth', 'mnyak', 'sharmout', 'ibnalqahba', 'weldalqahba',

  // Persian / Farsi / Dari / Pashto / Kurdish (Romanized)
  'kose', 'koskesh', 'kosnane', 'kosmadar', 'kir', 'kiri', 'koon', 'koni', 'kooni', 'jende',
  'jendeh', 'madarjende', 'madarghahbe', 'ghahbe', 'ghahve', 'lashi', 'bisharaf', 'haroomzade',
  'haromzade', 'harumzade', 'khar', 'goh', 'gohnakhor', 'tokhm', 'tokhmi', 'obne', 'obnei',
  'kosekesh', 'jakesh', 'jakash', 'pedarsag', 'ashghal', 'kone', 'kosi', 'daus', 'dayoos',
  'dayus', 'ghombol', 'mame', 'mameh', 'binamoos', 'binamus', 'qun', 'qahba', 'ker', 'koseh',
  'qushkesh', 'spai', 'daoos', 'konkesh', 'qizok', 'benamus',

  // Turkish, Azerbaijani, Kazakh, Uzbek, Kyrgyz, Turkmen (Romanized)
  'amk', 'orospu', 'orospucocugu', 'siktir', 'sikim', 'sikeyim', 'sikerim', 'sikik', 'siktigim',
  'sik', 'sikis', 'yarrak', 'yarak', 'yarram', 'yarag', 'gotveren', 'got', 'gotu', 'gotlek', 'pic',
  'pezevenk', 'kahpe', 'ibne', 'ibnelik', 'kaltak', 'surtuk', 'amcik', 'amcigi', 'tasak', 'tassak',
  'dalyarak', 'pust', 'serefsiz', 'namussuz', 'kahpecocugu', 'gavat', 'yavsak', 'bok', 'sictim',
  'sicmak', 'salak', 'aptal', 'gerizekali', 'angut', 'lavuk', 'kevas', 'sikdir', 'sikimdirik',
  'qehbe', 'petux', 'ogras', 'gotosh', 'bicbala', 'sikil', 'sikm', 'qotaq', 'kotak', 'am',
  'amjyk', 'sigein', 'sigeyin', 'jalap', 'zhalap', 'amq', 'koteq', 'kotag', 'dalbayob', 'haromi',

  // Spanish (Spain + Mexico + Argentina + Colombia + Chile + Peru + Venezuela + Caribbean)
  'puta', 'puto', 'putita', 'putito', 'putazo', 'putamadre', 'pendejo', 'pendeja', 'pendejada',
  'cabron', 'cabrona', 'cabrones', 'mierda', 'mierdero', 'joder', 'jodete', 'jodido', 'cono',
  'conos', 'verga', 'vergazo', 'chinga', 'chingar', 'chingada', 'chingado', 'chingon',
  'chingatumadre', 'culero', 'culera', 'culiado', 'culiao', 'maricon', 'marica', 'maricona',
  'zorra', 'gilipollas', 'carajo', 'carajos', 'malparido', 'malparida', 'hijueputa', 'hijoputa',
  'hijodeputa', 'hdp', 'cojones', 'cojon', 'follar', 'follado', 'mamaguevo', 'mamahuevo', 'mamon',
  'mamona', 'pajero', 'pajera', 'paja', 'pelotudo', 'pelotuda', 'boludo', 'boluda', 'conchetumare',
  'conchatumadre', 'concha', 'ctm', 'huevon', 'weon', 'weona', 'perra', 'perro', 'pinche', 'forro',
  'ortiva', 'chupapija', 'chupame', 'chupala', 'pija', 'poronga', 'chota', 'cagar', 'cagada',
  'ojete', 'tarado', 'imbecil', 'estupido', 'capullo', 'hostia', 'soplapollas', 'polla', 'tetas',
  'chocho', 'zorron', 'maldito', 'gonorrea', 'pirobo', 'carechimba', 'chimba', 'joto', 'punetas',
  'pito', 'naco', 'baboso', 'babosa', 'sorete', 'garca', 'mierdoso', 'culiao', 'maraca',

  // Portuguese (Brazil + Portugal + Lusophone Africa)
  'porra', 'caralho', 'carai', 'krl', 'merda', 'foda', 'foder', 'fodase', 'fodido', 'fodida',
  'buceta', 'boceta', 'boquete', 'punheta', 'punheteiro', 'xoxota', 'xereca', 'chereca', 'viado',
  'veado', 'boiola', 'bicha', 'otario', 'otaria', 'corno', 'cornudo', 'arrombado', 'arrombada',
  'desgraca', 'desgracado', 'desgracada', 'piranha', 'vagabunda', 'vagabundo', 'fdp',
  'filhodaputa', 'cuzao', 'cuzinho', 'babaca', 'escroto', 'escrota', 'cacete', 'rola', 'pica',
  'piroca', 'putaria', 'rapariga', 'vadia', 'vtnc', 'vsf', 'tnc', 'pqp', 'tmnc', 'fudido',
  'fudida', 'chupa', 'bosta', 'cagao', 'bunda', 'pinto', 'gozar', 'siririca', 'paneleiro', 'cona',
  'cabrao', 'porras', 'fodasse', 'pirocao', 'putinha',

  // French (France + Belgium + Switzerland + Quebec + Francophone Africa)
  'putain', 'merde', 'salope', 'salop', 'salopard', 'connard', 'connasse', 'conne', 'encule',
  'enculer', 'enculee', 'batard', 'batarde', 'bordel', 'nique', 'niquer', 'ntm', 'foutre',
  'petasse', 'branleur', 'branleuse', 'branler', 'chier', 'emmerder', 'emmerdeur', 'pute', 'catin',
  'gouine', 'tapette', 'tafiolle', 'pede', 'salaud', 'enfoire', 'enfoiree', 'ftg', 'couille',
  'couilles', 'bite', 'bitte', 'chatte', 'nibard', 'nichon', 'cul', 'fion', 'trouduc', 'tabarnak',
  'tabarnac', 'calisse', 'calice', 'osti', 'ostie', 'crisse', 'marde', 'sacrament', 'ciboire',
  'viarge', 'baiser', 'baise', 'sucer', 'suceur', 'suceuse', 'gland', 'bouffon', 'abrutis',
  'abruti', 'debile', 'clochard', 'pouffiasse', 'grognasse', 'sousmerde', 'tocard', 'baltringue',
  'zeub', 'teub', 'nikoumouk', 'filsdepute', 'niquetamere',

  // German (Germany + Austria + Switzerland)
  'scheisse', 'scheiss', 'scheissegal', 'scheisskerl', 'arschloch', 'arsch', 'arschgeige', 'fotze',
  'hurensohn', 'huansohn', 'hure', 'hurentochter', 'wichser', 'wixer', 'wichsen', 'schlampe',
  'ficken', 'fick', 'ficker', 'gefickt', 'fickdich', 'missgeburt', 'spast', 'spasti', 'schwuchtel',
  'miststuck', 'drecksau', 'dreck', 'nutte', 'schwanz', 'schwanzlutscher', 'muschi', 'pimmel',
  'bumsen', 'verpiss', 'verpissen', 'depp', 'vollidiot', 'trottel', 'hdf', 'kacke', 'kack',
  'kacken', 'pisser', 'pisse', 'flittchen', 'tussi', 'penner', 'vollpfosten', 'blodmann', 'sauhund',
  'dreckschwein', 'votze', 'fotz', 'kanacke', 'kanake', 'neger', 'nazi', 'hitler', 'sieg', 'heil',

  // Italian
  'cazzo', 'cazzi', 'cazzata', 'cazzone', 'stronzo', 'stronza', 'vaffanculo', 'fanculo', 'troia',
  'puttana', 'puttaniere', 'figa', 'fica', 'minchia', 'coglione', 'coglioni', 'bastardo',
  'bastarda', 'frocio', 'ricchione', 'zoccola', 'pompino', 'pompinara', 'suca', 'suka', 'sukare',
  'incazzato', 'porcodio', 'diocane', 'dioporco', 'diomerda', 'culo', 'culattone', 'baldracca',
  'mignotta', 'bocchino', 'sborra', 'segaiolo', 'testadicazzo', 'pirla', 'mona', 'troione',
  'cornuto', 'buffone', 'idiota', 'cretino', 'deficiente', 'vaffan',

  // Dutch / Flemish & Afrikaans
  'kut', 'kutwijf', 'kutkind', 'kanker', 'kankerlijer', 'kankerzooi', 'tering', 'teringlijer',
  'tyfus', 'klootzak', 'kloot', 'hoer', 'hoerenzoon', 'slet', 'lul', 'eikel', 'neuken', 'neuk',
  'flikker', 'godverdomme', 'godver', 'verdomme', 'schijt', 'teef', 'pik', 'mongool', 'debiel',
  'rotzak', 'trut', 'snol', 'pijpen', 'aftrekken', 'rukker', 'kont', 'reet', 'drol', 'zeik',
  'zeiken', 'kloothommel', 'sukkel', 'hufter', 'klote', 'poes', 'doos', 'naai', 'fok', 'fokken',
  'kaffir', 'kak', 'bliks', 'bliksem', 'moffie', 'etters', 'kontkop', 'donder',

  // Russian, Ukrainian, Belarusian (transliterated)
  'blyat', 'blyad', 'bliad', 'blyadina', 'cyka', 'syka', 'suki', 'pizdec', 'pizdets', 'pizda',
  'pizduk', 'pizdabol', 'hui', 'huy', 'khuy', 'khui', 'huya', 'huynya', 'huinya', 'huj', 'ebat',
  'yebat', 'eblan', 'ebal', 'ebanutyi', 'ebanat', 'ebalo', 'yob', 'yobany', 'mudak', 'mudila',
  'pidor', 'pidoras', 'pidar', 'pidrila', 'gandon', 'gondon', 'dolboeb', 'dalbaeb', 'zaebal',
  'zayebal', 'nahui', 'nakhui', 'nahuy', 'chmo', 'lokh', 'zalupa', 'sosat', 'sosi', 'shluha',
  'shlyukha', 'shalava', 'mraz', 'tvar', 'urod', 'debil', 'ublyudok', 'svoloch', 'skotina',
  'padla', 'gnida', 'govno', 'gavno', 'zhopa', 'jopa', 'sraka', 'perdet', 'ebuchiy', 'bydlo',
  'katsap', 'hohol', 'khokhol', 'moskal', 'chuchelo', 'daun', 'durak', 'kozel', 'petuh', 'petukh',
  'blya', 'pizd', 'khuynya', 'pidaras',

  // Polish, Czech, Slovak, Hungarian, Romanian
  'kurwa', 'kurwy', 'kurew', 'kurewstwo', 'chuj', 'chuju', 'chujowy', 'chujnia', 'cipa', 'cipka',
  'jeba', 'jebac', 'jebany', 'jebana', 'jebiec', 'pierdol', 'pierdole', 'pierdolic', 'pierdolony',
  'skurwysyn', 'skurwiel', 'spierdalaj', 'wypierdalaj', 'odpierdol', 'kutas', 'kutasa', 'dziwka',
  'szmata', 'pedal', 'pedaly', 'ciota', 'gowno', 'sraj', 'srac', 'ruchac', 'zjeb', 'zjebany',
  'cwel', 'dupa', 'dupek', 'kretyn', 'zajebiscie', 'ladacznica', 'szmaciarz',
  'kokot', 'kokotina', 'pica', 'picovina', 'kunda', 'kurva', 'zmrd', 'kreten', 'hajzl', 'mrdka',
  'mrdat', 'prdel', 'sracka', 'curak', 'vyjeb', 'jebat', 'buzik', 'buzerant', 'hovno', 'blbec',
  'curaci', 'vyjebany', 'zajebat', 'zkurvysyn',
  'pula', 'pulea', 'muie', 'muist', 'fut', 'fute', 'fututi', 'futut', 'curva', 'coaie', 'coae',
  'cacat', 'bulangiu', 'poponar', 'proasta', 'tampit', 'handicapat', 'dracu', 'labagiu',
  'sugipula', 'jeg', 'jegoasa', 'tarfa', 'zdreanta', 'nesimtit', 'gunoi',
  'kurvanyad', 'geci', 'fasz', 'faszom', 'faszfej', 'bazdmeg', 'baszd', 'basz', 'baszni', 'picsa',
  'segg', 'seggfej', 'szar', 'kocsog', 'buzi', 'ribanc', 'pina', 'pinaja', 'anyad', 'rohadt',
  'barom', 'hulye', 'marha', 'szemet', 'csira', 'gecis', 'kibaszott',

  // Balkan & Albanian (Serbian, Croatian, Bosnian, Bulgarian, Slovenian, Macedonian, Albanian)
  'kurac', 'kurcina', 'picka', 'pichka', 'jebem', 'jebote', 'jebi', 'jebiga', 'govno', 'govnar',
  'sranje', 'peder', 'pederast', 'drolja', 'kurvetina', 'smrad', 'seronja', 'pisda', 'kopile',
  'stoka', 'shupak', 'supak', 'drkadzija', 'ebati', 'kopele', 'bokluk', 'putka', 'laino', 'pishka',
  'gyoz', 'mangal', 'ciganin', 'balija', 'cetnik', 'ustasa', 'dupe', 'kurvo', 'droljo', 'majmun',
  'qifsha', 'qij', 'kar', 'pidh', 'pidhi', 'kurve', 'mut', 'bythe', 'bythqir', 'shkerdhat',
  'motren', 'rrotkari', 'peder', 'gomar',

  // Greek (Greeklish)
  'malaka', 'malakas', 'malakia', 'gamoto', 'gamw', 'gamo', 'gamise', 'gamisou', 'gamwto',
  'gamiol', 'gamiola', 'putana', 'poutana', 'poutanaki', 'arxidi', 'arxidia', 'arhidi', 'kavli',
  'kavlis', 'mouni', 'mounaki', 'skata', 'skato', 'poustis', 'pousti', 'poustara', 'karagiozi',
  'tsouli', 'mpourdelo', 'pourdelo', 'ksiftilis', 'vlaka', 'vlakas', 'ilithios', 'gamimene',
  'gamimeni', 'psoli', 'psole', 'kolos', 'kolotrypida', 'gamokavli', 'kariola',

  // Nordic & Baltic (Swedish, Norwegian, Danish, Finnish, Icelandic, Estonian, Latvian, Lithuanian)
  'helvete', 'fitta', 'kuk', 'kukhuvud', 'horunge', 'javla', 'javlar', 'jaevla', 'skit',
  'skitstovel', 'bajs', 'knulla', 'faen', 'fitte', 'pikk', 'hore', 'dritt', 'drittsekk', 'pule',
  'satans', 'fanden', 'luder', 'kaelling', 'lort', 'knep', 'kneppe', 'svin', 'vittu', 'vittupaa',
  'perkele', 'saatana', 'helvetti', 'paska', 'paskiainen', 'huora', 'mulkku', 'kyrpa',
  'persereika', 'perse', 'pillu', 'runkkari', 'runkku', 'juntti', 'kusipaa', 'torsk', 'stodder',
  'kuksuger', 'fitthora', 'rasshol', 'rovhul', 'skiderik', 'helviti', 'fokking', 'djofull',
  'tuss', 'vitu', 'persevest', 'munn', 'lits', 'jobans', 'mauk', 'suka', 'bybys', 'pizda', 'kalė',
  'kale', 'suvalka', 'pedikas', 'debilas', 'asilas',

  // Indonesian, Malay, Javanese, Sundanese
  'anjing', 'anjir', 'anjg', 'njing', 'njir', 'bangsat', 'bgst', 'kontol', 'kntl', 'memek', 'mmk',
  'ngentot', 'ngentod', 'entot', 'jancok', 'jancuk', 'dancok', 'cok', 'cuk', 'goblok', 'goblog',
  'tolol', 'bajingan', 'pantek', 'pante', 'pepek', 'puki', 'pukimak', 'kimak', 'kmk', 'lancau',
  'lanciao', 'cipet', 'babi', 'monyet', 'asu', 'kampret', 'brengsek', 'jembut', 'titit', 'pelacur',
  'lonte', 'perek', 'sundal', 'cibai', 'chibai', 'sohai', 'kanina', 'knn', 'celaka', 'bodoh',
  'bego', 'dongo', 'pecun', 'tetek', 'toket', 'pantat', 'taik', 'ngocok', 'coli', 'colmek',
  'bangke', 'sialan', 'keparat', 'kacung', 'peju', 'bencong', 'banci', 'jablay', 'bacot', 'bct',
  'anjay', 'bangst', 'monyong', 'setan', 'iblis', 'laknat', 'bedebah', 'koplak', 'gembel', 'gathel',
  'tempik', 'itil', 'turuk', 'matamu', 'mbokne', 'kirik',

  // Filipino / Tagalog / Cebuano
  'putangina', 'tangina', 'putang', 'gago', 'gaga', 'tarantado', 'tarantada', 'bobo', 'boba',
  'ulol', 'ulul', 'pakyu', 'kupal', 'burat', 'tite', 'titi', 'puke', 'kantot', 'kantutan', 'jakol',
  'bayag', 'tamod', 'pokpok', 'hayop', 'ungas', 'tanga', 'punyeta', 'hinayupak', 'leche', 'letse',
  'peste', 'buwisit', 'bwisit', 'shunga', 'yawa', 'pisteng', 'piste', 'amputa', 'kingina', 'ngina',
  'hindot', 'bilat', 'oten', 'iyot', 'supot', 'bading', 'bakla', 'engot', 'siraulo', 'gagu',
  'boang', 'buang', 'pisting', 'atay', 'kolokoy', 'kagwang', 'yati',

  // Vietnamese (diacritic-stripped)
  'dit', 'ditme', 'dmm', 'dcm', 'dcmm', 'dkm', 'clm', 'vcl', 'vkl', 'buoi', 'cac', 'duma', 'dume',
  'condi', 'chich', 'chode', 'ngu', 'occho', 'matday', 'khonnan', 'docho', 'thangcho', 'concho',
  'memay', 'bamay', 'bomay', 'dech', 'deo', 'dkmm', 'loz', 'buoj', 'cack', 'djt', 'djtme', 'cave',
  'cmn', 'vlon', 'vclon', 'cc', 'ml', 'clgt',

  // Thai, Lao, Khmer, Burmese (Romanized)
  'kuy', 'kuay', 'khuy', 'kwai', 'khwai', 'isas', 'esus', 'yed', 'yedd', 'heey', 'hia', 'rayam',
  'edok', 'dokthong', 'nahee', 'eha', 'chibhai', 'chiphai', 'krari', 'satt', 'isatt', 'ehee',
  'ehia', 'maeng', 'huakuy', 'yetmae', 'kardor', 'kador', 'kmot', 'choy', 'ach', 'ahkhway',
  'lokema', 'maayoe', 'saupauk', 'thakho',

  // Chinese (Mandarin Pinyin, Cantonese, Hokkien)
  'cnm', 'caonima', 'cao', 'nmb', 'nima', 'tmd', 'tamade', 'shabi', 'nmsl', 'wcnm', 'gundan',
  'biaozi', 'jiba', 'gouri', 'wangba', 'wangbadan', 'chusheng', 'laji', 'diulei', 'dllm', 'pokgai',
  'hamgachan', 'hamkachan', 'lanjiao', 'niama', 'on9', 'caoni', 'caonimab', 'nimabi', 'nimade',
  'diao', 'diu', 'pkk', 'jianren', 'erbi', 'shab', 'shabizi', 'gounian', 'hundan', 'choudibi',
  'dajiba', 'xiaoji', 'naizi', 'saohuo', 'saobi', 'cb', 'ccb', 'knnccb', 'pukgai', 'diuleilomo',

  // Japanese (Romaji)
  'kuso', 'kusottare', 'kusoyaro', 'kusomiso', 'bakayaro', 'baka', 'aho', 'chinko', 'chinpo',
  'chinpoko', 'ochinchin', 'manko', 'omanko', 'oppai', 'yariman', 'chikusho', 'chikushou', 'uzai',
  'kimoi', 'kisama', 'temee', 'teme', 'konoyaro', 'ketsunoana', 'unko', 'fuzakeru', 'fuzakeruna',
  'kasu', 'gomi', 'shinitai', 'korosu', 'korose', 'bitchi', 'kuzu', 'buta', 'busu', 'debu',
  'kimoota', 'ecchi', 'chikan', 'yarou', 'damare', 'urusee', 'urusai',

  // South Korean (Romanized)
  'sibal', 'ssibal', 'shibal', 'sebal', 'sbal', 'sbl', 'ssb', 'ssib', 'gaesaekki', 'saekki',
  'saeki', 'sekki', 'byeongsin', 'byungsin', 'jiral', 'jral', 'jot', 'jonna', 'jolla', 'jonman',
  'michin', 'michinnom', 'michinnyeon', 'ssangnom', 'ssangnyeon', 'changnyeon', 'changnyeo',
  'boji', 'jaji', 'deungsin', 'meongcheong', 'ssiregi', 'gaejot', 'sibalnom', 'sibalnyeon',
  'sibalsekki', 'ssibalsekki', 'gaesaeki', 'gaesekki', 'gaenom', 'gaenyeon', 'kkangpae', 'ssekki',
  'yeotmeogeo', 'ssip', 'jookeo', 'jukgo', 'dwejeo', 'dwichyeo', 'jjot', 'jotgat', 'jotna', 'jott',

  // Hebrew (transliterated)
  'benzona', 'zona', 'zayin', 'kus', 'kusemek', 'manyak', 'maniak', 'metumtam', 'mefager', 'kelev',
  'tizdayen', 'mezayen', 'kushi', 'aravush', 'chazar', 'hamor', 'tipesh', 'zevel', 'benalef',
  'benkelev', 'kosemak', 'batzona', 'mnyak',

  // African Languages (Swahili, Hausa, Yoruba, Igbo, Amharic, Somali, Zulu, Xhosa, Shona, Twi, Wolof, Malagasy)
  'malaya', 'kuma', 'mbolo', 'mkundu', 'pumbavu', 'mpumbavu', 'shenzi', 'mjinga', 'takataka',
  'umbwa', 'mshenzi', 'shetani', 'shege', 'uwaka', 'ubanka', 'karuwa', 'burauba', 'oloriburuku',
  'oloshi', 'werey', 'mumu', 'ashawo', 'olodo', 'ewu', 'onyeara', 'akwuna', 'nkita', 'efulefu',
  'wusha', 'barya', 'dedeb', 'segeg', 'ngombe', 'kinyesi', 'mavi', 'nyoko', 'kumamako', 'kumanina',
  'mkunduni', 'wasakh', 'sharmut', 'futsek', 'voetsek', 'msunu', 'masepa', 'kwasia', 'gyimii',
  'aboa', 'foko', 'satana', 'mhata', 'dhur', 'wac', 'doqon', 'xayawaan', 'dhillo', 'saqajaan',
  'bushti', 'tshokolo', 'lefa', 'kindy',
]);

// --- 4. Multi-word Phrases & Unambiguous Compound Roots (matched with word boundaries for phrases) ---
const BLOCKED_SUBSTRINGS: string[] = [
  // English severe phrases & roots
  'motherfuck', 'cocksuck', 'bullshit', 'horseshit', 'asshole', 'arsehole', 'nigger', 'niglet',
  'faggot', 'sandnigger', 'cameljockey', 'zipperhead', 'kill yourself', 'go kill yourself',
  'go die', 'suck my dick', 'suck my cock', 'lick my balls', 'eat my ass', 'fuck you', 'fuck off',
  'fuck yourself', 'son of a bitch', 'piece of shit', 'dumb bitch', 'stupid bitch', 'dumb fuck',
  'shut the fuck up', 'rape you', 'rapist', 'pedophile', 'paedophile', 'child porn', 'send nudes',
  'show bob', 'show vagene', 'bobs and vagene', 'white supremacy', 'heil hitler', 'sieg heil',
  'gas the jews', 'lynch them', 'drink bleach',
  // Banglish
  'madarchod', 'madarchot', 'maderchod', 'banchod', 'baanchod', 'ban chod', 'bhenchod', 'bhanchod',
  'behenchod', 'bokachod', 'bokacoda', 'bokachudi', 'khankir', 'khankirpola', 'khankir pola',
  'magirbaccha', 'magir baccha', 'magirput', 'magir pola', 'notirpola', 'notir pola', 'randirpola',
  'haramjada', 'haramzada', 'haramzadi', 'haramkhor', 'kuttarbaccha', 'kuttar baccha',
  'suorerbaccha', 'shuorerbaccha', 'shuorer baccha', 'chudirbhai', 'chudirvai', 'chodachudi',
  'chutmarani', 'gudmara', 'podmara', 'gandmara', 'balchal', 'balfalao', 'besshar', 'shalarput',
  'jarojbaccha',
  // Hinglish / Roman Urdu
  'bhosdike', 'bhosdiwala', 'bhosadike', 'chutiya', 'chutiyapa', 'chootiya', 'maakichut',
  'maa ki chut', 'bhenkelode', 'bhen ke lode', 'bhenchod', 'behenchod', 'madarjaat', 'randikhana',
  'gandmasti', 'muthmar', 'chudwana', 'bakchodi', 'beghairat', 'bayghairat', 'haramzade',
  'haramkhor', 'bhadwe', 'kanjri',
  // South Asian Romanized
  'thevidiya', 'thevdiya', 'erripuka', 'thayoli', 'nayinte', 'soolemaga', 'aaizhavadya',
  'fodrichya', 'gandichya', 'bhosdichya', 'ghelchodya', 'machikne', 'ammatasiri', 'bhosadpappu',
  // Arabizi / Finglish
  'sharmouta', 'sharmuta', 'sharmoota', 'shermouta', 'kosomak', 'kossomak', 'kos omak', 'kosokhtak',
  'ibnelkalb', 'ibn el kalb', 'ibnsharmouta', 'ibn sharmouta', 'wladelkalb', 'manyouk', 'koskesh',
  'kosmadar', 'madarjende', 'madarghahbe', 'haroomzade', 'haromzade', 'binamoos', 'bi namoos',
  'pedarsag', 'bisharaf',
  // Turkish / Central Asian
  'orospucocugu', 'orospu cocugu', 'kahpecocugu', 'ananisikim', 'ananisikeyim', 'siktirgit',
  'siktir git', 'gotveren', 'dalyarak', 'pezevenk', 'serefsiz', 'namussuz', 'dalbayob',
  // Spanish / Portuguese
  'hijueputa', 'hijodeputa', 'hijo de puta', 'chingatumadre', 'chinga tu madre', 'conchetumare',
  'conchatumadre', 'putamadre', 'puta madre', 'mamaguevo', 'mamahuevo', 'chupapija', 'carechimba',
  'malparido', 'gilipollas', 'soplapollas', 'me cago', 'arrombado', 'filhodaputa', 'filho da puta',
  'vai tomar no cu', 'vai se foder', 'foda se', 'punheteiro', 'desgracado', 'vagabunda',
  // French / German / Italian / Dutch / Afrikaans
  'niquetamere', 'nique ta mere', 'filsdepute', 'fils de pute', 'ferme ta gueule', 'ta gueule',
  'sousmerde', 'pouffiasse', 'grognasse', 'hurensohn', 'huansohn', 'fickdich', 'fick dich',
  'missgeburt', 'schwuchtel', 'schwanzlutscher', 'miststuck', 'drecksau', 'arschloch', 'arschgeige',
  'vaffanculo', 'testadicazzo', 'figlidiputtana', 'porcodio', 'diocane', 'dioporco', 'diomerda',
  'pompinara', 'baldracca', 'kankerlijer', 'kankerzooi', 'teringlijer', 'hoerenzoon',
  'godverdomme', 'klootzak', 'kloothommel', 'jou ma se',
  // Slavic / Baltic / Albanian / Greek / Nordic
  'dolboeb', 'dalbaeb', 'pidoras', 'pidrila', 'ublyudok', 'blyadina', 'shlyukha', 'pizdabol',
  'suka blyat', 'cyka blyat', 'skurwysyn', 'spierdalaj', 'wypierdalaj', 'pierdolony', 'odpierdol',
  'zkurvysyn', 'picovina', 'sugipula', 'bulangiu', 'kurvanyad', 'kibaszott', 'kurvetina',
  'drkadzija', 'mpourdelo', 'gamimene', 'gamimeni', 'kolotrypida', 'kuksuger', 'persereika',
  'kusipaa', 'skitstovel', 'horunge', 'drittsekk', 'shkerdhat', 'bythqir', 'qifsha ropt',
  // SE Asian / East Asian / Hebrew / African
  'ngentot', 'ngentod', 'pukimak', 'bajingan', 'bangsat', 'jancok', 'jancuk', 'putangina',
  'putang ina', 'tangina', 'tang ina', 'hinayupak', 'tarantado', 'siraulo', 'amputa', 'kingina',
  'dit me', 'du ma', 'con di', 'cho de', 'oc cho', 'me may', 'khon nan', 'dokthong', 'chibhai',
  'chiphai', 'caonima', 'cao ni ma', 'ta ma de', 'tamade', 'diuleilomo', 'diu lei lo mo',
  'hamgachan', 'hamkachan', 'wangbadan', 'choudibi', 'kusottare', 'kusoyaro', 'bakayaro',
  'ketsunoana', 'fuzakeruna', 'gaesaekki', 'gaesekki', 'byeongsin', 'byungsin', 'michinnom',
  'michinnyeon', 'sibalnom', 'sibalnyeon', 'sibalsekki', 'ssibalsekki', 'changnyeon', 'yeotmeogeo',
  'ben zona', 'benzona', 'kus emak', 'kusemek', 'lech tizdayen', 'tizdayen', 'oloriburuku',
  'onye ara', 'dan iska', 'burauba', 'kumamako', 'kumanina',
];

// --- 5. Non-Latin Script Regexes (100% Unicode Escapes — ZERO raw non-ASCII in file) ---
const NON_LATIN_PATTERNS: RegExp[] = [
  // Bengali (Bangladesh & West Bengal) — with safe lookaheads for innocent words (warehouse/boy/girl/etc.)
  /(?:\u09ae\u09be\u0997\u09c0|\u09ae\u09be\u0997\u09bf|\u0996\u09be\u09a8\u0995\u09bf|\u0996\u09be\u09a8\u09cd\u0995\u09bf|\u0996\u09c7\u0982\u0995\u09bf|\u099a\u09cb\u09a6\u09be|\u099a\u09c1\u09a6\u09bf|\u099a\u09cb\u09a6|\u099a\u09c1\u09a6\u09ac|\u099a\u09c1\u09a6\u09a8\u09bf|\u099a\u09cb\u09a6\u09a8|\u099a\u09c1\u09a4\u09ae\u09be\u09b0\u09be\u09a8\u09bf|\u09ae\u09be\u09a6\u09be\u09b0\u099a\u09cb\u09a6|\u09ac\u09be\u09a8\u099a\u09cb\u09a6|\u09ac\u09be\u099e\u09cd\u099a\u09cb\u09a6|\u09ac\u09cb\u0995\u09be\u099a\u09cb\u09a6\u09be|\u09ac\u09cb\u0995\u09be\u099a\u09cb\u09a6|\u09b9\u09be\u09b0\u09be\u09ae\u09bf|\u09b9\u09be\u09b0\u09be\u09ae\u099c\u09be\u09a6\u09be|\u09b9\u09be\u09b0\u09be\u09ae\u0996\u09cb\u09b0|\u09b6\u09c1\u09df\u09cb\u09b0|\u09b6\u09c1\u09af\u09bc\u09cb\u09b0|\u09b6\u09c1\u0993\u09b0|\u0997\u09be\u09a8\u09cd\u09a1\u09c1|\u0997\u09a3\u09cd\u09a1\u09c1|\u0997\u09be\u09a8\u09cd\u09a1\u09ae\u09be\u09b0\u09be|\u09ac\u09be\u09b2(?![\u0995\u099a\u09a4\u09bf\u09c1\u09be])|\u09ac\u09be\u09b2\u099b\u09be\u09b2|\u09ac\u09be\u09b2\u09c7\u09b0|\u0995\u09c1\u09a4\u09cd\u09a4\u09be\u09b0|\u0995\u09c1\u09a4\u09cd\u09a4\u09be|\u09a8\u09cb\u099f\u09bf|\u09b0\u09be\u09a8\u09cd\u09a1\u09bf|\u09b0\u09c7\u09a8\u09cd\u09a1\u09bf|\u09ac\u09c7\u09b6\u09cd\u09af\u09be|\u09ac\u09c7\u09b6\u09be|\u09ad\u09cb\u09a6\u09be\u0987|\u09ad\u09cb\u09a6\u09be|\u09aa\u09cb\u09a6\u09ae\u09be\u09b0\u09be|\u09aa\u09cb\u09a6(?![\u09be\u09bf])|\u0997\u09c1\u09a6(?![\u09be])|\u0997\u09c1\u09a6\u09ae\u09be\u09b0\u09be|\u09ac\u09be\u09dc\u09be|\u09ac\u09be\u09a1\u09bc\u09be|\u09b6\u09be\u09b2\u09be|\u09b6\u09be\u09b2\u09be\u09b0|\u09b6\u09be\u09b2\u09c0|\u099c\u09be\u09b0\u099c|\u09a8\u09c7\u0982\u099f\u09be|\u09a7\u09cb\u09a8|\u09ac\u09bf\u099a\u09bf|\u099a\u09cb\u09a6\u09be\u099a\u09c1\u09a6\u09bf|\u09b9\u09bf\u099c\u09dc\u09be|\u09b9\u09bf\u099c\u09a1\u09bc\u09be|\u09ab\u09be\u0981\u0995(?![\u09be-\u09cc])|\u09ab\u09be\u0995(?![\u09be-\u09cc])|\u09ab\u09be\u0995\u09bf\u0982|\u09ab\u09be\u0995\u09be\u09b0|\u09ab\u09be\u0995\u09a1|\u09b2\u09be\u0993\u09dc\u09be|\u09b2\u09be\u0993\u09a1\u09bc\u09be|\u09b2\u09c7\u0989\u09dc\u09be|\u09b2\u09c7\u0989\u09a1\u09bc\u09be)/,

  // Devanagari (Hindi, Marathi, Nepali)
  /(?:\u092d\u094b\u0938\u0921\u0940|\u092d\u094b\u0938\u0921\u093c\u0940|\u092d\u094b\u0938\u0926\u093e|\u092e\u093e\u0926\u0930\u091a\u094b\u0926|\u092c\u0939\u0928\u091a\u094b\u0926|\u092d\u0947\u0928\u091a\u094b\u0926|\u091a\u0942\u0924\u093f\u092f\u093e|\u091a\u0941\u0924\u093f\u092f\u093e|\u091a\u0942\u0924|\u0932\u0902\u0921|\u0932\u094c\u0921\u093c\u093e|\u0932\u094b\u0921\u093e|\u0917\u093e\u0902\u0921|\u0917\u093e\u0902\u0921\u0942|\u0930\u0902\u0921\u0940|\u0930\u0902\u0921\u0935\u093e|\u0939\u0930\u093e\u092e\u0940|\u0939\u0930\u093e\u092e\u0916\u094b\u0930|\u0939\u0930\u093e\u092e\u091c\u093e\u0926\u093e|\u0915\u092e\u0940\u0928\u093e|\u0915\u092e\u0940\u0928\u0947|\u091d\u093e\u0902\u091f|\u091d\u093e\u091f\u0942|\u091f\u091f\u094d\u091f\u0940|\u0938\u0941\u0905\u0930|\u0915\u0941\u0924\u094d\u0924\u093e|\u0915\u0941\u0924\u093f\u092f\u093e|\u092d\u0921\u093c\u0935\u093e|\u0926\u0932\u094d\u0932\u093e|\u091a\u093f\u0928\u093e\u0932|\u091a\u094b\u0926\u0942|\u091a\u094b\u0926\u0928\u093e|\u092c\u0915\u091a\u094b\u0926|\u092e\u0941\u091c\u0940|\u091d\u093e\u0920\u093e|\u092d\u093e\u0932\u0942|\u0918\u0947\u0932\u091a\u094b\u0926\u094d\u092f\u093e|\u091d\u0935\u093e\u0921\u094d\u092f\u093e|\u092e\u093e\u091a\u093f\u0915\u094d\u0928\u0947)/,

  // Odia
  /(?:\u0b2e\u0b3e\u0b17\u0b3f\u0b06|\u0b2e\u0b3e\u0b17\u0b3f\u0b5f\u0b3e|\u0b2c\u0b3e\u0b23\u0b4d\u0b21\u0b3e|\u0b17\u0b3e\u0b23\u0b4d\u0b21\u0b41|\u0b30\u0b23\u0b4d\u0b21\u0b40|\u0b2c\u0b4b\u0b15\u0b3e\u0b1a\u0b4b\u0b26\u0b3e)/,

  // Tamil
  /(?:\u0ba4\u0bc7\u0bb5\u0bbf\u0b9f\u0bbf\u0baf\u0bbe|\u0baa\u0bc1\u0ba3\u0bcd\u0b9f\u0bc8|\u0b93\u0ba4\u0bcd\u0ba4\u0bbe|\u0b9a\u0bc1\u0ba9\u0bcd\u0ba9\u0bbf|\u0b9a\u0bc2\u0ba4\u0bcd\u0ba4\u0bc1|\u0b95\u0bc2\u0ba4\u0bcd\u0ba4\u0bbf|\u0b93\u0bae\u0bcd\u0baa\u0bc1|\u0bae\u0baf\u0bbf\u0bb0\u0bc1)/,

  // Telugu
  /(?:\u0c32\u0c02\u0c1c|\u0c2a\u0c42\u0c15\u0c41|\u0c2e\u0c4a\u0c21\u0c4d\u0c21|\u0c26\u0c46\u0c02\u0c17\u0c41|\u0c0e\u0c30\u0c4d\u0c30\u0c3f\u0c2a\u0c42\u0c15)/,

  // Malayalam
  /(?:\u0d2e\u0d2f\u0d3f\u0d30\u0d4d|\u0d24\u0d3e\u0d2f\u0d4b\u0d33\u0d3f|\u0d2a\u0d42\u0d31\u0d4d|\u0d15\u0d41\u0d23\u0d4d\u0d23|\u0d13\u0d2e\u0d4d\u0d2a\u0d4d|\u0d28\u0d3e\u0d2f\u0d3f\u0d28\u0d4d\u0d31\u0d46)/,

  // Kannada
  /(?:\u0cb8\u0cc2\u0cb3\u0cc6|\u0ca4\u0cc1\u0ca3\u0ccd\u0ca3\u0cc6|\u0cb6\u0cbe\u0ca4|\u0c97\u0cbe\u0c82\u0ca1\u0cc1)/,

  // Gujarati
  /(?:\u0aad\u0acb\u0ab8\u0aa1\u0ac0|\u0ab2\u0acb\u0aa1\u0acb|\u0a97\u0abe\u0a82\u0aa1\u0ac1|\u0ab0\u0abe\u0a82\u0aa1|\u0ab8\u0abe\u0ab2\u0acb)/,

  // Punjabi (Gurmukhi)
  /(?:\u0a2d\u0a48\u0a23\u0a1a\u0a4b\u0a26|\u0a2e\u0a3e\u0a26\u0a30\u0a1a\u0a4b\u0a26|\u0a17\u0a3e\u0a02\u0a21\u0a42|\u0a32\u0a70\u0a21|\u0a2b\u0a41\u0a26\u0a4d\u0a26\u0a40|\u0a30\u0a70\u0a21\u0a40|\u0a15\u0a70\u0a1c\u0a30)/,

  // Sinhala
  /(?:\u0dc4\u0dd4\u0dad\u0dca\u0dad|\u0dc4\u0dd4\u0dad\u0dca\u0dad\u0dd2|\u0db4\u0d9a\u0dba\u0dcf|\u0dc0\u0dda\u0dc3\u0dd2|\u0db4\u0ddc\u0db1\u0dca\u0db1\u0dba\u0dcf)/,

  // Arabic, Urdu, Persian, Dari, Pashto & Kurdish script
  /(?:\u0634\u0631\u0645\u0648\u0637\u0629|\u0634\u0631\u0645\u0648\u0637|\u0643\u0633\u0645\u0643|\u0643\u0633\u0627\u062e\u062a\u0643|\u0643\u0633\u0645|\u0632\u0628\u064a|\u0632\u0628\u0631\u064a|\u0645\u0646\u064a\u0648\u0643|\u0645\u0646\u064a\u0627\u0643|\u0645\u062a\u0646\u0627\u0643|\u062e\u0648\u0644|\u0642\u062d\u0628\u0629|\u0642\u062d\u0628\u0647|\u0639\u0631\u0635|\u0637\u064a\u0632|\u0637\u064a\u0632\u0643|\u0627\u0628\u0646 \u0627\u0644\u0643\u0644\u0628|\u0627\u0628\u0646 \u0627\u0644\u0634\u0631\u0645\u0648\u0637\u0629|\u0643\u0644\u0628|\u062e\u0646\u0632\u064a\u0631|\u062d\u0645\u0627\u0631|\u062e\u0631\u0627|\u0646\u064a\u0643|\u0627\u064a\u0631\u064a|\u0639\u0627\u0647\u0631\u0629|\u0632\u0627\u0645\u0644|\u0637\u062d\u0627\u0646|\u0645\u062e\u0646\u062b|\u062f\u064a\u0648\u062b|\u0644\u0628\u0648\u0629|\u0642\u0648\u0627\u062f|\u062e\u0646\u064a\u062b|\u0632\u0642|\u064a\u0644\u0639\u0646|\u06a9\u0633\u06a9\u0634|\u06a9\u06cc\u0631|\u06a9\u0648\u0646\u06cc|\u062c\u0646\u062f\u0647|\u062c\u0627\u06a9\u0634|\u0644\u0627\u0634\u06cc|\u062d\u0631\u0627\u0645\u0632\u0627\u062f\u0647|\u0645\u0627\u062f\u0631\u0686\u0648\u062f|\u0628\u06c1\u0646\u0686\u0648\u062f|\u0686\u0648\u062a\u06cc\u0627|\u0628\u06be\u0648\u0633\u0691\u06cc|\u06af\u0627\u0646\u0688\u0648|\u0631\u0646\u0688\u06cc|\u06a9\u0646\u062c\u0631|\u06af\u0634\u062a\u06cc|\u0628\u06cc\u063a\u06cc\u0631\u062a|\u06a9\u0645\u06cc\u0646\u06c1)/,

  // Cyrillic (Russian, Ukrainian, Belarusian, Bulgarian, Serbian, Macedonian, Kazakh, Kyrgyz, Tajik)
  /(?:\u0431\u043b\u044f\u0442\u044c|\u0431\u043b\u044f\u0434\u044c|\u0431\u043b\u044f|\u0441\u0443\u043a\u0430|\u043f\u0438\u0437\u0434\u0435\u0446|\u043f\u0438\u0437\u0434\u0430|\u043f\u0438\u0437\u0434\u0443\u043a|\u0445\u0443\u0439|\u0445\u0443\u044f|\u0445\u0443\u0439\u043d\u044f|\u0435\u0431\u0430\u0442\u044c|\u0435\u0431\u0430\u043b|\u0435\u0431\u043b\u0430\u043d|\u0435\u0431\u0430\u043d\u0430\u0442|\u0437\u0430\u0435\u0431\u0430\u043b|\u043c\u0443\u0434\u0430\u043a|\u043c\u0443\u0434\u0438\u043b\u0430|\u043f\u0438\u0434\u043e\u0440|\u043f\u0438\u0434\u0430\u0440|\u043f\u0438\u0434\u043e\u0440\u0430\u0441|\u0433\u0430\u043d\u0434\u043e\u043d|\u0434\u043e\u043b\u0431\u043e\u0435\u0431|\u0434\u043e\u043b\u0431\u0430\u0435\u0431|\u0437\u0430\u043b\u0443\u043f\u0430|\u0448\u043b\u044e\u0445\u0430|\u0448\u0430\u043b\u0430\u0432\u0430|\u043c\u0440\u0430\u0437\u044c|\u0442\u0432\u0430\u0440\u044c|\u0443\u0431\u043b\u044e\u0434\u043e\u043a|\u0441\u0432\u043e\u043b\u043e\u0447\u044c|\u0433\u043e\u0432\u043d\u043e|\u0436\u043e\u043f\u0430|\u043d\u0430\u0445\u0443\u0439|\u043a\u0443\u0440\u0432\u0430|\u043f\u0435\u0434\u0435\u0440|\u043a\u043e\u043f\u0435\u043b\u0435|\u0431\u043e\u043a\u043b\u0443\u043a|\u043f\u0443\u0442\u043a\u0430|\u043b\u0430\u0439\u043d\u043e|\u043a\u0443\u0440\u0430\u0446|\u043f\u0438\u0447\u043a\u0430|\u0458\u0435\u0431\u0435\u043c|\u0458\u0435\u0431\u043e\u0442\u0435|\u0434\u0440\u043e\u0459\u0430|\u043a\u0430\u0446\u0430\u043f|\u0445\u043e\u0445\u043e\u043b|\u043c\u043e\u0441\u043a\u0430\u043b\u044c|\u049b\u043e\u0442\u0430\u049b|\u0436\u0430\u043b\u0430\u043f)/,

  // Greek
  /(?:\u03bc\u03b1\u03bb\u03b1\u03ba\u03b1|\u03bc\u03b1\u03bb\u03ac\u03ba\u03b1|\u03b3\u03b1\u03bc\u03c9|\u03b3\u03b1\u03bc\u03ce|\u03b3\u03b1\u03bc\u03ae\u03c3|\u03c0\u03bf\u03c5\u03c4\u03ac\u03bd\u03b1|\u03c0\u03bf\u03c5\u03c4\u03b1\u03bd\u03b1|\u03b1\u03c1\u03c7\u03af\u03b4|\u03b1\u03c1\u03c7\u03b9\u03b4|\u03bc\u03bf\u03c5\u03bd\u03af|\u03bc\u03bf\u03c5\u03bd\u03b9|\u03c0\u03bf\u03cd\u03c3\u03c4\u03b7|\u03c3\u03ba\u03b1\u03c4\u03ac|\u03c8\u03c9\u03bb\u03ae|\u03ba\u03b1\u03c1\u03b9\u03cc\u03bb\u03b1|\u03bc\u03c0\u03bf\u03c5\u03c1\u03b4\u03ad\u03bb\u03bf)/,

  // Hebrew
  /(?:\u05d6\u05d5\u05e0\u05d4|\u05d1\u05df \u05d6\u05d5\u05e0\u05d4|\u05d1\u05ea \u05d6\u05d5\u05e0\u05d4|\u05e9\u05e8\u05de\u05d5\u05d8\u05d4|\u05d6\u05d9\u05df|\u05db\u05d5\u05e1 \u05d0\u05de\u05da|\u05db\u05d5\u05e1\u05d0\u05de\u05da|\u05de\u05e0\u05d9\u05d0\u05e7|\u05de\u05d8\u05d5\u05de\u05d8\u05dd|\u05de\u05e4\u05d2\u05e8|\u05ea\u05d6\u05d3\u05d9\u05d9\u05df|\u05dc\u05da \u05ea\u05d6\u05d3\u05d9\u05d9\u05df)/,

  // Armenian
  /(?:\u0562\u0578\u0566|\u0584\u0578\u0576|\u0570\u0561\u0574\u0562\u0561\u056c|\u0561\u0576\u0561\u057d\u0578\u0582\u0576|\u0577\u0578\u0582\u0576)/,

  // Georgian
  /(?:\u10e7\u10da\u10d4|\u10db\u10e3\u10e2\u10d4\u10da\u10d8|\u10d1\u10dd\u10d6\u10d8|\u10e8\u10d4\u10dc\u10d8 \u10d3\u10d4\u10d3\u10d0|\u10e7\u10da\u10d4\u10dd)/,

  // Thai & Lao
  /(?:\u0e04\u0e27\u0e22|\u0e2b\u0e35|\u0e40\u0e22\u0e47\u0e14|\u0e40\u0e2b\u0e35\u0e49\u0e22|\u0e2a\u0e31\u0e2a|\u0e2a\u0e31\u0e15\u0e27\u0e4c|\u0e04\u0e27\u0e32\u0e22|\u0e2d\u0e35\u0e14\u0e2d\u0e01|\u0e14\u0e2d\u0e01\u0e17\u0e2d\u0e07|\u0e23\u0e30\u0e22\u0e33|\u0e09\u0e34\u0e1a\u0e2b\u0e32\u0e22|\u0e01\u0e30\u0e2b\u0e23\u0e35\u0e48|\u0e2b\u0e19\u0e49\u0e32\u0e2b\u0e35|\u0e84\u0ea7\u0e8d|\u0eab\u0eb5)/,

  // Khmer
  /(?:\u1780\u17d2\u178a\u17b8|\u1780\u178a\u17bd\u1799|\u1785\u17bb\u1799|\u17a2\u17b6\u1786\u17d2\u1780\u17c2)/,

  // Burmese (Myanmar)
  /(?:\u101c\u102d\u102f\u1038|\u1005\u1031\u102c\u1000\u103a\u1015\u1010\u103a|\u1001\u103d\u1031\u1038\u1019\u101e\u102c\u1038|\u1016\u102c\u101e\u100a\u103a)/,

  // Chinese (Simplified, Traditional & Cantonese)
  /(?:\u64cd\u4f60\u5988|\u8349\u4f60\u5988|\u64cd\u4f60\u5abd|\u50bb\u903c|\u50bb\u5c44|\u4ed6\u5988\u7684|\u4ed6\u5abd\u7684|\u5c4c|\u808f|\u5a4a\u5b50|\u738b\u516b\u86cb|\u72d7\u65e5|\u755c\u751f|\u6eda\u86cb|\u5c44|\u6deb\u8361|\u5993\u5973|\u5367\u69fd|\u6211\u8349|\u4f60\u5988\u6b7b\u4e86|\u9e21\u5df4|\u96de\u5df4|\u5c4c\u4f60|\u64c6\u4f60\u8001\u6bcd|\u4ec6\u8857|\u54b8\u5bb6\u94f2|\u54b8\u5bb6\u93df|\u81ed\u903c|\u903c)/,

  // Japanese (Kana / Kanji)
  /(?:\u304f\u305d|\u30af\u30bd|\u7cde|\u6b7b\u306d|\u30b7\u30cd|\u3070\u304b\u3084\u308d\u3046|\u99ac\u9e7f\u91ce\u90ce|\u3061\u3093\u3053|\u3061\u3093\u307d|\u307e\u3093\u3053|\u304a\u3063\u3071\u3044|\u30e4\u30ea\u30de\u30f3|\u304d\u3055\u307e|\u3066\u3081\u3048|\u3046\u3093\u3053|\u3075\u3056\u3051\u308b\u306a|\u6bba\u3059|\u6bba\u305b|\u5909\u614b|\u75f4\u6f22)/,

  // Korean (South Korean Hangul)
  /(?:\uc528\ubc1c|\uc2dc\ubc1c|\uc528\ube68|\uc2a4\ubc1c|\uc528\ubc14|\uac1c\uc0c8\ub07c|\uc0c8\ub07c|\uc138\ub07c|\ubcd1\uc2e0|\uc9c0\ub784|\uc886|\uc874\ub098|\ubbf8\uce5c\ub188|\ubbf8\uce5c\ub144|\uc30d\ub188|\uc30d\ub144|\ucc3d\ub144|\ucc3d\ub140|\ubcf4\uc9c0|\uc790\uc9c0|\ub4f1\uc2e0|\uc500|\uac1c\uc886|\uc5ff\uba39|\ub4a4\uc838|\ub4a4\uc9c0|\uc4f0\ub808\uae30|\uac1c\ub188|\uac1c\ub144)/,

  // Amharic / Tigrinya (Ethiopic)
  /(?:\u1238\u122d\u1219\u1323|\u12cd\u123b|\u1263\u122d\u12eb|\u12f0\u12f0\u1265|\u1230\u1308\u130d|\u1261\u123d\u1272)/,
];

function stripZeroWidthAndModifiers(input: string): string {
  return input
    // Strip zero-width, directional overrides, soft hyphens, invisible format chars, variation selectors
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\u00AD\u034F\u180E]/g, '')
    // Strip emoji skin-tone modifiers
    .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '');
}

function checkObsceneEmojiAndArt(cleaned: string): boolean {
  const chars = Array.from(cleaned);
  const emojiSetInMsg = new Set<string>();
  for (const ch of chars) {
    if (BLOCKED_EMOJI_SET.has(ch)) {
      return true;
    }
    emojiSetInMsg.add(ch);
  }

  for (const [a, b] of BLOCKED_EMOJI_COMBOS) {
    if (emojiSetInMsg.has(a) && emojiSetInMsg.has(b)) {
      return true;
    }
  }

  for (const re of OBSCENE_ART_PATTERNS) {
    if (re.test(cleaned)) {
      return true;
    }
  }

  return false;
}

function foldHomoglyphsAndAccents(input: string): string {
  const compat = input.normalize('NFKC');
  let out = '';
  for (const ch of compat) {
    out += HOMOGLYPH_MAP[ch] ?? ch;
  }
  return out
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function decodeLeetspeak(input: string): string {
  const interior = input
    .toLowerCase()
    .replace(/(?<=[a-z0-9@*$])[!|]+(?=[a-z0-9@*$])/g, 'i')
    .replace(/(?<=[a-z0-9@*$])\((?=[a-z0-9@*$])/g, 'c');
  return interior
    .split('')
    .map((ch) => LEET_MAP[ch] ?? ch)
    .join('');
}

function collapseRepeats(input: string): string {
  return input.replace(/([a-z])\1{2,}/g, '$1');
}

function collapseDoubleLetters(input: string): string {
  return input.replace(/([a-z])\1+/g, '$1');
}

// Precompiled word-boundary checks for phrases (prevents false matches like "icon display" matching "con di")
const SINGLE_WORD_ROOTS: string[] = Array.from(
  new Set(
    BLOCKED_SUBSTRINGS.filter((s) => !s.includes(' ')).filter((s) => s.length >= 6)
  )
);

const SINGLE_WORD_ROOTS_COLLAPSED = SINGLE_WORD_ROOTS.map((r) => collapseDoubleLetters(r));

const MULTI_WORD_PHRASES: string[][] = Array.from(
  new Set(BLOCKED_SUBSTRINGS.filter((s) => s.includes(' ')))
)
  .map((p) => p.toLowerCase().split(/\s+/).filter(Boolean))
  .sort((a, b) => b.length - a.length);

const PHRASE_BOUNDARY_LIST: string[] = BLOCKED_SUBSTRINGS.map((s) => ` ${s.toLowerCase()} `);

export function checkProfanity(rawText: string): ProfanityCheckResult {
  if (!rawText || !rawText.trim()) return { blocked: false };

  const cleaned = stripZeroWidthAndModifiers(rawText);

  // 1. Obscene / offensive emojis, combos, hieroglyphs & ASCII/Kaomoji art
  if (checkObsceneEmojiAndArt(cleaned)) {
    return { blocked: true, reason: MSG_EMOJI };
  }

  // 2. Direct non-Latin Unicode checks (native scripts before homoglyph folding)
  const nativeNfkc = cleaned.normalize('NFKC');
  for (const re of NON_LATIN_PATTERNS) {
    if (re.test(nativeNfkc)) {
      return { blocked: true, reason: MSG_PROFANITY };
    }
  }

  // 3. Fold homoglyphs/fullwidth/accents & decode leetspeak for Latin & transliterations
  const folded = foldHomoglyphsAndAccents(cleaned);
  const leet = decodeLeetspeak(folded);
  const spaced = leet.replace(/[^a-z\s]+/g, ' ').replace(/\s+/g, ' ').trim();
  const collapsed = collapseRepeats(spaced);

  // Catch spaced-out single-letter evasion like "f u c k", "b i t c h", "c h u t"
  const compactEvasion = spaced.replace(/\b([a-z])\s+(?=[a-z]\b)/g, '$1');

  // Catch symbol-split evasion like "f.u.c.k", "m-a-d-a-r-c-h-o-d", "c*h*u*t*i*y*a"
  const noPunct = leet.replace(/[^a-z]/g, '');
  const noPunctCollapsed = collapseDoubleLetters(noPunct);

  const phraseCandidates = [spaced, collapsed, compactEvasion];
  for (const phrase of phraseCandidates) {
    const padded = ` ${phrase} `;
    for (const boundPhrase of PHRASE_BOUNDARY_LIST) {
      if (padded.includes(boundPhrase)) {
        return { blocked: true, reason: MSG_PROFANITY };
      }
    }
  }

  // Condensed symbol-stripped check ONLY for 6+ char unambiguous single-word roots
  for (let i = 0; i < SINGLE_WORD_ROOTS.length; i++) {
    const root = SINGLE_WORD_ROOTS[i];
    if (
      noPunct.includes(root) ||
      noPunctCollapsed.includes(SINGLE_WORD_ROOTS_COLLAPSED[i])
    ) {
      return { blocked: true, reason: MSG_PROFANITY };
    }
  }

  // 4. Exact word-boundary token matching across all normalized forms
  const tokenPool = new Set<string>();
  for (const source of [spaced, collapsed, compactEvasion]) {
    for (const tok of source.split(' ')) {
      if (tok) {
        tokenPool.add(tok);
        tokenPool.add(collapseDoubleLetters(tok));
      }
    }
  }

  for (const tok of tokenPool) {
    if (BLOCKED_EXACT_WORDS.has(tok)) {
      return { blocked: true, reason: MSG_PROFANITY };
    }
  }

  return { blocked: false };
}

function normalizeTokenLatin(rawToken: string): {
  alpha: string;
  collapsed: string;
  doubled: string;
} {
  const cleaned = stripZeroWidthAndModifiers(rawToken);
  const folded = foldHomoglyphsAndAccents(cleaned);
  const leet = decodeLeetspeak(folded);
  const alpha = leet.replace(/[^a-z]/g, '');
  return {
    alpha,
    collapsed: collapseRepeats(alpha),
    doubled: collapseDoubleLetters(alpha),
  };
}

function isTokenProfane(rawToken: string): boolean {
  const cleaned = stripZeroWidthAndModifiers(rawToken);
  if (!cleaned) return false;

  // 1. Direct non-Latin Unicode checks (whole word token is removed, e.g. inflected Bengali forms)
  const nativeNfkc = cleaned.normalize('NFKC');
  for (const re of NON_LATIN_PATTERNS) {
    if (re.test(nativeNfkc)) {
      return true;
    }
  }

  // 2. Normalized Latin / transliteration / leetspeak token checks
  const { alpha, collapsed, doubled } = normalizeTokenLatin(cleaned);
  if (!alpha) return false;

  if (
    BLOCKED_EXACT_WORDS.has(alpha) ||
    BLOCKED_EXACT_WORDS.has(collapsed) ||
    BLOCKED_EXACT_WORDS.has(doubled)
  ) {
    return true;
  }

  for (let i = 0; i < SINGLE_WORD_ROOTS.length; i++) {
    const root = SINGLE_WORD_ROOTS[i];
    const rootCollapsed = SINGLE_WORD_ROOTS_COLLAPSED[i];
    if (alpha.includes(root) || doubled.includes(rootCollapsed)) {
      return true;
    }
  }

  return false;
}

/**
 * Strips ONLY profane words, obscene emojis/combos, vulgar glyphs, and abusive phrases
 * in real time while preserving every clean word before and after them.
 */
export function sanitizeProfanity(rawText: string): SanitizeResult {
  if (!rawText) {
    return { text: '', removedCount: 0, removedWords: [], removedEmoji: false, removedProfanity: false };
  }

  const removedWords: string[] = [];
  let removedEmoji = false;
  let removedProfanity = false;
  let working = rawText.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u180E]/g, '');

  // 1. Remove obscene ASCII / Kaomoji art
  for (const re of OBSCENE_ART_PATTERNS) {
    const globalRe = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    working = working.replace(globalRe, (match) => {
      removedWords.push(match);
      removedEmoji = true;
      return '';
    });
  }

  // 2. Remove standalone obscene emojis (all skin tones & variation selectors) & obscene combos
  const chars = Array.from(working);
  const baseEmojiSet = new Set<string>();
  for (const ch of chars) {
    baseEmojiSet.add(ch);
  }
  const comboDropSet = new Set<string>();
  for (const [a, b] of BLOCKED_EMOJI_COMBOS) {
    if (baseEmojiSet.has(a) && baseEmojiSet.has(b)) {
      comboDropSet.add(a);
      comboDropSet.add(b);
    }
  }

  let emojiStripped = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (BLOCKED_EMOJI_SET.has(ch) || comboDropSet.has(ch)) {
      removedWords.push(ch);
      removedEmoji = true;
      while (
        i + 1 < chars.length &&
        /[\uFE00-\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/u.test(chars[i + 1])
      ) {
        i++;
      }
      continue;
    }
    emojiStripped += ch;
  }
  working = emojiStripped;

  // 3. Tokenize preserving exact whitespace slots so live typing stays smooth
  const parts = working.split(/(\s+)/);
  const wordIndices: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0 && parts[i].length > 0) {
      wordIndices.push(i);
    }
  }

  const dropWordIdx = new Set<number>();

  // 3a. Multi-word profane phrase window scan
  const normWords = wordIndices.map((pi) => normalizeTokenLatin(parts[pi]).alpha);
  for (let wi = 0; wi < wordIndices.length; wi++) {
    if (dropWordIdx.has(wi)) continue;
    for (const phrase of MULTI_WORD_PHRASES) {
      if (wi + phrase.length > wordIndices.length) continue;
      let match = true;
      for (let k = 0; k < phrase.length; k++) {
        if (normWords[wi + k] !== phrase[k]) {
          match = false;
          break;
        }
      }
      if (match) {
        for (let k = 0; k < phrase.length; k++) {
          dropWordIdx.add(wi + k);
        }
        removedWords.push(phrase.join(' '));
        removedProfanity = true;
        break;
      }
    }
  }

  // 3b. Spaced-out single-letter evasion (e.g. "f u c k", "c h u t")
  let runStart = 0;
  while (runStart < wordIndices.length) {
    if (normWords[runStart].length !== 1) {
      runStart++;
      continue;
    }
    let runEnd = runStart;
    while (runEnd + 1 < wordIndices.length && normWords[runEnd + 1].length === 1) {
      runEnd++;
    }
    const runLen = runEnd - runStart + 1;
    if (runLen >= 2) {
      const joined = normWords.slice(runStart, runEnd + 1).join('');
      const joinedCollapsed = collapseDoubleLetters(joined);
      if (
        BLOCKED_EXACT_WORDS.has(joined) ||
        BLOCKED_EXACT_WORDS.has(joinedCollapsed) ||
        SINGLE_WORD_ROOTS.some((r) => joined.includes(r))
      ) {
        for (let k = runStart; k <= runEnd; k++) {
          dropWordIdx.add(k);
        }
        removedWords.push(joined);
        removedProfanity = true;
      }
    }
    runStart = runEnd + 1;
  }

  // 3c. Single-token profanity scan (keeps every clean word intact!)
  for (let wi = 0; wi < wordIndices.length; wi++) {
    if (dropWordIdx.has(wi)) continue;
    const rawTok = parts[wordIndices[wi]];
    if (isTokenProfane(rawTok)) {
      dropWordIdx.add(wi);
      removedWords.push(rawTok);
      removedProfanity = true;
    }
  }

  if (removedWords.length === 0) {
    return { text: rawText, removedCount: 0, removedWords: [], removedEmoji: false, removedProfanity: false };
  }

  const keptWordPartIndices = new Set<number>(
    wordIndices.filter((_, wi) => !dropWordIdx.has(wi))
  );
  let rebuilt = '';
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i].length > 0 && keptWordPartIndices.has(i)) {
        rebuilt += parts[i];
      }
    } else {
      rebuilt += parts[i];
    }
  }

  const endsWithSpace = /\s$/.test(rawText);
  let tidy = rebuilt.replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/, '');
  if (!endsWithSpace) {
    tidy = tidy.replace(/[ \t]+$/, '');
  } else if (tidy.length > 0 && !/\s$/.test(tidy)) {
    tidy += ' ';
  } else if (tidy.trim().length === 0) {
    tidy = '';
  }

  return {
    text: tidy,
    removedCount: removedWords.length,
    removedWords,
    removedEmoji,
    removedProfanity,
  };
}
