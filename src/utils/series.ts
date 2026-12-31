import type { CollectionGroup, Game, GameDetails } from '../types/game';

export interface CuratedSeriesDef {
  id: string;
  name: string;
  keywords: string[];
  /** Exclude titles containing any of these substrings (case-insensitive) */
  exclude?: string[];
  description: string;
  /**
   * Ordered canonical match rules from earliest (#1) to latest.
   * Each entry is an array of regexes/strings — first matching rule gives the rank index.
   */
  order?: (string | RegExp)[][];
}

export const CURATED_SERIES_DEFS: CuratedSeriesDef[] = [
  {
    id: 'gta',
    name: 'Grand Theft Auto',
    keywords: ['grand theft auto', 'gta '],
    description: 'Open-world crime sagas arranged in classic release order from GTA 1 through GTA V & VI.',
    order: [
      [/\bgrand theft auto\s*(1|i)\b|\bgta\s*(1|i)\b/i],
      [/\bgrand theft auto\s*(2|ii)\b|\bgta\s*(2|ii)\b/i],
      [/\b(gta|grand theft auto)\s*(3|iii)\b(?!.*definitive)(?!.*trilogy)/i],
      [/\bvice city\b(?!.*stories)(?!.*definitive)(?!.*trilogy)/i],
      [/\bsan andreas\b(?!.*definitive)(?!.*trilogy)/i],
      [/\bliberty city stories\b/i],
      [/\bvice city stories\b/i],
      [/\b(gta|grand theft auto)\s*(4|iv)\b(?!.*episodes)(?!.*lost)(?!.*gay tony)/i],
      [/\bepisodes from liberty city\b|\blost and damned\b|\bballad of gay tony\b/i],
      [/\bchinatown wars\b/i],
      [/\b(gta|grand theft auto)\s*(5|v)\b(?!.*online)(?!.*enhanced)/i],
      [/\b(gta|grand theft auto)\s*(5|v)\b.*\benhanced\b/i],
      [/\b(gta|grand theft auto)\s*(3|iii)\b.*\bdefinitive\b/i],
      [/\bvice city\b.*\bdefinitive\b/i],
      [/\bsan andreas\b.*\bdefinitive\b/i],
      [/\btrilogy\b|\bdefinitive edition\b/i],
      [/\b(gta|grand theft auto)\s*(6|vi)\b/i],
    ],
  },
  {
    id: 'assassins-creed',
    name: "Assassin's Creed",
    keywords: ["assassin's creed", 'assassin’s creed', 'assassins creed', 'black flag resynced'],
    description: 'Historical stealth action sagas ordered chronologically by release.',
    order: [
      [/\bdirector.?s cut\b|assassin.?s creed\s*(1|i)?$/i],
      [/\bassassin.?s creed\s*(2|ii)\b(?!.*brotherhood)(?!.*revelations)/i],
      [/\bbrotherhood\b/i],
      [/\brevelations\b/i],
      [/\bassassin.?s creed\s*(3|iii)\b(?!.*liberation)(?!.*remaster)/i],
      [/\bassassin.?s creed\s*(3|iii)\b.*\bremaster/i],
      [/\bliberation\b/i],
      [/\bblack flag\b(?!.*resynced)/i],
      [/\bblack flag resynced\b/i],
      [/\bfreedom cry\b/i],
      [/\brogue\b/i],
      [/\bchronicles\b/i],
      [/\bunity\b/i],
      [/\bsyndicate\b/i],
      [/\borigins\b/i],
      [/\bodyssey\b/i],
      [/\bvalhalla\b/i],
      [/\bmirage\b/i],
      [/\bshadows\b/i],
    ],
  },
  {
    id: 'resident-evil',
    name: 'Resident Evil',
    keywords: ['resident evil'],
    description: 'Survival horror chapters, remakes, and classics in series order.',
    order: [
      [/\bresident evil\s*(0|zero)\b/i],
      [/\bresident evil\s*(1|i|hd remaster|director'?s cut)\b|\bresident evil\b(?!\s*(?:[2-9]|ii|iii|iv|v|vi|vii|viii|ix|zero|code|revelations|village|biohazard|requiem|umbrella|outbreak|resistance))/i],
      [/\bresident evil\s*(2|ii)\b/i],
      [/\bresident evil\s*(3|iii)\b/i],
      [/\bcode\s*:?\s*veronica\b/i],
      [/\brevelations\s*(1|i)?\b(?!\s*(2|ii))/i],
      [/\bresident evil\s*(4|iv)\b(?!.*remake)/i],
      [/\bresident evil\s*(4|iv)\b.*\bremake\b/i],
      [/\bresident evil\s*(5|v)\b/i],
      [/\bresident evil\s*(6|vi)\b/i],
      [/\brevelations\s*(2|ii)\b/i],
      [/\bresident evil\s*(7|vii)\b|\bbiohazard\b/i],
      [/\bvillage\b|\bresident evil\s*(8|viii)\b/i],
      [/\bresident evil\s*(9|ix)\b|\brequiem\b/i],
    ],
  },
  {
    id: 'nfs',
    name: 'Need for Speed',
    keywords: ['need for speed', 'nfs '],
    description: 'High-speed arcade racing classics ordered from Underground to Unbound.',
    order: [
      [/\bhot pursuit\s*2\b/i],
      [/\bunderground\b(?!\s*2)/i],
      [/\bunderground\s*2\b/i],
      [/\bmost wanted\b(?!.*2012)/i],
      [/\bcarbon\b/i],
      [/\bprostreet\b|\bpro street\b/i],
      [/\bundercover\b/i],
      [/\bshift\b(?!\s*2)/i],
      [/\bhot pursuit\b(?!.*remaster)/i],
      [/\bshift\s*2\b|\bunleashed\b/i],
      [/\bthe run\b/i],
      [/\bmost wanted\b.*\b2012\b/i],
      [/\brivals\b/i],
      [/\b2015\b/i],
      [/\bpayback\b/i],
      [/\bheat\b/i],
      [/\bhot pursuit\b.*\bremaster/i],
      [/\bunbound\b/i],
    ],
  },
  {
    id: 'call-of-duty',
    name: 'Call of Duty',
    keywords: ['call of duty'],
    description: 'Modern Warfare, Black Ops, and tactical shooter campaigns in order.',
    order: [
      [/\bcall of duty\s*(1|classic)?\b(?!\s*[2-9])(?!.*modern)(?!.*black)(?!.*world)(?!.*ghosts)(?!.*infinite)(?!.*advanced)(?!.*wwii)(?!.*ww2)(?!.*vanguard)(?!.*warzone)/i],
      [/\bcall of duty\s*2\b/i],
      [/\bcall of duty\s*3\b/i],
      [/\bmodern warfare\b(?!\s*(2|ii|3|iii|2019))(?!.*remaster)/i],
      [/\bworld at war\b/i],
      [/\bmodern warfare\s*(2|ii)\b(?!.*2022)/i],
      [/\bblack ops\b(?!\s*(2|ii|3|iii|4|iv|6|cold war))/i],
      [/\bmodern warfare\s*(3|iii)\b(?!.*2023)/i],
      [/\bblack ops\s*(2|ii)\b/i],
      [/\bghosts\b/i],
      [/\badvanced warfare\b/i],
      [/\bblack ops\s*(3|iii)\b/i],
      [/\binfinite warfare\b/i],
      [/\bmodern warfare\b.*\bremaster/i],
      [/\bwwii\b|\bww2\b/i],
      [/\bblack ops\s*(4|iv)\b/i],
      [/\bmodern warfare\b.*\b2019\b/i],
      [/\bcold war\b/i],
      [/\bvanguard\b/i],
      [/\bmodern warfare\s*(2|ii)\b.*\b2022\b/i],
      [/\bmodern warfare\s*(3|iii)\b.*\b2023\b/i],
      [/\bblack ops\s*6\b/i],
      [/\bblack ops\s*7\b/i],
    ],
  },
  {
    id: 'red-dead',
    name: 'Red Dead',
    keywords: ['red dead'],
    description: 'Rockstar Western epics ordered from Revolver through Redemption 2.',
    order: [
      [/\brevolver\b/i],
      [/\bredemption\b(?!\s*(2|ii))/i],
      [/\bredemption\s*(2|ii)\b/i],
    ],
  },
  {
    id: 'god-of-war',
    name: 'God of War',
    keywords: ['god of war'],
    description: 'Mythological action epics ordered from Greece to the Norse realms.',
    order: [
      [/\bgod of war\s*(1|i)?\b(?!\s*(2|ii|3|iii|2018|ragnarok|ragnarök))(?!.*ragnar)/i],
      [/\bgod of war\s*(2|ii)\b/i],
      [/\bgod of war\s*(3|iii)\b/i],
      [/\b2018\b|\bgod of war\b(?!.*ragnar)/i],
      [/\bragnar/i],
    ],
  },
  {
    id: 'batman-arkham',
    name: 'Batman Arkham',
    keywords: ['batman'],
    description: 'Gotham City action-adventure series ordered by release.',
    order: [
      [/\basylum\b/i],
      [/\bcity\b/i],
      [/\borigins\b/i],
      [/\bknight\b/i],
      [/\blego\b/i],
    ],
  },
  {
    id: 'far-cry',
    name: 'Far Cry',
    keywords: ['far cry'],
    description: 'Open-world survival shooters from the original island through Far Cry 6.',
    order: [
      [/\bfar cry\s*(1|i)?\b(?!\s*(?:[2-9]|ii|iii|iv|v|vi))(?!.*blood)(?!.*primal)(?!.*new dawn)/i],
      [/\bfar cry\s*(2|ii)\b/i],
      [/\bfar cry\s*(3|iii)\b(?!.*blood)/i],
      [/\bblood dragon\b/i],
      [/\bfar cry\s*(4|iv)\b/i],
      [/\bprimal\b/i],
      [/\bfar cry\s*(5|v)\b/i],
      [/\bnew dawn\b/i],
      [/\bfar cry\s*(6|vi)\b/i],
    ],
  },
  {
    id: 'the-witcher',
    name: 'The Witcher',
    keywords: ['the witcher', 'witcher '],
    description: 'Dark fantasy RPG trilogy ordered from the first adventure to Wild Hunt.',
    order: [
      [/\bwitcher\s*(1|i|enhanced)?\b(?!\s*(2|ii|3|iii|4|iv))(?!.*wild hunt)(?!.*assassins of kings)/i],
      [/\bwitcher\s*(2|ii)\b|\bassassins of kings\b/i],
      [/\bwitcher\s*(3|iii)\b|\bwild hunt\b/i],
      [/\bwitcher\s*(4|iv)\b/i],
    ],
  },
  {
    id: 'mafia',
    name: 'Mafia',
    keywords: ['mafia ', 'mafia:'],
    exclude: ['mafioso'],
    description: 'Classic organized-crime dramas ordered from Mafia I to The Old Country.',
    order: [
      [/\bmafia\b(?!\s*(2|ii|3|iii|old country))/i],
      [/\bmafia\s*(2|ii)\b/i],
      [/\bmafia\s*(3|iii)\b/i],
      [/\bold country\b/i],
      [/\btrilogy\b/i],
    ],
  },
  {
    id: 'watch-dogs',
    name: 'Watch Dogs',
    keywords: ['watch dogs', 'watch_dogs'],
    description: 'Open-world hacker action series ordered chronologically.',
    order: [
      [/\bwatch.?dogs\b(?!\s*(2|ii|legion))/i],
      [/\bwatch.?dogs\s*(2|ii)\b/i],
      [/\blegion\b/i],
    ],
  },
  {
    id: 'spider-man',
    name: 'Marvel’s Spider-Man',
    keywords: ['spider-man', 'spider man', 'spiderman'],
    description: 'Web-slinging action adventures ordered from Remastered through Spider-Man 2.',
    order: [
      [/\bremastered\b|\bspider.?man\b(?!\s*(2|miles|web|shattered|amazing))/i],
      [/\bmiles morales\b/i],
      [/\bspider.?man\s*2\b/i],
    ],
  },
  {
    id: 'forza',
    name: 'Forza',
    keywords: ['forza horizon', 'forza motorsport'],
    description: 'Open-world and circuit racing festivals arranged in release order.',
  },
  {
    id: 'fifa',
    name: 'FIFA & Football',
    keywords: ['fifa ', 'ea sports fc', 'efootball', 'pro evolution soccer', 'football manager', 'football life'],
    description: 'Football simulations and career titles ordered by season year.',
  },
  {
    id: 'f1',
    name: 'Formula 1',
    keywords: ['f1 20', 'f1 22', 'f1 23', 'f1 24', 'f1 25', 'f1 26', 'f1 manager'],
    description: 'Annual Formula 1 championship racing editions ordered by season.',
  },
  {
    id: 'wwe',
    name: 'WWE 2K',
    keywords: ['wwe 2k', 'wwe '],
    description: 'Pro wrestling roster editions arranged by season year.',
  },
  {
    id: 'battlefield',
    name: 'Battlefield',
    keywords: ['battlefield'],
    description: 'Large-scale warfare shooters ordered by series installment.',
    order: [
      [/\b1942\b/i],
      [/\bbad company\b(?!\s*2)/i],
      [/\bbad company\s*2\b/i],
      [/\bbattlefield\s*3\b/i],
      [/\bbattlefield\s*4\b/i],
      [/\bhardline\b/i],
      [/\bbattlefield\s*1\b/i],
      [/\bbattlefield\s*(v|5)\b/i],
      [/\b2042\b/i],
      [/\bbattlefield\s*6\b/i],
    ],
  },
  {
    id: 'hitman',
    name: 'Hitman',
    keywords: ['hitman'],
    description: 'Stealth assassination sandboxes ordered from classic contracts to World of Assassination.',
    order: [
      [/\bcodename 47\b/i],
      [/\bsilent assassin\b/i],
      [/\bcontracts\b/i],
      [/\bblood money\b/i],
      [/\babsolution\b/i],
      [/\bhitman\s*(1|2016)?\b(?!\s*(2|3|world))/i],
      [/\bhitman\s*2\b/i],
      [/\bhitman\s*3\b/i],
      [/\bworld of assassination\b/i],
    ],
  },
  {
    id: 'tomb-raider',
    name: 'Tomb Raider',
    keywords: ['tomb raider'],
    description: 'Lara Croft action-adventure epics ordered chronologically.',
    order: [
      [/\bremastered\b.*\b(1|i|iv|1-3|4-6)\b/i],
      [/\blegend\b|\banniversary\b|\bunderworld\b/i],
      [/\btomb raider\b(?!.*rise)(?!.*shadow)(?!.*remastered)(?!.*legend)(?!.*anniversary)(?!.*underworld)/i],
      [/\brise of the tomb raider\b/i],
      [/\bshadow of the tomb raider\b/i],
    ],
  },
  {
    id: 'metal-gear',
    name: 'Metal Gear',
    keywords: ['metal gear'],
    description: 'Tactical espionage stealth series arranged in release order.',
    order: [
      [/\bmetal gear solid\b(?!\s*(2|3|4|5|v|peace|ground|phantom|rising))/i],
      [/\b(2|sons of liberty)\b/i],
      [/\b(3|snake eater|delta)\b/i],
      [/\bpeace walker\b/i],
      [/\brising\b/i],
      [/\bground zeroes\b/i],
      [/\bphantom pain\b|\b(5|v)\b/i],
    ],
  },
  {
    id: 'silent-hill',
    name: 'Silent Hill',
    keywords: ['silent hill'],
    description: 'Psychological horror classics and modern remakes in series order.',
  },
  {
    id: 'devil-may-cry',
    name: 'Devil May Cry',
    keywords: ['devil may cry', 'dmc '],
    description: 'Stylish hack-and-slash action titles arranged by installment.',
  },
  {
    id: 'final-fantasy',
    name: 'Final Fantasy',
    keywords: ['final fantasy'],
    description: 'Classic pixel adventures through modern cinematic RPG epics.',
  },
  {
    id: 'dark-souls',
    name: 'Souls & FromSoftware',
    keywords: ['dark souls', 'elden ring', 'sekiro', 'nioh'],
    description: 'Challenging action RPGs ordered from Dark Souls through Elden Ring.',
    order: [
      [/\bdark souls\b(?!\s*(2|ii|3|iii))/i],
      [/\bdark souls\s*(2|ii)\b/i],
      [/\bdark souls\s*(3|iii)\b/i],
      [/\bnioh\b(?!\s*2)/i],
      [/\bsekiro\b/i],
      [/\bnioh\s*2\b/i],
      [/\belden ring\b/i],
    ],
  },
  {
    id: 'elder-scrolls',
    name: 'The Elder Scrolls',
    keywords: ['elder scrolls', 'skyrim', 'oblivion', 'morrowind'],
    description: 'Expansive open-world fantasy RPGs ordered by chapter.',
    order: [
      [/\bmorrowind\b/i],
      [/\boblivion\b/i],
      [/\bskyrim\b/i],
    ],
  },
  {
    id: 'fallout',
    name: 'Fallout',
    keywords: ['fallout'],
    description: 'Post-apocalyptic RPGs ordered from classic wastelands to Fallout 4 & 76.',
    order: [
      [/\bfallout\s*(1|classic)?\b(?!\s*(2|3|4|76|new vegas))/i],
      [/\bfallout\s*2\b/i],
      [/\bfallout\s*3\b/i],
      [/\bnew vegas\b/i],
      [/\bfallout\s*4\b/i],
      [/\bfallout\s*76\b/i],
    ],
  },
  {
    id: 'doom',
    name: 'DOOM',
    keywords: ['doom ', 'doom:'],
    exclude: ['doomsday', 'doomgiver'],
    description: 'Fast-paced demon-slaying shooters ordered by release.',
    order: [
      [/\bdoom\s*(1|1993)?\b(?!\s*(2|ii|3|64|2016|eternal|dark ages))/i],
      [/\bdoom\s*(2|ii)\b/i],
      [/\bdoom\s*64\b/i],
      [/\bdoom\s*3\b/i],
      [/\bdoom\b.*\b2016\b/i],
      [/\beternal\b/i],
      [/\bdark ages\b/i],
    ],
  },
  {
    id: 'wolfenstein',
    name: 'Wolfenstein',
    keywords: ['wolfenstein'],
    description: 'Alternate-history FPS campaigns arranged in story order.',
    order: [
      [/\breturn to castle\b/i],
      [/\bnew order\b/i],
      [/\bold blood\b/i],
      [/\bnew colossus\b/i],
      [/\byoungblood\b/i],
    ],
  },
  {
    id: 'half-life',
    name: 'Half-Life',
    keywords: ['half-life', 'half life', 'black mesa'],
    description: 'Gordon Freeman’s iconic sci-fi shooter saga in episode order.',
    order: [
      [/\bblack mesa\b|\bhalf.?life\b(?!\s*(2|alyx|blue|opposing))/i],
      [/\bopposing force\b/i],
      [/\bblue shift\b/i],
      [/\bhalf.?life\s*2\b(?!.*episode)/i],
      [/\bepisode one\b|\bepisode 1\b/i],
      [/\bepisode two\b|\bepisode 2\b/i],
      [/\balyx\b/i],
    ],
  },
  {
    id: 'portal',
    name: 'Portal',
    keywords: ['portal ', 'portal:'],
    description: 'First-person puzzle classics ordered cleanly.',
  },
  {
    id: 'counter-strike',
    name: 'Counter-Strike',
    keywords: ['counter-strike', 'counter strike'],
    description: 'Tactical FPS classics ordered from CS 1.6 to CS2.',
    order: [
      [/\b1\.6\b/i],
      [/\bcondition zero\b/i],
      [/\bsource\b/i],
      [/\bglobal offensive\b|\bcs:?go\b/i],
      [/\bcounter.?strike\s*2\b|\bcs2\b/i],
    ],
  },
  {
    id: 'crysis',
    name: 'Crysis',
    keywords: ['crysis'],
    description: 'Nanosuit sci-fi shooters ordered from Crysis 1 through 3 & Remastered.',
  },
  {
    id: 'metro',
    name: 'Metro',
    keywords: ['metro 2033', 'metro last light', 'metro: last light', 'metro exodus', 'metro redux'],
    description: 'Post-apocalyptic Moscow survival shooters ordered by chapter.',
    order: [
      [/\b2033\b/i],
      [/\blast light\b/i],
      [/\bexodus\b/i],
      [/\bredux\b/i],
    ],
  },
  {
    id: 'stalker',
    name: 'S.T.A.L.K.E.R.',
    keywords: ['s.t.a.l.k.e.r', 'stalker legends', 'stalker 2'],
    description: 'Atmospheric Zone survival shooters arranged in release order.',
    order: [
      [/\bshadow of cherno/i],
      [/\bclear sky\b/i],
      [/\bcall of pryp/i],
      [/\blegends of the zone\b/i],
      [/\bstalker\s*2\b|\bheart of chorno/i],
    ],
  },
  {
    id: 'bioshock',
    name: 'BioShock',
    keywords: ['bioshock'],
    description: 'Story-driven sci-fi shooters from Rapture to Columbia.',
    order: [
      [/\bbioshock\b(?!\s*(2|infinite|collection))/i],
      [/\bbioshock\s*2\b/i],
      [/\binfinite\b/i],
      [/\bcollection\b/i],
    ],
  },
  {
    id: 'borderlands',
    name: 'Borderlands',
    keywords: ['borderlands'],
    description: 'Cell-shaded looter-shooters ordered by mainline installment.',
    order: [
      [/\bborderlands\b(?!\s*(2|3|4|pre-sequel|tales))/i],
      [/\bborderlands\s*2\b/i],
      [/\bpre-sequel\b/i],
      [/\btales\b/i],
      [/\bborderlands\s*3\b/i],
      [/\bborderlands\s*4\b/i],
    ],
  },
  {
    id: 'dead-space',
    name: 'Dead Space',
    keywords: ['dead space'],
    description: 'Sci-fi survival horror trilogy and remake arranged in order.',
  },
  {
    id: 'dying-light',
    name: 'Dying Light',
    keywords: ['dying light'],
    description: 'Parkour zombie survival titles ordered by release.',
    order: [
      [/\bdying light\b(?!\s*(2|the beast))/i],
      [/\bdying light\s*2\b|\bstay human\b/i],
      [/\bthe beast\b/i],
    ],
  },
  {
    id: 'outlast',
    name: 'Outlast',
    keywords: ['outlast'],
    description: 'First-person psychological horror series in order.',
    order: [
      [/\boutlast\b(?!\s*(2|trials))/i],
      [/\boutlast\s*2\b/i],
      [/\btrials\b/i],
    ],
  },
  {
    id: 'alan-wake',
    name: 'Alan Wake',
    keywords: ['alan wake'],
    description: 'Supernatural thriller series arranged from original to Alan Wake 2.',
    order: [
      [/\bamerican nightmare\b/i],
      [/\balan wake\b(?!\s*(2|american))/i],
      [/\balan wake\s*2\b/i],
    ],
  },
  {
    id: 'max-payne',
    name: 'Max Payne',
    keywords: ['max payne'],
    description: 'Noir bullet-time action trilogy arranged in exact order.',
  },
  {
    id: 'saints-row',
    name: 'Saints Row',
    keywords: ['saints row'],
    description: 'Over-the-top open-world crime games ordered from Saints Row 2 onward.',
  },
  {
    id: 'just-cause',
    name: 'Just Cause',
    keywords: ['just cause'],
    description: 'Explosive open-world sandbox series arranged by installment.',
  },
  {
    id: 'prince-of-persia',
    name: 'Prince of Persia',
    keywords: ['prince of persia'],
    description: 'Acrobatic action-adventure classics ordered by release.',
  },
  {
    id: 'horizon',
    name: 'Horizon',
    keywords: ['horizon zero dawn', 'horizon forbidden west'],
    description: 'Open-world machine-hunting epics ordered chronologically.',
    order: [
      [/\bzero dawn\b/i],
      [/\bforbidden west\b/i],
    ],
  },
  {
    id: 'the-last-of-us',
    name: 'The Last of Us',
    keywords: ['the last of us', 'last of us'],
    description: 'Narrative survival adventures ordered from Part I to Part II.',
    order: [
      [/\bpart\s*(i|1)\b/i],
      [/\bpart\s*(ii|2)\b/i],
    ],
  },
  {
    id: 'subnautica',
    name: 'Subnautica',
    keywords: ['subnautica'],
    description: 'Oceanic survival adventures ordered by release.',
    order: [
      [/\bsubnautica\b(?!.*below zero)(?!.*2)/i],
      [/\bbelow zero\b/i],
      [/\bsubnautica\s*2\b/i],
    ],
  },
  {
    id: 'little-nightmares',
    name: 'Little Nightmares',
    keywords: ['little nightmares'],
    description: 'Atmospheric puzzle-platform horror chapters ordered cleanly.',
  },
  {
    id: 'life-is-strange',
    name: 'Life is Strange',
    keywords: ['life is strange'],
    description: 'Episodic narrative adventures arranged by season.',
    order: [
      [/\bbefore the storm\b/i],
      [/\blife is strange\b(?!\s*(2|true|double|before))/i],
      [/\blife is strange\s*2\b/i],
      [/\btrue colors\b/i],
      [/\bdouble exposure\b/i],
    ],
  },
  {
    id: 'mortal-kombat',
    name: 'Mortal Kombat',
    keywords: ['mortal kombat'],
    description: 'Arcade fighting editions and story collections in series order.',
    order: [
      [/\bmortal kombat\s*(9|komplete)\b/i],
      [/\bmortal kombat\s*(x|xl)\b/i],
      [/\bmortal kombat\s*11\b/i],
      [/\bmortal kombat\s*1\b/i],
    ],
  },
  {
    id: 'tekken',
    name: 'Tekken',
    keywords: ['tekken'],
    description: 'King of Iron Fist fighting tournaments ordered by number.',
  },
  {
    id: 'street-fighter',
    name: 'Street Fighter',
    keywords: ['street fighter'],
    description: 'Iconic fighting series ordered cleanly by installment.',
  },
  {
    id: 'yakuza',
    name: 'Yakuza',
    keywords: ['yakuza'],
    description: 'Kamurocho beat-em-up dramas and RPG entries ordered by story number.',
    order: [
      [/\byakuza\s*0\b/i],
      [/\bkiwami\b(?!\s*2)/i],
      [/\bkiwami\s*2\b/i],
      [/\byakuza\s*3\b/i],
      [/\byakuza\s*4\b/i],
      [/\byakuza\s*5\b/i],
      [/\byakuza\s*6\b/i],
      [/\blike a dragon\b/i],
    ],
  },
  {
    id: 'fnaf',
    name: "Five Nights at Freddy's",
    keywords: ['five nights at freddy'],
    description: 'Complete horror series including Help Wanted and Security Breach.',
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
    keywords: ['sonic '],
    description: 'High-velocity platformers, racers, and remastered classics.',
  },
  {
    id: 'stronghold',
    name: 'Stronghold',
    keywords: ['stronghold'],
    description: 'Medieval castle-building and real-time siege strategy series.',
  },
  {
    id: 'star-wars',
    name: 'Star Wars',
    keywords: ['star wars'],
    exclude: ['lego '],
    description: 'Galactic action, RPG, and strategy adventures.',
  },
  {
    id: 'dragon-ball',
    name: 'Dragon Ball',
    keywords: ['dragon ball'],
    description: 'High-energy anime fighting and action RPG entries.',
  },
  {
    id: 'naruto',
    name: 'Naruto',
    keywords: ['naruto'],
    description: 'Shinobi fighting storms and ninja action entries.',
  },
  {
    id: 'left-4-dead',
    name: 'Left 4 Dead',
    keywords: ['left 4 dead'],
    description: 'Co-op zombie survival classics ordered by installment.',
  },
];

const ROMAN_MAP: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
  xi: 11,
  xii: 12,
  xiii: 13,
  xiv: 14,
  xv: 15,
};

const GENERIC_SINGLE_ROOTS = new Set([
  'the', 'a', 'an', 'my', 'our', 'new', 'old', 'super', 'mega', 'ultra', 'pro', 'mini',
  'dark', 'black', 'white', 'red', 'blue', 'green', 'gold', 'golden', 'silver', 'blood',
  'dead', 'death', 'evil', 'hell', 'war', 'world', 'last', 'lost', 'first', 'final',
  'star', 'space', 'cyber', 'neon', 'night', 'shadow', 'ghost', 'iron', 'steel', 'fire',
  'ice', 'sky', 'sun', 'moon', 'time', 'life', 'love', 'city', 'street', 'home', 'house',
  'project', 'simulator', 'tycoon', 'craft', 'quest', 'hero', 'heroes', 'king', 'kings',
  'rise', 'fall', 'call', 'age', 'day', 'days', 'one', 'two', 'three', 'all', 'big',
  'little', 'crazy', 'wild', 'fast', 'real', 'true', 'total', 'zero', 'deep', 'high',
  'low', 'hard', 'easy', 'good', 'bad', 'free', 'open', 'full', 'ultimate', 'extreme',
  'magic', 'mystic', 'secret', 'hidden', 'ancient', 'future', 'modern', 'classic',
]);

function stripEditionNoise(title: string): string {
  return title
    .replace(/\((?:\d{4}|repack|pc|fitgirl|dodi|elamigos|codex|goty|remastered|definitive|enhanced)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(
      /\b(?:definitive|remastered|remaster|enhanced|deluxe|ultimate|complete|goty|game of the year|gold|special|anniversary|director'?s?\s*cut|collector'?s?|standard|extended|redux|edition|collection|bundle|repack|build\s*[\d.]+|v\d+(?:\.\d+)*|update\s*[\d.]+|all\s*dlcs?|incl\.?\s*dlcs?)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a clean dynamic franchise key for non-curated series so games like
 * "Subnautica" + "Subnautica: Below Zero", "Hades" + "Hades II", "Hollow Knight" + "Hollow Knight: Silksong",
 * "Kingdom Come: Deliverance" + "Kingdom Come: Deliverance II", etc. automatically group together!
 */
function extractDynamicSeriesRoot(title: string): { key: string; display: string } | null {
  const cleaned = stripEditionNoise(title)
    .replace(/[’'`]/g, "'")
    .trim();
  if (!cleaned) return null;

  // 1. Subtitle split on colon or spaced dash: "Franchise: Subtitle" / "Franchise - Subtitle"
  const splitMatch = cleaned.match(/^(.+?)(?:\s*:\s*|\s+[–—-]\s+)(.+)$/);
  let candidate = splitMatch ? splitMatch[1].trim() : cleaned;

  // 2. Strip trailing season/part/episode/chapter/vol or trailing number/Roman numeral
  candidate = candidate
    .replace(/\s+\b(?:season|part|episode|ep|chapter|ch|vol|volume|book|act)\s*(?:\d+|[ivx]+)\s*$/i, '')
    .replace(/\s+(?:20\d{2}|19\d{2})\s*$/, '')
    .replace(/\s+(?:\d{1,2}|i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\s*$/i, '')
    .replace(/[\s:–—-]+$/, '')
    .trim();

  if (candidate.length < 4) return null;

  const words = candidate.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 5) return null;

  const key = candidate.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  if (key.length < 4) return null;

  // Single-word dynamic series roots must not be generic words like "Dark", "Dead", "Project", "Super"
  if (words.length === 1 && GENERIC_SINGLE_ROOTS.has(key)) return null;

  // Require at least 2 chars per word on multi-word roots if leading word is "the"
  if (words.length === 2 && words[0].toLowerCase() === 'the' && GENERIC_SINGLE_ROOTS.has(words[1].toLowerCase())) {
    return null;
  }

  return { key, display: candidate };
}

function extractReleaseYear(game: Game, detailsMap?: Record<number, GameDetails>): number | null {
  const fromDetails = detailsMap?.[game.id]?.releaseYear;
  if (fromDetails) {
    const m = String(fromDetails).match(/\b(19[89]\d|20[0-3]\d)\b/);
    if (m) return Number(m[1]);
  }
  const fromTitle = game.title.match(/\b(19[9]\d|20[0-3]\d)\b/);
  if (fromTitle) return Number(fromTitle[1]);
  return null;
}

function extractInstallmentNumber(title: string): number | null {
  const clean = stripEditionNoise(title)
    .replace(/\b(19\d{2}|20\d{2})\b/g, ' ') // Avoid treating years as part numbers
    .trim();

  // Explicit Season / Part / Episode / Chapter / Volume marker
  const explicit = clean.match(
    /\b(?:season|part|episode|ep|chapter|ch|vol|volume|book)\s*(\d{1,2}|[ivx]{1,4})\b/i
  );
  if (explicit) {
    const token = explicit[1].toLowerCase();
    if (/^\d+$/.test(token)) return Number(token);
    if (ROMAN_MAP[token] !== undefined) return ROMAN_MAP[token];
  }

  // Standalone Roman numeral (prefer II..XV, or I after title)
  const romanMatch = clean.match(/(?:^|\s|:|-)(xv|xiv|xiii|xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii)(?=\s|$|:|-)/i);
  if (romanMatch) {
    return ROMAN_MAP[romanMatch[1].toLowerCase()] ?? null;
  }

  // Trailing or colon-preceding Arabic number (e.g. "Crysis 2", "Portal 2", "Red Dead Redemption 2")
  const numMatch = clean.match(/(?:\s|:|-)(\d{1,2})(?=\s|$|:|-)/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 0 && n <= 30) return n;
  }

  // Trailing "I" (avoid pronouns by checking end of title or before colon)
  if (/\s+i$/i.test(clean)) return 1;

  return null;
}

function isBundleTitle(title: string): boolean {
  return /\b(trilogy|collection|anthology|complete series|master collection|legacy collection|quadrilogy|saga bundle)\b/i.test(
    title
  );
}

/**
 * Automatically sorts all games within a series/franchise in clean serial/chronological order.
 */
export function sortSeriesGames(
  games: Game[],
  seriesId?: string,
  detailsMap?: Record<number, GameDetails>
): Game[] {
  const def = seriesId ? CURATED_SERIES_DEFS.find((d) => d.id === seriesId) : undefined;
  const orderRules = def?.order;

  const getCuratedRank = (title: string): number | null => {
    if (!orderRules) return null;
    const normalized = title.replace(/[’'`]/g, "'");
    for (let idx = 0; idx < orderRules.length; idx++) {
      const patterns = orderRules[idx];
      if (
        patterns.some((pat) =>
          typeof pat === 'string'
            ? normalized.toLowerCase().includes(pat.toLowerCase())
            : pat.test(normalized)
        )
      ) {
        return idx;
      }
    }
    return null;
  };

  return [...games].sort((a, b) => {
    // 1. Curated canonical franchise order (e.g. GTA 1 -> 2 -> III -> Vice City -> San Andreas -> IV -> V -> VI)
    const rankA = getCuratedRank(a.title);
    const rankB = getCuratedRank(b.title);
    if (rankA !== null || rankB !== null) {
      if (rankA !== null && rankB !== null && rankA !== rankB) return rankA - rankB;
      if (rankA !== null && rankB === null) return -1;
      if (rankA === null && rankB !== null) return 1;
    }

    // 2. Keep multi-game bundle/trilogy entries cleanly after standalone parts
    const bundleA = isBundleTitle(a.title) ? 1 : 0;
    const bundleB = isBundleTitle(b.title) ? 1 : 0;
    if (bundleA !== bundleB) return bundleA - bundleB;

    // 3. Explicit year for sports/annual titles (FIFA, F1, WWE, Football Manager) or dated games
    const yearA = extractReleaseYear(a, detailsMap);
    const yearB = extractReleaseYear(b, detailsMap);
    const isAnnual = seriesId === 'fifa' || seriesId === 'f1' || seriesId === 'wwe' || seriesId === 'forza';
    if (isAnnual && yearA !== null && yearB !== null && yearA !== yearB) {
      return yearA - yearB;
    }

    // 4. Installment number (0, 1, 2, 3, II, III, IV, V, Part 1, Season 2, Chapter 3...)
    const numA = extractInstallmentNumber(a.title);
    const numB = extractInstallmentNumber(b.title);
    if (numA !== null || numB !== null) {
      // Original title without a number (e.g. "Alan Wake") normally comes before "Alan Wake 2"
      const effectiveA = numA ?? 1;
      const effectiveB = numB ?? 1;
      if (effectiveA !== effectiveB) return effectiveA - effectiveB;
      if (numA === null && numB !== null) return -1;
      if (numA !== null && numB === null) return 1;
    }

    // 5. General release year fallback
    if (yearA !== null && yearB !== null && yearA !== yearB) {
      return yearA - yearB;
    }

    // 6. Shorter base title first (e.g. "Hollow Knight" before "Hollow Knight: Silksong"), then alphabetical
    const cleanA = stripEditionNoise(a.title).toLowerCase();
    const cleanB = stripEditionNoise(b.title).toLowerCase();
    if (cleanA !== cleanB) return cleanA.localeCompare(cleanB);
    return a.id - b.id;
  });
}

function matchesCuratedDef(title: string, def: CuratedSeriesDef): boolean {
  const lower = title.toLowerCase();
  if (def.exclude && def.exclude.some((ex) => lower.includes(ex))) return false;
  return def.keywords.some((kw) => lower.includes(kw));
}

function sumSizeGB(games: Game[]): number {
  return Math.round(games.reduce((sum, g) => sum + (g.sizeMB || 0), 0) / 1024);
}

/**
 * Automatically groups ALL series/franchises across the catalogue:
 * 1) Curated major franchises (GTA, AC, RE, COD, NFS, Red Dead, God of War, etc.)
 * 2) Dynamic auto-detected series for any other 2+ games sharing a franchise root
 * Every collection's `games` array is guaranteed to be sorted in clean serial order!
 */
export function buildAllCollections(
  allGames: Game[],
  detailsMap?: Record<number, GameDetails>
): CollectionGroup[] {
  const assignedGameIds = new Set<number>();
  const result: CollectionGroup[] = [];

  // Phase 1: Curated franchises
  for (const def of CURATED_SERIES_DEFS) {
    const matched = allGames.filter(
      (g) => !assignedGameIds.has(g.id) && matchesCuratedDef(g.title, def)
    );
    if (matched.length >= 2) {
      const sorted = sortSeriesGames(matched, def.id, detailsMap);
      sorted.forEach((g) => assignedGameIds.add(g.id));
      result.push({
        id: def.id,
        name: def.name,
        keywords: def.keywords,
        description: def.description,
        games: sorted,
        totalSizeGB: sumSizeGB(sorted),
      });
    }
  }

  // Phase 2: Dynamic auto-detection for any remaining same-series / same-season games
  const dynamicBuckets = new Map<string, { display: string; games: Game[] }>();
  for (const g of allGames) {
    if (assignedGameIds.has(g.id)) continue;
    const root = extractDynamicSeriesRoot(g.title);
    if (!root) continue;
    const existing = dynamicBuckets.get(root.key);
    if (existing) {
      existing.games.push(g);
      // Prefer title-cased shorter root display name
      if (root.display.length < existing.display.length) {
        existing.display = root.display;
      }
    } else {
      dynamicBuckets.set(root.key, { display: root.display, games: [g] });
    }
  }

  for (const [key, bucket] of dynamicBuckets.entries()) {
    if (bucket.games.length < 2) continue;
    const sorted = sortSeriesGames(bucket.games, undefined, detailsMap);
    const slugId = `auto-${key.replace(/\s+/g, '-')}`;
    result.push({
      id: slugId,
      name: bucket.display,
      keywords: [key],
      description: `Complete ${bucket.display} series automatically grouped and ordered by installment.`,
      games: sorted,
      totalSizeGB: sumSizeGB(sorted),
    });
  }

  // Sort curated/larger series first so GTA, AC, RE, COD, NFS sit prominently in Collections
  return result.sort((a, b) => {
    const aAuto = a.id.startsWith('auto-') ? 1 : 0;
    const bAuto = b.id.startsWith('auto-') ? 1 : 0;
    if (b.games.length !== a.games.length) return b.games.length - a.games.length;
    if (aAuto !== bAuto) return aAuto - bAuto;
    return a.name.localeCompare(b.name);
  });
}

export function findSeriesForGame(
  game: Game,
  collections: CollectionGroup[]
): { collection: CollectionGroup; index: number } | null {
  for (const col of collections) {
    const idx = col.games.findIndex((g) => g.id === game.id);
    if (idx !== -1) {
      return { collection: col, index: idx };
    }
  }
  return null;
}

export type CatalogDisplayItem =
  | { type: 'game'; key: string; game: Game; imageUrl: string }
  | { type: 'series'; key: string; collection: CollectionGroup; imageUrl: string };

/**
 * Collapses every series with 2+ games present in `games` into a single stacked Series Card,
 * positioned at the first appearance of that series in the list.
 * Singletons remain normal individual GameCards.
 */
export function buildCatalogDisplayItems(
  games: Game[],
  collections: CollectionGroup[]
): CatalogDisplayItem[] {
  const gameToCollection = new Map<number, CollectionGroup>();
  for (const col of collections) {
    for (const g of col.games) {
      gameToCollection.set(g.id, col);
    }
  }

  // Count how many games from each collection are actually present in `games`
  const presentCounts = new Map<string, number>();
  for (const g of games) {
    const col = gameToCollection.get(g.id);
    if (col) {
      presentCounts.set(col.id, (presentCounts.get(col.id) ?? 0) + 1);
    }
  }

  const emittedSeries = new Set<string>();
  const items: CatalogDisplayItem[] = [];

  for (const g of games) {
    const col = gameToCollection.get(g.id);
    if (col && (presentCounts.get(col.id) ?? 0) >= 2) {
      if (emittedSeries.has(col.id)) continue;
      emittedSeries.add(col.id);
      const cover = col.games.find((x) => x.imageUrl)?.imageUrl || g.imageUrl || '';
      items.push({
        type: 'series',
        key: `series:${col.id}`,
        collection: col,
        imageUrl: cover,
      });
    } else {
      items.push({
        type: 'game',
        key: `game:${g.id}`,
        game: g,
        imageUrl: g.imageUrl || '',
      });
    }
  }

  return items;
}
