import type { Game, GameDetails, SystemSpecs } from '../types/game';

interface FranchiseRule {
  match: string[];
  genre: string;
  developer: string;
  publisher: string;
  mode: string;
  summary: (title: string) => string;
  highlights: string[];
}

const FRANCHISE_RULES: FranchiseRule[] = [
  {
    match: ['s.t.a.l.k.e.r', 'stalker legends'],
    genre: 'Survival FPS / Open World',
    developer: 'GSC Game World',
    publisher: 'GSC Game World',
    mode: 'Single-player',
    summary: (t) =>
      `${t} drops you into the atmospheric Chornobyl Exclusion Zone—a dangerous open environment shaped by deadly anomalies, rival factions, mutated creatures, and scarce resources. Balance careful tactical firefights with exploration, weapon maintenance, and artifact hunting as you uncover secrets buried deep inside the Zone.`,
    highlights: [
      'Dynamic open-zone survival with factions, anomalies, and dynamic weather',
      'Tactical first-person gunplay featuring ballistics, durability, and upgrades',
      'Artifact hunting and radiation management across eerie industrial landmarks',
      'Branching encounters shaped by choices and faction alliances',
    ],
  },
  {
    match: ['grand theft auto', 'gta '],
    genre: 'Open-World Action-Adventure',
    developer: 'Rockstar North',
    publisher: 'Rockstar Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} delivers a sprawling open-world crime drama packed with cinematic story missions, high-speed pursuits, memorable characters, and total freedom to explore living cities and surrounding countryside. Drive, fly, customize gear, and take on side activities at your own pace.`,
    highlights: [
      'Expansive open-world city with rich environmental detail and traffic AI',
      'Cinematic story campaign blending action, heists, and satire',
      'Wide roster of land, sea, and air vehicles with arcade-sim handling',
      'Dozens of side missions, collectibles, and free-roam activities',
    ],
  },
  {
    match: ['red dead'],
    genre: 'Western Action-Adventure',
    developer: 'Rockstar Games',
    publisher: 'Rockstar Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} immerses you in the twilight era of the American frontier. Ride across vast deserts, snowy peaks, and bustling frontier towns while balancing an unforgettable narrative, realistic hunting and survival loops, horseback combat, and morally complex encounters.`,
    highlights: [
      'Expansive handcrafted frontier with dynamic ecosystems and weather',
      'Deep cinematic storytelling with unforgettable outlaw characters',
      'Classic Dead Eye gunplay, horseback riding, and camp management',
      'Rich world interactions, bounties, crafting, and exploration',
    ],
  },
  {
    match: ['resident evil'],
    genre: 'Survival Horror',
    developer: 'Capcom',
    publisher: 'Capcom',
    mode: 'Single-player',
    summary: (t) =>
      `${t} blends tense resource management, atmospheric exploration, and visceral survival horror combat. Navigate claustrophobic corridors and haunted locations, solve intricate environmental puzzles, manage scarce ammunition, and confront relentless biological threats.`,
    highlights: [
      'High-tension survival horror atmosphere with detailed lighting and audio',
      'Resource management, weapon upgrades, and tactical combat choices',
      'Interconnected level design filled with keys, locks, and puzzles',
      'Replayable campaign with unlockable modes and challenge ratings',
    ],
  },
  {
    match: ['call of duty'],
    genre: 'First-Person Shooter',
    developer: 'Activision Studios',
    publisher: 'Activision',
    mode: 'Single-player / Multiplayer',
    summary: (t) =>
      `${t} brings blockbuster military shooter action with tight, responsive gunplay, explosive scripted set pieces, and cinematic campaign missions spanning global conflict zones. Customize loadouts and experience fast-paced tactical firefights built for high framerates.`,
    highlights: [
      'Tight, responsive 60+ FPS gunplay and authentic weapon handling',
      'Cinematic campaign packed with high-stakes set-piece missions',
      'Tactical loadout customization with attachments and tactical gear',
      'Immersive battlefield sound design and dynamic visual effects',
    ],
  },
  {
    match: ['assassin’s creed', "assassin's creed", 'assassins creed'],
    genre: 'Action RPG / Stealth',
    developer: 'Ubisoft',
    publisher: 'Ubisoft',
    mode: 'Single-player',
    summary: (t) =>
      `${t} invites you to explore a richly recreated historical world as a master assassin. Combine agile parkour traversal, social stealth, tactical tools, and fluid melee combat while unraveling ancient conspiracies across bustling cities and wild frontiers.`,
    highlights: [
      'Expansive historical setting recreated with architectural fidelity',
      'Fluid parkour traversal across rooftops, cliffs, and crowded streets',
      'Flexible stealth assassinations and visceral melee combat systems',
      'Deep progression with gear upgrades, skills, and side contracts',
    ],
  },
  {
    match: ['need for speed', 'nfs'],
    genre: 'Arcade Street Racing',
    developer: 'Electronic Arts',
    publisher: 'Electronic Arts',
    mode: 'Single-player',
    summary: (t) =>
      `${t} puts you behind the wheel of licensed exotic and tuner cars for high-speed street racing, intense drifts, and adrenaline-fueled police pursuits. Tune performance parts, customize your ride’s appearance, and dominate rivals across sprawling urban highways.`,
    highlights: [
      'Licensed supercars, muscle icons, and classic street tuners',
      'Deep visual and performance customization for engine, handling, and aero',
      'High-speed arcade drift physics and nitro boost mechanics',
      'Intense street events and escalating police pursuit chases',
    ],
  },
  {
    match: ['elden ring', 'dark souls', 'sekiro', 'nioh'],
    genre: 'Action RPG / Soulslike',
    developer: 'FromSoftware / Team Ninja',
    publisher: 'Bandai Namco / Koei Tecmo',
    mode: 'Single-player',
    summary: (t) =>
      `${t} delivers demanding, deeply rewarding action-RPG combat set inside a dark, atmospheric fantasy realm. Learn enemy patterns, master precise dodging and parrying, experiment with diverse builds and weapons, and overcome monumental boss encounters.`,
    highlights: [
      'Precision stamina-based melee combat with deep risk-reward timing',
      'Intricate interconnected world packed with hidden lore and shortcuts',
      'Memorable multi-phase boss battles requiring pattern mastery',
      'Flexible character builds spanning weapons, spells, and talismans',
    ],
  },
  {
    match: ['fifa', 'efootball', 'pro evolution', 'football manager', 'football life'],
    genre: 'Sports / Football',
    developer: 'EA Sports / Konami',
    publisher: 'EA Sports / Konami',
    mode: 'Single-player / Local & Online',
    summary: (t) =>
      `${t} delivers authentic pitch-side football action with licensed clubs, realistic player animations, tactical formations, and responsive ball physics. Lead your favourite squad through full league seasons, cup tournaments, and intense matchday showdowns.`,
    highlights: [
      'Fluid ball physics, player momentum, and authentic stadium atmosphere',
      'Deep squad tactics, custom formations, and transfer management',
      'Multiple modes including Career, Tournaments, and Exhibition matches',
      'Controller-friendly controls tuned for responsive passing and shooting',
    ],
  },
  {
    match: ['f1 20', 'f1 22', 'motogp', 'forza', 'assetto', 'beamng', 'euro truck', 'carx', 'the crew'],
    genre: 'Racing / Driving Simulation',
    developer: 'Racing Simulation Studio',
    publisher: 'PC Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} delivers immersive driving mechanics, finely modeled vehicles, and varied tracks or open roads built for both casual racers and sim enthusiasts. Dial in tuning setups, race through changing weather conditions, and shave milliseconds off every lap.`,
    highlights: [
      'Responsive handling model supporting keyboard, controller, and wheels',
      'Detailed vehicle interiors, audio synthesis, and tire physics',
      'Dynamic time-of-day and weather conditions impacting grip',
      'Progressive career modes, time trials, and custom events',
    ],
  },
  {
    match: ['cyberpunk'],
    genre: 'Open-World Action RPG',
    developer: 'CD PROJEKT RED',
    publisher: 'CD PROJEKT RED',
    mode: 'Single-player',
    summary: (t) =>
      `${t} plunges you into a neon-soaked megacity ruled by megacorporations and cybernetic ambition. Craft a unique mercenary build mixing gunplay, hacking, stealth, and blades while navigating branching story quests packed with consequential choices.`,
    highlights: [
      'Dense vertical megacity with distinct districts and dynamic crowds',
      'Flexible RPG builds supporting netrunning, stealth, and heavy combat',
      'Richly acted branching narrative with multiple endings',
      'Deep cyberware customization, weapons, and vehicles',
    ],
  },
  {
    match: ['the witcher'],
    genre: 'Open-World Fantasy RPG',
    developer: 'CD PROJEKT RED',
    publisher: 'CD PROJEKT RED',
    mode: 'Single-player',
    summary: (t) =>
      `${t} follows professional monster hunter Geralt of Rivia across a war-torn dark fantasy realm. Track formidable beasts, brew alchemical potions, wield signs and silver steel, and make morally grey choices whose consequences ripple across kingdoms.`,
    highlights: [
      'Story-driven open world with handcrafted side quests and contracts',
      'Tactical monster hunting using alchemy, oils, bombs, and magic signs',
      'Deep branching dialogue shaping characters and endings',
      'Rich medieval fantasy soundtrack and atmospheric landscapes',
    ],
  },
  {
    match: ['god of war'],
    genre: 'Action-Adventure',
    developer: 'Santa Monica Studio',
    publisher: 'PlayStation PC LLC',
    mode: 'Single-player',
    summary: (t) =>
      `${t} delivers visceral mythological combat and an emotional, cinematic journey. Master brutal close-quarters weapon combos, unleash runic abilities, solve ancient environmental puzzles, and battle towering gods and monsters across breathtaking realms.`,
    highlights: [
      'Impactful, fluid melee combat with upgradeable weapons and runic attacks',
      'One-shot cinematic camera storytelling with unforgettable characters',
      'Detailed mythological realms full of secrets, puzzles, and challenges',
      'PC visual enhancements including high framerates and ultrawide support',
    ],
  },
  {
    match: ['batman'],
    genre: 'Action-Adventure / Stealth',
    developer: 'Rocksteady Studios',
    publisher: 'Warner Bros. Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} puts you under the cowl of the Dark Knight across Gotham City’s crime-ridden streets and fortified landmarks. Chain seamless FreeFlow counters, stalk armed foes from the shadows with gadgets, and confront iconic DC supervillains.`,
    highlights: [
      'Signature FreeFlow melee combat with fluid counters and takedowns',
      'Predator stealth arenas utilizing grapple, glides, and tactical gadgets',
      'Atmospheric Gotham environments packed with Riddler secrets and lore',
      'Memorable encounters against iconic villains and detective sequences',
    ],
  },
  {
    match: ['far cry'],
    genre: 'Open-World FPS',
    developer: 'Ubisoft Montreal',
    publisher: 'Ubisoft',
    mode: 'Single-player',
    summary: (t) =>
      `${t} drops you into an untamed open-world playground dominated by ruthless factions. Liberate outposts your way—using long-range stealth, explosives, wildlife, or heavy vehicles—while crafting gear and toppling a charismatic antagonist.`,
    highlights: [
      'Sandbox open-world combat supporting stealth or chaotic assaults',
      'Extensive arsenal of customizable rifles, bows, and heavy weapons',
      'Dynamic wildlife, vehicles, and vertical outpost encounters',
      'High-stakes narrative anchored by memorable villains',
    ],
  },
  {
    match: ['final fantasy'],
    genre: 'Role-Playing Game (RPG)',
    developer: 'Square Enix',
    publisher: 'Square Enix',
    mode: 'Single-player',
    summary: (t) =>
      `${t} weaves an unforgettable fantasy adventure driven by memorable party members, sweeping musical scores, and strategic combat. Explore vibrant worlds, upgrade weapons and abilities, summon legendary guardians, and shape the fate of an entire realm.`,
    highlights: [
      'Epic character-driven storyline with cinematic presentation',
      'Deep party progression, equipment crafting, and magic systems',
      'Iconic soundtrack blending orchestral themes and dramatic battle cues',
      'Extensive side quests, optional superbosses, and exploration secrets',
    ],
  },
  {
    match: ['five nights at freddy', 'outlast', 'silent hill', 'phasmophobia', 'granny', 'visage', 'madison', 'amnesia', 'little nightmares'],
    genre: 'Psychological & Survival Horror',
    developer: 'Horror Game Studio',
    publisher: 'PC Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} tests your nerves with eerie sound design, oppressive lighting, and relentless suspense. Stay alert, observe environmental clues, manage limited light or escape routes, and uncover the disturbing truth while evading terrifying threats.`,
    highlights: [
      'Atmospheric audio-visual design built for maximum suspense',
      'Tense stealth, evasion, and survival mechanics under constant pressure',
      'Environmental storytelling and unsettling mystery clues',
      'Short-session tension ideal for headphones and dark-room play',
    ],
  },
  {
    match: ['wwe 2k', 'tekken', 'mortal kombat', 'street fighter', 'injustice'],
    genre: 'Fighting / Arena Combat',
    developer: 'Fighting Game Studio',
    publisher: 'PC Games',
    mode: 'Single-player / Local Multiplayer',
    summary: (t) =>
      `${t} brings high-impact arena combat packed with signature finishers, responsive combo chains, and a diverse roster of fighters. Master timing, spacing, and special moves across story campaigns, arcade towers, and intense versus matches.`,
    highlights: [
      'Deep move sets with juggles, counters, and cinematic special finishers',
      'Expanded roster of iconic fighters and customization options',
      'Responsive 60 FPS combat tuned for controllers and arcade sticks',
      'Solo story campaigns, practice labs, and local head-to-head play',
    ],
  },
  {
    match: ['minecraft', 'hytale', 'terraria', 'subnautica', 'palworld', 'raft', '7 days to die', 'the forest', 'rust'],
    genre: 'Sandbox / Survival Crafting',
    developer: 'Survival Sandbox Studio',
    publisher: 'PC Games',
    mode: 'Single-player / Co-op',
    summary: (t) =>
      `${t} invites you to gather resources, craft tools, construct custom shelters, and survive inside a dynamic, interactive world. Explore uncharted biomes, manage hunger and equipment, face escalating threats, and build whatever you imagine.`,
    highlights: [
      'Open-ended exploration, gathering, and base-building freedom',
      'Progressive crafting trees from primitive tools to advanced gear',
      'Dynamic world biomes, day-night cycles, and environmental hazards',
      'High replayability across survival runs and creative experimentation',
    ],
  },
  {
    match: ['lego '],
    genre: 'Action-Adventure / Family Co-op',
    developer: 'TT Games',
    publisher: 'Warner Bros. Games',
    mode: 'Single-player / Local Co-op',
    summary: (t) =>
      `${t} blends charming brick-built humour with accessible action, clever puzzles, and hundreds of unlockable characters and vehicles. Smash environments for studs, revisit levels in Free Play, and enjoy lighthearted adventures solo or with a friend.`,
    highlights: [
      'Family-friendly humour and iconic scenes recreated in LEGO bricks',
      'Huge unlockable roster of characters with unique traversal powers',
      'Drop-in/drop-out local co-op support with shared puzzle solving',
      'Generous collectibles, mini-kits, and replayable Free Play stages',
    ],
  },
  {
    match: ['sonic'],
    genre: 'High-Speed Platformer',
    developer: 'SEGA / Sonic Team',
    publisher: 'SEGA',
    mode: 'Single-player',
    summary: (t) =>
      `${t} delivers blazing-fast momentum platforming through vibrant loops, spring-loaded courses, and colourful zones. Chain boosts, homing attacks, and precision jumps to collect rings and outrun Dr. Eggman’s robotic creations.`,
    highlights: [
      'Fast-paced momentum platforming with branching high/low stage paths',
      'Energetic soundtrack and vibrant art direction across themed zones',
      'Time-attack replayability rewarding mastery of shortcuts and speed',
      'Memorable boss encounters and unlockable challenge stages',
    ],
  },
  {
    match: ['yakuza'],
    genre: 'Action-Adventure / Brawler RPG',
    developer: 'Ryu Ga Gotoku Studio',
    publisher: 'SEGA',
    mode: 'Single-player',
    summary: (t) =>
      `${t} pairs gripping Japanese crime drama with over-the-top street brawling and an unforgettable nightlife district packed with mini-games. Unravel underworld conspiracies in Kamurocho between karaoke nights, arcades, and absurdly heartfelt substories.`,
    highlights: [
      'Compelling main narrative balancing intense drama with offbeat humour',
      'Crunchy street combat featuring heat actions and environmental weapons',
      'Dense, living city districts filled with authentic arcades and eateries',
      'Dozens of memorable substories and deep mini-game collections',
    ],
  },
  {
    match: ['battlefield', 'ready or not', 'insurgency', 'arma', 'counter strike', 'ghost recon', 'sniper'],
    genre: 'Tactical Military Shooter',
    developer: 'Tactical Shooter Studio',
    publisher: 'PC Games',
    mode: 'Single-player / Multiplayer',
    summary: (t) =>
      `${t} focuses on grounded tactical engagements, weapon authenticity, and strategic positioning across large battlefields or tight CQB arenas. Coordinate objectives, utilize cover wisely, and master ballistic drop and recoil control.`,
    highlights: [
      'Authentic weapon ballistics, recoil patterns, and sound design',
      'Objective-focused scenarios rewarding stealth, timing, and positioning',
      'Wide range of primary firearms, attachments, and tactical utilities',
      'High-tension skirmishes designed for mouse-and-keyboard precision',
    ],
  },
  {
    match: ['total war', 'age of empires', 'cities skylines', 'hearts of iron', 'victoria', 'europa universalis', 'stronghold', 'manor lords', 'factorio'],
    genre: 'Strategy / Management Sim',
    developer: 'Strategy Studio',
    publisher: 'PC Games',
    mode: 'Single-player',
    summary: (t) =>
      `${t} challenges your strategic planning with deep resource management, city or empire expansion, and tactical decision-making. Balance economies, construct infrastructure, command armies or supply chains, and outthink rival powers over long campaigns.`,
    highlights: [
      'Deep systems balancing economy, logistics, diplomacy, and expansion',
      'High replayability across factions, maps, and difficulty settings',
      'Precision mouse-driven interface with pause/speed time controls',
      'Escalating mid-to-late-game challenges testing long-term planning',
    ],
  },
];

function extractYear(title: string): string {
  const match = title.match(/\b(199\d|20[0-2]\d)\b/);
  return match ? match[1] : '';
}

function estimateSpecs(sizeMB: number, title: string): { minSpecs: SystemSpecs; recSpecs: SystemSpecs } {
  const storageGB = Math.max(1, Math.ceil((sizeMB || 4096) / 1024));
  const paddedStorage = storageGB >= 10 ? Math.ceil(storageGB * 1.15) : Math.max(2, storageGB + 2);
  const yearNum = Number(extractYear(title)) || 0;

  // Heavy modern AAA tier (50 GB+)
  if (sizeMB >= 51200 || yearNum >= 2022) {
    return {
      minSpecs: {
        os: 'Windows 10 64-bit (20H2 or newer)',
        processor: 'Intel Core i5-8400 / AMD Ryzen 5 2600',
        memory: '12 GB RAM',
        graphics: 'NVIDIA GTX 1060 6GB / AMD RX 580 8GB',
        directx: 'Version 12',
        storage: `${paddedStorage} GB available space (SSD recommended)`,
      },
      recSpecs: {
        os: 'Windows 10 / 11 64-bit',
        processor: 'Intel Core i7-10700K / AMD Ryzen 5 5600X',
        memory: '16 GB RAM',
        graphics: 'NVIDIA RTX 3060 12GB / AMD RX 6700 XT',
        directx: 'Version 12',
        storage: `${paddedStorage} GB NVMe SSD space`,
      },
    };
  }

  // Mid-high modern tier (15–50 GB)
  if (sizeMB >= 15360 || yearNum >= 2018) {
    return {
      minSpecs: {
        os: 'Windows 10 64-bit',
        processor: 'Intel Core i5-4460 / AMD FX-8350',
        memory: '8 GB RAM',
        graphics: 'NVIDIA GTX 960 4GB / AMD R9 280',
        directx: 'Version 11',
        storage: `${paddedStorage} GB available space`,
      },
      recSpecs: {
        os: 'Windows 10 / 11 64-bit',
        processor: 'Intel Core i5-9600K / AMD Ryzen 5 3600',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GTX 1660 Super / AMD RX 5600 XT',
        directx: 'Version 12',
        storage: `${paddedStorage} GB SSD space`,
      },
    };
  }

  // Classic / mid-size tier (3–15 GB)
  if (sizeMB >= 3072) {
    return {
      minSpecs: {
        os: 'Windows 7 / 10 64-bit',
        processor: 'Intel Core i3-3220 / AMD Phenom II X4',
        memory: '4 GB RAM',
        graphics: 'NVIDIA GTX 660 2GB / AMD HD 7850',
        directx: 'Version 11',
        storage: `${paddedStorage} GB available space`,
      },
      recSpecs: {
        os: 'Windows 10 64-bit',
        processor: 'Intel Core i5-6500 / AMD Ryzen 3 3100',
        memory: '8 GB RAM',
        graphics: 'NVIDIA GTX 1050 Ti / AMD RX 570',
        directx: 'Version 11',
        storage: `${paddedStorage} GB available space`,
      },
    };
  }

  // Lightweight / indie / retro tier (<3 GB)
  return {
    minSpecs: {
      os: 'Windows 7 / 10 / 11 (64-bit)',
      processor: 'Dual Core 2.4 GHz (Intel Core 2 Duo / Athlon X2)',
      memory: '2 GB – 4 GB RAM',
      graphics: 'Intel HD Graphics 4000 / DirectX 10 GPU (512 MB VRAM)',
      directx: 'Version 10',
      storage: `${paddedStorage} GB available space`,
    },
    recSpecs: {
      os: 'Windows 10 / 11 (64-bit)',
      processor: 'Intel Core i3 / AMD Ryzen 3',
      memory: '8 GB RAM',
      graphics: 'NVIDIA GTX 750 Ti / AMD R7 260X',
      directx: 'Version 11',
      storage: `${paddedStorage} GB available space`,
    },
  };
}

export function buildBaselineDetails(game: Game): GameDetails {
  const lower = game.title.toLowerCase();
  const matched = FRANCHISE_RULES.find((rule) =>
    rule.match.some((kw) => lower.includes(kw))
  );
  const { minSpecs, recSpecs } = estimateSpecs(game.sizeMB, game.title);
  const year = extractYear(game.title);

  if (matched) {
    return {
      description: matched.summary(game.title),
      genre: matched.genre,
      developer: matched.developer,
      publisher: matched.publisher,
      releaseYear: year || 'PC Edition',
      mode: matched.mode,
      highlights: matched.highlights,
      minSpecs,
      recSpecs,
      verifiedOnline: false,
    };
  }

  const sizeLabel = game.size || 'Compact release';
  return {
    description: `${game.title} is a PC release packaged at ${sizeLabel}${game.build ? ` (build ${game.build})` : ''}. Dive into its dedicated gameplay loop with full keyboard, mouse, and compatible controller support—click "Verify Online" above to pull the latest web-verified synopsis, official studio credits, and exact hardware specifications straight into this page.`,
    genre: game.sizeMB >= 30000 ? 'AAA Action / Adventure' : game.sizeMB < 2048 ? 'Indie / Classic PC' : 'PC Action / Adventure',
    developer: 'Click Verify Online for studio credits',
    publisher: '',
    releaseYear: year || 'PC Edition',
    mode: 'Single-player',
    highlights: [
      `Complete PC package (${sizeLabel})${game.build ? ` updated to build ${game.build}` : ''}`,
      `${game.links.length} direct download ${game.links.length === 1 ? 'mirror' : 'mirrors'} included`,
      'Optimized storage footprint estimated from actual package size',
      'Supports live online verification for official synopsis & specs',
    ],
    minSpecs,
    recSpecs,
    verifiedOnline: false,
  };
}
