import type { CollectionGroup, Game, SizeFilter, SortOption } from '../types/game';

export const LETTERS = [
  'All',
  '0-9',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

const COLLECTION_DEFS: { id: string; name: string; keywords: string[]; description: string }[] = [
  {
    id: 'nfs',
    name: 'Need for Speed',
    keywords: ['need for speed', 'nfs'],
    description: 'High-speed arcade racing classics from Underground to Heat.',
  },
  {
    id: 'resident-evil',
    name: 'Resident Evil',
    keywords: ['resident evil'],
    description: 'Survival horror remasters, remakes, and main series chapters.',
  },
  {
    id: 'assassins-creed',
    name: "Assassin's Creed",
    keywords: ["assassin's creed", 'assassin’s creed', 'assassins creed', 'black flag resynced'],
    description: 'Historical stealth action across centuries and empires.',
  },
  {
    id: 'call-of-duty',
    name: 'Call of Duty',
    keywords: ['call of duty'],
    description: 'Modern Warfare, Black Ops, and tactical shooter campaigns.',
  },
  {
    id: 'final-fantasy',
    name: 'Final Fantasy',
    keywords: ['final fantasy'],
    description: 'Classic pixel adventures through modern cinematic RPG epics.',
  },
  {
    id: 'gta',
    name: 'Grand Theft Auto',
    keywords: ['grand theft auto', 'gta '],
    description: 'Open-world crime sagas spanning Vice City, San Andreas, and beyond.',
  },
  {
    id: 'fnaf',
    name: "Five Nights at Freddy's",
    keywords: ['five nights at freddy'],
    description: 'Complete horror series including VR Help Wanted and Security Breach.',
  },
  {
    id: 'lego',
    name: 'LEGO Games',
    keywords: ['lego '],
    description: 'Family-friendly adventures across Star Wars, Marvel, Batman, and Harry Potter.',
  },
  {
    id: 'sonic',
    name: 'Sonic the Hedgehog',
    keywords: ['sonic'],
    description: 'High-velocity platformers, racers, and remastered classics.',
  },
  {
    id: 'f1',
    name: 'Formula 1',
    keywords: ['f1 20', 'f1 22'],
    description: 'Annual Formula 1 championship racing simulations.',
  },
  {
    id: 'fifa',
    name: 'FIFA & Football',
    keywords: ['fifa ', 'efootball', 'pro evolution soccer', 'football manager', 'football life'],
    description: 'Stadium football titles and career management simulations.',
  },
  {
    id: 'far-cry',
    name: 'Far Cry',
    keywords: ['far cry'],
    description: 'Open-world survival shooters from the original island to Yara.',
  },
  {
    id: 'yakuza',
    name: 'Yakuza',
    keywords: ['yakuza'],
    description: 'Kamurocho beat-em-up dramas and turn-based RPG entries.',
  },
  {
    id: 'wwe',
    name: 'WWE 2K',
    keywords: ['wwe 2k'],
    description: 'Pro wrestling roster editions and showcase modes.',
  },
  {
    id: 'stronghold',
    name: 'Stronghold',
    keywords: ['stronghold'],
    description: 'Medieval castle-building and real-time siege strategy.',
  },
  {
    id: 'batman',
    name: 'Batman Arkham',
    keywords: ['batman'],
    description: 'Gotham City action-adventure trilogy and GOTY editions.',
  },
  {
    id: 'dark-souls',
    name: 'Souls & FromSoftware',
    keywords: ['dark souls', 'elden ring', 'sekiro', 'nioh'],
    description: 'Challenging action RPGs with deep combat and boss encounters.',
  },
  {
    id: 'battlefield',
    name: 'Battlefield',
    keywords: ['battlefield'],
    description: 'Large-scale warfare shooters and historic campaigns.',
  },
  {
    id: 'stalker',
    name: 'S.T.A.L.K.E.R.',
    keywords: ['s.t.a.l.k.e.r', 'stalker legends'],
    description: 'Atmospheric Zone survival shooters and enhanced editions.',
  },
  {
    id: 'mortal-kombat',
    name: 'Mortal Kombat',
    keywords: ['mortal kombat'],
    description: 'Arcade fighting editions and komplete story collections.',
  },
];

const POPULAR_KEYWORDS = [
  'grand theft auto',
  'red dead',
  'elden ring',
  'god of war',
  'cyberpunk',
  'resident evil',
  'call of duty',
  'batman: arkham',
  'forza horizon',
  'black myth',
  'the witcher',
  'silent hill',
  'spider man',
  'tekken 8',
  'fifa',
  'need for speed',
  'assassin',
  'far cry',
  'hogwarts',
  'ghost of tsushima',
  'last of us',
  'alan wake',
  'sekiro',
  'doom',
  'baldurs gate',
  "baldur's gate",
  'death stranding',
  'horizon zero',
  'uncharted',
  'watch dogs',
  'mortal kombat',
  'wwe 2k',
];

export function matchesLetter(title: string, letter: string): boolean {
  if (letter === 'All') return true;
  const trimmed = title.trim();
  if (!trimmed) return false;
  const first = trimmed[0].toUpperCase();
  if (letter === '0-9') {
    return /^[0-9]/.test(first);
  }
  return first === letter;
}

export function matchesSize(sizeMB: number, filter: SizeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'under-2') return sizeMB > 0 && sizeMB < 2048;
  if (filter === '2-15') return sizeMB >= 2048 && sizeMB < 15360;
  if (filter === '15-50') return sizeMB >= 15360 && sizeMB < 51200;
  if (filter === '50-plus') return sizeMB >= 51200;
  return true;
}

export function sortGames(games: Game[], sort: SortOption): Game[] {
  const copy = [...games];
  switch (sort) {
    case 'latest':
      return copy.sort((a, b) => a.id - b.id);
    case 'oldest':
      return copy.sort((a, b) => b.id - a.id);
    case 'title-asc':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'title-desc':
      return copy.sort((a, b) => b.title.localeCompare(a.title));
    case 'size-desc':
      return copy.sort((a, b) => b.sizeMB - a.sizeMB);
    case 'size-asc':
      return copy.sort((a, b) => (a.sizeMB || 9999999) - (b.sizeMB || 9999999));
    case 'mirrors-desc':
      return copy.sort((a, b) => b.links.length - a.links.length || a.id - b.id);
    default:
      return copy;
  }
}

export function resolveSizeMB(sizeMB: number, sizeStr: string): number {
  if (typeof sizeMB === 'number' && sizeMB > 0) return sizeMB;
  const clean = (sizeStr || '').trim().toUpperCase();
  const match = clean.match(/([\d.]+)\s*(TB|GB|MB)?/);
  if (!match) return 0;
  const val = Number(match[1]);
  if (Number.isNaN(val)) return 0;
  const unit = match[2] || 'GB';
  if (unit === 'TB') return val * 1024 * 1024;
  if (unit === 'MB') return val;
  return val * 1024;
}

export function getSizeBadgeClass(sizeMB: number, sizeStr: string): string {
  const mb = resolveSizeMB(sizeMB, sizeStr);
  // 100 GB+ : Massive AAA (Crimson Red)
  if (mb >= 102400) {
    return 'border border-red-400/50 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-[0_6px_18px_-6px_rgba(220,38,38,0.85)]';
  }
  // 50–100 GB : Heavy AAA (Orange)
  if (mb >= 51200) {
    return 'border border-[#fdba74]/50 bg-[#f97316] text-white shadow-[0_4px_12px_-4px_rgba(249,115,22,0.7)]';
  }
  // 15–50 GB : Medium-Heavy (Amber)
  if (mb >= 15360) {
    return 'border border-[#fde047]/55 bg-[#facc15] text-zinc-950 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.55)]';
  }
  // 2–15 GB : Standard (Vibrant Sky Blue)
  if (mb >= 2048) {
    return 'border border-sky-300/50 bg-sky-500 text-white shadow-[0_4px_12px_-4px_rgba(14,165,233,0.55)]';
  }
  // > 0 & < 2 GB : Compact / Fast (Vibrant Emerald)
  if (mb > 0) {
    return 'border border-emerald-300/50 bg-emerald-500 text-white shadow-[0_4px_12px_-4px_rgba(16,185,129,0.55)]';
  }
  // Unlisted / unknown size (Indigo)
  return 'border border-indigo-300/45 bg-indigo-500 text-white shadow-[0_4px_12px_-4px_rgba(99,102,241,0.5)]';
}

export function getTopGames(
  allGames: Game[],
  statsMap?: Record<number, { downloads: number; likesCount: number; ratingSum: number; ratingCount: number }>
): Game[] {
  const scored = allGames.map((g) => {
    const lower = g.title.toLowerCase();
    const st = statsMap?.[g.id];
    const avgRating = st && st.ratingCount > 0 ? st.ratingSum / st.ratingCount : 0;
    let score = g.links.length * 6;
    if (POPULAR_KEYWORDS.some((kw) => lower.includes(kw))) score += 18;
    if (g.sizeMB >= 20000) score += 5;
    if (g.build) score += 2;
    if (g.id <= 150) score += 4;
    if (st) {
      // Community downloads & engagement strongly drive Trending / Top Picks order
      score += st.downloads * 20 + st.likesCount * 6 + avgRating * 5;
    }
    return { game: g, score, downloads: st?.downloads ?? 0 };
  });
  return scored
    .sort((a, b) => b.score - a.score || b.downloads - a.downloads || a.game.id - b.game.id)
    .map((entry) => entry.game);
}

export function buildCollections(allGames: Game[]): CollectionGroup[] {
  return COLLECTION_DEFS.map((def) => {
    const matched = allGames.filter((g) => {
      const lower = g.title.toLowerCase();
      return def.keywords.some((kw) => lower.includes(kw));
    });
    const totalSizeGB = Math.round(
      matched.reduce((sum, g) => sum + g.sizeMB, 0) / 1024
    );
    return {
      ...def,
      games: matched,
      totalSizeGB,
    };
  })
    .filter((c) => c.games.length >= 2)
    .sort((a, b) => b.games.length - a.games.length);
}

export function getRelatedGames(target: Game, allGames: Game[], limit = 6): Game[] {
  const words = target.title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'edition', 'remastered', 'deluxe', 'goty', 'ultimate', 'game', 'complete'].includes(w));

  if (words.length === 0) return [];
  const primary = words[0];

  return allGames
    .filter((g) => {
      if (g.id === target.id) return false;
      const lower = g.title.toLowerCase();
      return lower.includes(primary);
    })
    .slice(0, limit);
}

const FALLBACK_GRADIENTS = [
  'from-orange-950 via-zinc-900 to-zinc-950',
  'from-amber-950 via-stone-900 to-zinc-950',
  'from-red-950 via-zinc-900 to-neutral-950',
  'from-slate-800 via-zinc-900 to-zinc-950',
  'from-stone-800 via-neutral-900 to-zinc-950',
  'from-zinc-800 via-zinc-900 to-black',
  'from-sky-950 via-slate-900 to-zinc-950',
  'from-emerald-950 via-zinc-900 to-neutral-950',
];

export function getFallbackGradient(id: number): string {
  return FALLBACK_GRADIENTS[id % FALLBACK_GRADIENTS.length];
}

export function formatNumber(num: number): string {
  return num.toLocaleString('en-US');
}

const SEARCH_ALIASES: Record<string, string[]> = {
  gta: ['grand theft auto'],
  gtav: ['grand theft auto v', 'grand theft auto 5'],
  gta5: ['grand theft auto v', 'grand theft auto 5'],
  gta6: ['grand theft auto vi', 'grand theft auto 6'],
  gta4: ['grand theft auto iv', 'grand theft auto 4'],
  gtavc: ['grand theft auto vice city'],
  gtasa: ['grand theft auto san andreas'],
  rdr: ['red dead redemption'],
  rdr2: ['red dead redemption 2'],
  cod: ['call of duty'],
  mw: ['modern warfare'],
  mw2: ['modern warfare 2', 'modern warfare ii'],
  mw3: ['modern warfare 3', 'modern warfare iii'],
  bo2: ['black ops ii', 'black ops 2'],
  bo3: ['black ops iii', 'black ops 3'],
  nfs: ['need for speed'],
  nfsmw: ['need for speed most wanted'],
  re: ['resident evil'],
  re2: ['resident evil 2'],
  re3: ['resident evil 3'],
  re4: ['resident evil 4'],
  re7: ['resident evil 7'],
  re8: ['resident evil village'],
  ac: ['assassin', 'assassins creed'],
  gow: ['god of war'],
  gowr: ['god of war ragnarok'],
  mk: ['mortal kombat'],
  mk11: ['mortal kombat 11'],
  fnaf: ['five nights at freddy'],
  tlou: ['last of us'],
  fh4: ['forza horizon 4'],
  fh5: ['forza horizon 5'],
  fh6: ['forza horizon 6'],
  fc24: ['fc 24', 'fifa 24'],
  fc25: ['fc 25', 'fifa 25'],
  ff: ['final fantasy'],
  ds: ['dark souls'],
  dmc: ['devil may cry'],
  bg3: ['baldur', 'baldurs gate'],
  pes: ['pro evolution soccer', 'efootball'],
  mgs: ['metal gear solid'],
  sw: ['star wars'],
  dbz: ['dragon ball'],
  cp2077: ['cyberpunk 2077'],
  tw3: ['witcher 3'],
  hl: ['half life'],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[b.length];
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 3) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) ni++;
  }
  return ni === needle.length;
}

/**
 * Detects frantic/gibberish typing so realtime search can pause and wait for Search / Enter.
 */
export function isErraticQuery(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  if (!clean) return false;
  if (/(.)\1{3,}/.test(clean)) return true; // e.g. "aaaaa" or "ggggg"
  const compact = clean.replace(/[^a-z]/g, '');
  if (compact.length >= 6 && !/[aeiouy]/.test(compact)) return true; // random consonant mash
  if (/^[asdfghjklqwertyuiopzxcvbnm]{12,}$/.test(compact) && !/\s/.test(clean)) return true;
  return false;
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const NUMBER_TO_ROMAN: Record<string, string> = {
  '1': 'i',
  '2': 'ii',
  '3': 'iii',
  '4': 'iv',
  '5': 'v',
  '6': 'vi',
  '7': 'vii',
  '8': 'viii',
  '9': 'ix',
  '10': 'x',
};

function preprocessSearchQuery(raw: string): string {
  return raw
    .replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] || d)
    .replace(/জিবি|জীবি|গিগাবাইট/g, ' gb ')
    .replace(/এমবি|মেগাবাইট/g, ' mb ')
    .replace(/টিবি|টেরাবাইট/g, ' tb ')
    .replace(/জিটিএ/g, ' gta ')
    .replace(/ফিফা/g, ' fifa ')
    .replace(/এনএফএস/g, ' nfs ')
    .replace(/কড/g, ' cod ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedSizeQuery {
  match: (sizeMB: number) => boolean;
  targetMB?: number;
  remainingText: string;
}

function toSizeMBValue(num: number, unitRaw: string): number {
  const unit = unitRaw.toLowerCase();
  if (unit === 'tb') return num * 1024 * 1024;
  if (unit === 'mb') return num;
  return num * 1024;
}

function buildUnitSizeMatcher(
  numStr: string,
  unitRaw: string,
  inclusiveUnderOne = false
): { match: (mb: number) => boolean; targetMB: number } {
  const num = Number(numStr);
  const unit = unitRaw.toLowerCase();
  const hasDecimal = numStr.includes('.');
  const targetMB = toSizeMBValue(num, unit);

  if (unit === 'gb') {
    if (hasDecimal) {
      const tol = 0.25 * 1024;
      return {
        match: (mb) => mb > 0 && Math.abs(mb - targetMB) <= tol,
        targetMB,
      };
    }
    if (num === 1) {
      // "1gb" / "gta 1": include compact games up to 1.99 GB (when inclusiveUnderOne, e.g. 700 MB – 1.99 GB)
      // or ~1 GB bucket (0.85 GB – 1.99 GB) for explicit "1gb"
      const low = inclusiveUnderOne ? 1 : Math.round(0.85 * 1024);
      const high = 2 * 1024;
      return {
        match: (mb) => mb >= low && mb < high,
        targetMB,
      };
    }
    const low = Math.max(1, num * 1024);
    const high = (num + 1) * 1024;
    return {
      match: (mb) => mb >= low && mb < high,
      targetMB,
    };
  }

  if (unit === 'mb') {
    const tol = hasDecimal ? 10 : Math.max(50, targetMB * 0.15);
    return {
      match: (mb) => mb > 0 && Math.abs(mb - targetMB) <= tol,
      targetMB,
    };
  }

  const tol = 0.1 * 1024 * 1024;
  return {
    match: (mb) => mb > 0 && Math.abs(mb - targetMB) <= tol,
    targetMB,
  };
}

function parseSizeSearchQuery(rawQuery: string): ParsedSizeQuery | null {
  const raw = rawQuery.trim();
  if (!raw) return null;

  // 1. Range: e.g. "2-10gb", "2 to 10 gb", "500mb - 2gb"
  const rangeMatch = raw.match(
    /(?:^|\s)(\d+(?:\.\d+)?)\s*(mb|gb|tb)?\s*(?:-|–|—|\bto\b)\s*(\d+(?:\.\d+)?)\s*(mb|gb|tb)(?=\s|$)/i
  );
  if (rangeMatch) {
    const unit2 = rangeMatch[4];
    const unit1 = rangeMatch[2] || unit2;
    const minMB = toSizeMBValue(Number(rangeMatch[1]), unit1);
    const maxMB = toSizeMBValue(Number(rangeMatch[3]), unit2);
    const lo = Math.min(minMB, maxMB);
    const hi = Math.max(minMB, maxMB);
    return {
      match: (mb) => mb > 0 && mb >= lo && mb <= hi,
      remainingText: raw.replace(rangeMatch[0], ' ').trim(),
    };
  }

  // 2. Upper bound: "<5gb", "<=5gb", "under 5gb", "below 5gb", "max 5gb"
  const maxMatch = raw.match(
    /(?:^|\s)(?:<=|<|\bunder\b|\bbelow\b|\bmax\b|\bless\s+than\b)\s*(\d+(?:\.\d+)?)\s*(mb|gb|tb)(?=\s|$)/i
  );
  if (maxMatch) {
    const limitMB = toSizeMBValue(Number(maxMatch[1]), maxMatch[2]);
    return {
      match: (mb) => mb > 0 && mb <= limitMB,
      remainingText: raw.replace(maxMatch[0], ' ').trim(),
    };
  }

  // 3. Lower bound: ">50gb", ">=50gb", "over 50gb", "above 50gb", "min 50gb", "50gb+"
  const minMatch =
    raw.match(/(?:^|\s)(?:>=|>|\bover\b|\babove\b|\bmin\b|\bmore\s+than\b)\s*(\d+(?:\.\d+)?)\s*(mb|gb|tb)(?=\s|$)/i) ||
    raw.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(mb|gb|tb)\s*\+(?=\s|$)/i);
  if (minMatch) {
    const minMB = toSizeMBValue(Number(minMatch[1]), minMatch[2]);
    return {
      match: (mb) => mb >= minMB,
      remainingText: raw.replace(minMatch[0], ' ').trim(),
    };
  }

  // 4. Exact / approximate size: "5gb", "5 gb", "5.7gb", "500mb", "425.3 mb"
  const exactMatch = raw.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(mb|gb|tb)(?=\s|$)/i);
  if (exactMatch) {
    const matcher = buildUnitSizeMatcher(exactMatch[1], exactMatch[2]);
    return {
      ...matcher,
      remainingText: raw.replace(exactMatch[0], ' ').trim(),
    };
  }

  // 5. Bare "mb" keyword -> all compact games under 1 GB
  if (/^mb$/i.test(raw)) {
    return {
      match: (mb) => mb > 0 && mb < 1024,
      remainingText: '',
    };
  }

  return null;
}

function sortByTargetSize(games: Game[], targetMB?: number): Game[] {
  if (typeof targetMB === 'number') {
    return [...games].sort(
      (a, b) =>
        Math.abs(resolveSizeMB(a.sizeMB, a.size) - targetMB) -
          Math.abs(resolveSizeMB(b.sizeMB, b.size) - targetMB) || a.id - b.id
    );
  }
  return [...games].sort(
    (a, b) =>
      resolveSizeMB(a.sizeMB, a.size) - resolveSizeMB(b.sizeMB, b.size) || a.id - b.id
  );
}

/**
 * Matches standalone numeric token in a game's title (never random ID/build digits).
 */
function matchesTitleNumberToken(title: string, numStr: string): boolean {
  const normTitle = normalizeText(title);
  const words = normTitle.split(' ').filter(Boolean);
  if (words.includes(numStr)) return true;
  const roman = NUMBER_TO_ROMAN[numStr];
  if (roman && words.includes(roman)) return true;
  return false;
}

/**
 * Zero-read in-memory typo-tolerant smart search with size filtering, Bengali digit/unit support,
 * bare-number title-first -> GB fallback, acronym expansion, and ranking.
 */
export function smartSearchGames(games: Game[], rawQuery: string): Game[] {
  const cleanedRaw = preprocessSearchQuery(rawQuery);
  if (!cleanedRaw) return [];

  const sizeQuery = parseSizeSearchQuery(cleanedRaw);

  // Explicit size query (with optional game name, e.g. "3gb", "৩ জিবি", "500mb", "gta 1gb", "gta 500mb")
  if (sizeQuery) {
    const sizedPool = games.filter((g) => sizeQuery.match(resolveSizeMB(g.sizeMB, g.size)));
    if (!sizeQuery.remainingText) {
      return sortByTargetSize(sizedPool, sizeQuery.targetMB);
    }
    return rankTextMatches(sizedPool, sizeQuery.remainingText);
  }

  // Case A: Pure bare number query (e.g. "3", "৩", "1", "8", "500", "3.5") with NO unit
  const pureNumMatch = cleanedRaw.match(/^(\d+(?:\.\d+)?)$/);
  if (pureNumMatch) {
    const numStr = pureNumMatch[1];
    const numVal = Number(numStr);
    const hasDecimal = numStr.includes('.');

    // 1. Check if any game has this exact number in its TITLE first (ignoring random ID/build)
    if (!hasDecimal && numVal > 0) {
      const titleMatches = games.filter((g) => matchesTitleNumberToken(g.title, numStr));
      if (titleMatches.length > 0) {
        return [...titleMatches].sort((a, b) => a.id - b.id);
      }
    }

    // 2. If no game matches by name, default to GB (since MB was not written)
    if (numVal > 0 && numVal <= 500) {
      const gbMatcher = buildUnitSizeMatcher(numStr, 'gb');
      const gbMatches = games.filter((g) => gbMatcher.match(resolveSizeMB(g.sizeMB, g.size)));
      if (gbMatches.length > 0) {
        return sortByTargetSize(gbMatches, gbMatcher.targetMB);
      }
      // Friendly fallback for large bare numbers (e.g. "500") where no GB game exists
      if (numVal >= 100) {
        const mbMatcher = buildUnitSizeMatcher(numStr, 'mb');
        const mbMatches = games.filter((g) => mbMatcher.match(resolveSizeMB(g.sizeMB, g.size)));
        if (mbMatches.length > 0) {
          return sortByTargetSize(mbMatches, mbMatcher.targetMB);
        }
      }
    }

    return [];
  }

  // Case B: Game name + trailing bare number (NO unit), e.g. "gta 1", "gta 5", "nfs 3", "জিটিএ ১"
  const nameAndNumMatch = cleanedRaw.match(/^(.+?)\s+(\d+(?:\.\d+)?)$/);
  if (nameAndNumMatch) {
    const namePart = nameAndNumMatch[1].trim();
    const numStr = nameAndNumMatch[2];
    const numVal = Number(numStr);

    // Only treat plausible game sizes (<= 250) as size candidates — avoids years like "Cyberpunk 2077"
    if (namePart && /[a-z]/i.test(namePart) && numVal > 0 && numVal <= 250) {
      // 1. Strict title matches for "name + number" (e.g. "gta 5" -> Grand Theft Auto V)
      const nameMatches = rankTextMatches(games, namePart);
      const strictTitleNumMatches = nameMatches.filter((g) =>
        matchesTitleNumberToken(g.title, numStr)
      );

      // 2. Games matching "name" within that GB size (default unit is GB when MB is omitted)
      const gbMatcher = buildUnitSizeMatcher(numStr, 'gb', numVal === 1);
      const sizedNameMatches = sortByTargetSize(
        nameMatches.filter((g) => gbMatcher.match(resolveSizeMB(g.sizeMB, g.size))),
        gbMatcher.targetMB
      );

      if (strictTitleNumMatches.length > 0 || sizedNameMatches.length > 0) {
        const seen = new Set<number>();
        const merged: Game[] = [];
        for (const g of [...strictTitleNumMatches, ...sizedNameMatches]) {
          if (!seen.has(g.id)) {
            seen.add(g.id);
            merged.push(g);
          }
        }
        return merged;
      }
    }
  }

  return rankTextMatches(games, cleanedRaw);
}

function rankTextMatches(games: Game[], effectiveQuery: string): Game[] {
  const normalizedQuery = normalizeText(effectiveQuery);
  if (!normalizedQuery) return games;

  const compactQuery = normalizedQuery.replace(/\s+/g, '');
  const tokens = normalizedQuery.split(' ').filter(Boolean);

  // Expand shorthand aliases (exact + prefix matches so "gt" surfaces GTA immediately)
  const expandedPhrases = new Set<string>();
  const prefixExpandedPhrases = new Set<string>();
  if (SEARCH_ALIASES[compactQuery]) {
    for (const p of SEARCH_ALIASES[compactQuery]) expandedPhrases.add(p);
  } else if (compactQuery.length >= 2) {
    for (const [alias, phrases] of Object.entries(SEARCH_ALIASES)) {
      if (alias.startsWith(compactQuery)) {
        for (const p of phrases) prefixExpandedPhrases.add(p);
      }
    }
  }
  for (const tok of tokens) {
    if (SEARCH_ALIASES[tok]) {
      for (const p of SEARCH_ALIASES[tok]) expandedPhrases.add(p);
    } else if (tok.length >= 2) {
      for (const [alias, phrases] of Object.entries(SEARCH_ALIASES)) {
        if (alias.startsWith(tok)) {
          for (const p of phrases) prefixExpandedPhrases.add(p);
        }
      }
    }
  }

  const scored: { game: Game; score: number }[] = [];

  for (const game of games) {
    const normTitle = normalizeText(game.title);
    const compactTitle = normTitle.replace(/\s+/g, '');
    const titleWords = normTitle.split(' ').filter(Boolean);
    const meta = normalizeText(`${game.size} ${game.build} ${game.id}`);

    let score = 0;

    // 1. Exact / prefix / substring matches on title
    if (normTitle === normalizedQuery) {
      score += 200;
    } else if (normTitle.startsWith(normalizedQuery)) {
      score += 120;
    } else if (normTitle.includes(normalizedQuery)) {
      score += 90;
    } else if (compactQuery.length >= 3 && compactTitle.includes(compactQuery)) {
      score += 80;
    }

    // 2. Expanded gaming alias matches (e.g. "gta5" -> "Grand Theft Auto V", "gt" -> "Grand Theft Auto")
    if (expandedPhrases.size > 0) {
      for (const phrase of expandedPhrases) {
        const np = normalizeText(phrase);
        if (normTitle.includes(np)) {
          score += 95;
          break;
        }
      }
    } else if (prefixExpandedPhrases.size > 0) {
      for (const phrase of prefixExpandedPhrases) {
        const np = normalizeText(phrase);
        if (normTitle.includes(np)) {
          score += 70;
          break;
        }
      }
    }

    // 3. Metadata match (size / build / ID)
    if (meta.includes(normalizedQuery)) {
      score += 45;
    }

    // 4. Token-by-token fuzzy & prefix scoring
    let matchedTokens = 0;
    for (const tok of tokens) {
      if (tok.length <= 1) {
        if (titleWords.some((w) => w === tok || w.startsWith(tok))) {
          matchedTokens++;
          score += 12;
        }
        continue;
      }

      if (SEARCH_ALIASES[tok]?.some((p) => normTitle.includes(normalizeText(p)))) {
        matchedTokens++;
        score += 34;
        continue;
      }

      if (titleWords.some((w) => w === tok)) {
        matchedTokens++;
        score += 32;
        continue;
      }

      if (titleWords.some((w) => w.startsWith(tok)) || meta.includes(tok)) {
        matchedTokens++;
        score += 24;
        continue;
      }

      if (normTitle.includes(tok)) {
        matchedTokens++;
        score += 18;
        continue;
      }

      // Fuzzy edit-distance tolerance for typos (1 typo for 3-5 chars, 2 typos for 6+ chars)
      const allowedDist = tok.length >= 6 ? 2 : tok.length >= 3 ? 1 : 0;
      if (allowedDist > 0) {
        let bestDist = allowedDist + 1;
        for (const w of titleWords) {
          const d = editDistance(tok, w, allowedDist);
          if (d < bestDist) bestDist = d;
          if (bestDist === 0) break;
        }
        if (bestDist <= allowedDist) {
          matchedTokens++;
          score += bestDist === 1 ? 16 : 11;
          continue;
        }
      }

      if (isOrderedSubsequence(tok, compactTitle)) {
        matchedTokens += 0.6;
        score += 7;
      }
    }

    // Require strong match coverage across multi-word queries unless full alias/substring hit
    const coverage = tokens.length > 0 ? matchedTokens / tokens.length : 0;
    if (score >= 45 || coverage >= 0.65 || (tokens.length === 1 && isOrderedSubsequence(tokens[0], compactTitle))) {
      if (coverage === 1 && tokens.length > 1) score += 22;
      scored.push({ game, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.game.id - b.game.id)
    .map((entry) => entry.game);
}
