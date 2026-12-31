export type LangCode = 'en' | 'ar' | 'zh' | 'bn' | 'es' | 'fr' | 'pt' | 'hi' | 'ru' | 'id';

export interface LanguageOption {
  code: LangCode;
  label: string;
  short: string;
  htmlLang?: string;
  dir?: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', short: 'EN', htmlLang: 'en', dir: 'ltr' },
  { code: 'bn', label: 'বাংলা', short: 'BN', htmlLang: 'bn', dir: 'ltr' },
  { code: 'ar', label: 'العربية', short: 'AR', htmlLang: 'ar', dir: 'rtl' },
  { code: 'zh', label: '中文 (简体)', short: '中文', htmlLang: 'zh-CN', dir: 'ltr' },
  { code: 'es', label: 'Español', short: 'ES', htmlLang: 'es', dir: 'ltr' },
  { code: 'fr', label: 'Français', short: 'FR', htmlLang: 'fr', dir: 'ltr' },
  { code: 'pt', label: 'Português', short: 'PT', htmlLang: 'pt', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी', short: 'HI', htmlLang: 'hi', dir: 'ltr' },
  { code: 'ru', label: 'Русский', short: 'RU', htmlLang: 'ru', dir: 'ltr' },
  { code: 'id', label: 'Indonesia', short: 'ID', htmlLang: 'id', dir: 'ltr' },
];

export interface TranslationStrings {
  navGames: string;
  navTop: string;
  navOnline: string;
  navCollections: string;
  navSaved: string;
  navRequest: string;
  manage: string;
  login: string;
  logout: string;
  profileSettings: string;
  adminConsole: string;
  searchPlaceholder: string;
  searchBtn: string;
  allGames: string;
  viewDownload: string;
  save: string;
  saved: string;
  random: string;
  shuffle: string;
  grabHint: string;
  spotlight: string;
  heroSubtitle: string;
  mirror: string;
  mirrors: string;
  commentsTitle: string;
  writeComment: string;
  postComment: string;
  reply: string;
  postReply: string;
  signInToEngage: string;
  reportGame: string;
  submitReport: string;
  downloads: string;
  likes: string;
  rating: string;
  createdBy: string;
  loadMore: string;
  topTitle: string;
  topSubtitle: string;
  topHeading: string;
  savedTitle: string;
  savedSubtitleAuth: string;
  savedSubtitleGuest: string;
  savedHeading: string;
  backToCollections: string;
  sortLatest: string;
  sortMostMirrors: string;
  sortSizeDesc: string;
  sortSizeAsc: string;
  sortTitleAsc: string;
  sortTitleDesc: string;
  sortOldest: string;
  reset: string;
  clearAll: string;
  noSavedTitle: string;
  noSavedDesc: string;
  noMatchTitle: string;
  noMatchDesc: string;
  pcGamesCount: string;
  replayIntro: string;
}

const EN: TranslationStrings = {
  navGames: 'Games',
  navTop: 'Top Picks',
  navOnline: 'Online Games',
  navCollections: 'Collections',
  navSaved: 'Saved',
  navRequest: 'Request',
  manage: 'Manage',
  login: 'Login',
  logout: 'Sign Out',
  profileSettings: 'Profile Settings',
  adminConsole: 'Admin Console',
  searchPlaceholder: 'Smart search (e.g. gta5, eldn rng, 50 gb)...',
  searchBtn: 'Search',
  allGames: 'All Games',
  viewDownload: 'View & Download',
  save: 'Save',
  saved: 'Saved',
  random: 'Random',
  shuffle: 'Shuffle',
  grabHint: 'Grab & fling',
  spotlight: 'Spotlight',
  heroSubtitle: 'Direct high-speed PC mirrors ready to download.',
  mirror: 'mirror',
  mirrors: 'mirrors',
  commentsTitle: 'Comments & Discussion',
  writeComment: 'Write a comment about this game...',
  postComment: 'Post',
  reply: 'Reply',
  postReply: 'Send Reply',
  signInToEngage: 'Sign in to like, rate, or comment.',
  reportGame: 'Report',
  submitReport: 'Submit Report',
  downloads: 'Downloads',
  likes: 'Likes',
  rating: 'Rating',
  createdBy: 'Created by',
  loadMore: 'Load More Games',
  topTitle: 'Trending & Top Picks',
  topSubtitle: 'Most-downloaded games and community favorites automatically rise to the top.',
  topHeading: 'Popular Releases',
  savedTitle: 'Saved Library',
  savedSubtitleAuth: 'Your bookmarked games synced to your account across devices.',
  savedSubtitleGuest: 'Your bookmarked games saved on this browser. Sign in to sync them to your account.',
  savedHeading: 'Bookmarked Games',
  backToCollections: 'Back to Collections',
  sortLatest: 'Sort: Latest',
  sortMostMirrors: 'Most Mirrors',
  sortSizeDesc: 'Size: Largest',
  sortSizeAsc: 'Size: Smallest',
  sortTitleAsc: 'Title (A–Z)',
  sortTitleDesc: 'Title (Z–A)',
  sortOldest: 'Oldest',
  reset: 'Reset',
  clearAll: 'Clear all',
  noSavedTitle: 'No saved games yet',
  noSavedDesc: 'Tap the bookmark icon on any card to keep it in your library.',
  noMatchTitle: 'No matching games found',
  noMatchDesc: 'Try clearing your search or choosing a different size filter.',
  pcGamesCount: 'PC games',
  replayIntro: 'Replay Intro',
};

const TRANSLATIONS: Record<LangCode, Partial<TranslationStrings>> = {
  en: EN,
  ar: {
    navGames: 'الألعاب',
    navTop: 'الأكثر رواجاً',
    navOnline: 'ألعاب أونلاين',
    navCollections: 'السلاسل',
    navSaved: 'المحفوظة',
    navRequest: 'طلب لعبة',
    manage: 'الإدارة',
    login: 'تسجيل الدخول',
    logout: 'تسجيل الخروج',
    profileSettings: 'إعدادات الحساب',
    adminConsole: 'لوحة الإدارة',
    searchPlaceholder: 'بحث ذكي (مثال: gta5، elden ring، 50 gb)...',
    searchBtn: 'بحث',
    allGames: 'جميع الألعاب',
    viewDownload: 'عرض وتحميل',
    save: 'حفظ',
    saved: 'محفوظ',
    random: 'عشوائي',
    shuffle: 'خلط',
    grabHint: 'اسحب وقلّب',
    spotlight: 'مميّز',
    heroSubtitle: 'روابط تحميل مباشرة وسريعة لألعاب الكمبيوتر جاهزة الآن.',
    mirror: 'رابط',
    mirrors: 'روابط',
    commentsTitle: 'التعليقات والنقاش',
    writeComment: 'اكتب تعليقك عن هذه اللعبة...',
    postComment: 'نشر',
    reply: 'رد',
    postReply: 'إرسال الرد',
    signInToEngage: 'سجّل الدخول للإعجاب أو التقييم أو التعليق.',
    reportGame: 'إبلاغ',
    submitReport: 'إرسال البلاغ',
    downloads: 'التحميلات',
    likes: 'إعجاب',
    rating: 'التقييم',
    createdBy: 'تطوير',
    loadMore: 'عرض المزيد من الألعاب',
    topTitle: 'الأكثر تحميلاً وتقييماً',
    topSubtitle: 'أشهر الألعاب وأكثرها تفضيلاً من المجتمع تتصدّر القائمة تلقائياً.',
    topHeading: 'إصدارات شائعة',
    savedTitle: 'مكتبتي المحفوظة',
    savedSubtitleAuth: 'ألعابك المحفوظة متزامنة مع حسابك عبر جميع الأجهزة.',
    savedSubtitleGuest: 'ألعابك محفوظة في هذا المتصفح. سجّل الدخول لمزامنتها مع حسابك.',
    savedHeading: 'الألعاب المحفوظة',
    backToCollections: 'العودة إلى السلاسل',
    sortLatest: 'الترتيب: الأحدث',
    sortMostMirrors: 'الأكثر روابط',
    sortSizeDesc: 'الحجم: الأكبر',
    sortSizeAsc: 'الحجم: الأصغر',
    sortTitleAsc: 'الاسم (A–Z)',
    sortTitleDesc: 'الاسم (Z–A)',
    sortOldest: 'الأقدم',
    reset: 'إعادة ضبط',
    clearAll: 'مسح الكل',
    noSavedTitle: 'لا توجد ألعاب محفوظة بعد',
    noSavedDesc: 'اضغط على أيقونة الحفظ في أي لعبة لإضافتها إلى مكتبتك.',
    noMatchTitle: 'لم يتم العثور على ألعاب مطابقة',
    noMatchDesc: 'جرّب مسح البحث أو اختيار فلتر حجم مختلف.',
    pcGamesCount: 'لعبة كمبيوتر',
    replayIntro: 'إعادة العرض الافتتاحي',
  },
  zh: {
    navGames: '游戏库',
    navTop: '热门推荐',
    navOnline: '在线游戏',
    navCollections: '精选合集',
    navSaved: '我的收藏',
    navRequest: '求游戏',
    manage: '管理',
    login: '登录',
    logout: '退出登录',
    profileSettings: '个人设置',
    adminConsole: '管理后台',
    searchPlaceholder: '智能搜索（例如：gta5、艾尔登法环、50 gb）...',
    searchBtn: '搜索',
    allGames: '全部游戏',
    viewDownload: '查看与下载',
    save: '收藏',
    saved: '已收藏',
    random: '随机',
    shuffle: '洗牌',
    grabHint: '拖动切换',
    spotlight: '焦点推荐',
    heroSubtitle: '高速直链 PC 游戏镜像，点击即可畅享下载。',
    mirror: '个镜像',
    mirrors: '个镜像',
    commentsTitle: '玩家评论与讨论',
    writeComment: '写下你对这款游戏的评价...',
    postComment: '发布',
    reply: '回复',
    postReply: '发送回复',
    signInToEngage: '登录后即可点赞、评分或发表评论。',
    reportGame: '反馈',
    submitReport: '提交反馈',
    downloads: '下载次数',
    likes: '点赞',
    rating: '评分',
    createdBy: '作者',
    loadMore: '加载更多游戏',
    topTitle: '热门榜单与精选',
    topSubtitle: '下载量最高、最受玩家喜爱的作品自动置顶。',
    topHeading: '人气佳作',
    savedTitle: '我的收藏库',
    savedSubtitleAuth: '你的收藏游戏已与账号同步，多端通用。',
    savedSubtitleGuest: '收藏已保存在当前浏览器，登录后可跨设备同步。',
    savedHeading: '收藏的游戏',
    backToCollections: '返回精选合集',
    sortLatest: '排序：最新',
    sortMostMirrors: '镜像最多',
    sortSizeDesc: '容量：从大到小',
    sortSizeAsc: '容量：从小到大',
    sortTitleAsc: '名称 (A–Z)',
    sortTitleDesc: '名称 (Z–A)',
    sortOldest: '最早发布',
    reset: '重置',
    clearAll: '清空全部',
    noSavedTitle: '暂无收藏游戏',
    noSavedDesc: '点击任意游戏卡片上的书签图标即可加入收藏。',
    noMatchTitle: '未找到匹配的游戏',
    noMatchDesc: '尝试清空搜索词或切换其他容量筛选条件。',
    pcGamesCount: '款 PC 游戏',
    replayIntro: '重播开场动画',
  },
  bn: {
    navGames: 'গেমস',
    navTop: 'সেরা',
    navOnline: 'অনলাইন',
    navCollections: 'কালেকশন',
    navSaved: 'সেভড',
    navRequest: 'রিকোয়েস্ট',
    manage: 'ম্যানেজ',
    login: 'লগইন',
    logout: 'লগআউট',
    profileSettings: 'প্রোফাইল সেটিংস',
    adminConsole: 'অ্যাডমিন কনসোল',
    searchPlaceholder: 'গেম খুঁজুন...',
    searchBtn: 'খুঁজুন',
    allGames: 'সব গেম',
    viewDownload: 'দেখুন ও ডাউনলোড',
    save: 'সেভ',
    saved: 'সেভড',
    random: 'র‍্যান্ডম',
    shuffle: 'শাফল',
    spotlight: 'স্পটলাইট',
    heroSubtitle: 'সরাসরি হাই-স্পিড পিসি ডাউনলোড মিরর প্রস্তুত।',
    mirror: 'মিরর',
    mirrors: 'মিরর',
    commentsTitle: 'কমেন্ট ও আলোচনা',
    writeComment: 'গেমটি সম্পর্কে কমেন্ট লিখুন...',
    postComment: 'পোস্ট',
    reply: 'রিপ্লাই',
    postReply: 'রিপ্লাই দিন',
    signInToEngage: 'লাইক, রেটিং বা কমেন্ট করতে লগইন করুন।',
    reportGame: 'রিপোর্ট',
    submitReport: 'রিপোর্ট পাঠান',
    downloads: 'ডাউনলোড',
    likes: 'লাইক',
    rating: 'রেটিং',
    createdBy: 'নির্মাতা',
    loadMore: 'আরও গেম',
    topTitle: 'ট্রেন্ডিং ও সেরা বাছাই',
    topSubtitle: 'সবচেয়ে বেশি ডাউনলোড ও পছন্দের গেমগুলো সবার উপরে থাকে।',
    topHeading: 'জনপ্রিয় রিলিজ',
    savedTitle: 'সেভড লাইব্রেরি',
    savedSubtitleAuth: 'আপনার সেভ করা গেমগুলো সব ডিভাইসে সিঙ্ক আছে।',
    savedSubtitleGuest: 'এই ব্রাউজারে সেভ করা গেম। সিঙ্ক করতে লগইন করুন।',
    savedHeading: 'সেভ করা গেমস',
    backToCollections: 'কালেকশনে ফিরুন',
    sortLatest: 'সাজান: নতুন',
    sortMostMirrors: 'বেশি মিরর',
    sortSizeDesc: 'সাইজ: বড়',
    sortSizeAsc: 'সাইজ: ছোট',
    sortTitleAsc: 'নাম (A–Z)',
    sortTitleDesc: 'নাম (Z–A)',
    sortOldest: 'পুরোনো',
    reset: 'রিসেট',
    clearAll: 'সব মুছুন',
    noSavedTitle: 'এখনো কোনো গেম সেভ নেই',
    noSavedDesc: 'লাইব্রেরিতে রাখতে যেকোনো গেম কার্ডের বুকমার্ক আইকনে চাপুন।',
    noMatchTitle: 'কোনো গেম পাওয়া যায়নি',
    noMatchDesc: 'সার্চ মুছে বা অন্য সাইজ ফিল্টার দিয়ে চেষ্টা করুন।',
    pcGamesCount: 'টি পিসি গেম',
    replayIntro: 'ইন্ট্রো আবার দেখুন',
  },
  es: {
    navGames: 'Juegos',
    navTop: 'Destacados',
    navOnline: 'Online',
    navCollections: 'Colecciones',
    navSaved: 'Guardados',
    navRequest: 'Pedir',
    manage: 'Admin',
    login: 'Entrar',
    logout: 'Salir',
    searchPlaceholder: 'Buscar juegos (ej. gta5, elden ring)...',
    searchBtn: 'Buscar',
    allGames: 'Todos',
    viewDownload: 'Ver y Descargar',
    save: 'Guardar',
    saved: 'Guardado',
    random: 'Aleatorio',
    shuffle: 'Mezclar',
    commentsTitle: 'Comentarios',
    writeComment: 'Escribe un comentario...',
    postComment: 'Publicar',
    reply: 'Responder',
    reportGame: 'Reportar',
    downloads: 'Descargas',
    likes: 'Me gusta',
    rating: 'Nota',
    loadMore: 'Cargar más',
  },
  fr: {
    navGames: 'Jeux',
    navTop: 'Top',
    navOnline: 'En ligne',
    navCollections: 'Collections',
    navSaved: 'Favoris',
    navRequest: 'Demander',
    manage: 'Gérer',
    login: 'Connexion',
    logout: 'Déconnexion',
    searchPlaceholder: 'Rechercher un jeu...',
    searchBtn: 'Chercher',
    allGames: 'Tous',
    viewDownload: 'Voir & Télécharger',
    save: 'Sauvegarder',
    saved: 'Sauvegardé',
    random: 'Aléatoire',
    shuffle: 'Mélanger',
    commentsTitle: 'Commentaires',
    writeComment: 'Écrire un commentaire...',
    postComment: 'Publier',
    reply: 'Répondre',
    reportGame: 'Signaler',
    downloads: 'Téléchargements',
    likes: "J'aime",
    rating: 'Note',
    loadMore: 'Charger plus',
  },
  pt: {
    navGames: 'Jogos',
    navTop: 'Destaques',
    navOnline: 'Online',
    navCollections: 'Coleções',
    navSaved: 'Salvos',
    navRequest: 'Pedir',
    manage: 'Gerir',
    login: 'Entrar',
    logout: 'Sair',
    searchPlaceholder: 'Buscar jogos...',
    searchBtn: 'Buscar',
    allGames: 'Todos',
    viewDownload: 'Ver e Baixar',
    save: 'Salvar',
    saved: 'Salvo',
    random: 'Aleatório',
    shuffle: 'Embaralhar',
    commentsTitle: 'Comentários',
    writeComment: 'Escreva um comentário...',
    postComment: 'Publicar',
    reply: 'Responder',
    reportGame: 'Denunciar',
    downloads: 'Downloads',
    likes: 'Curtidas',
    rating: 'Avaliação',
    loadMore: 'Carregar mais',
  },
  hi: {
    navGames: 'Games',
    navTop: 'Top Picks',
    navCollections: 'Collections',
    navSaved: 'Saved',
    navRequest: 'Request',
    manage: 'Manage',
    login: 'Login',
    logout: 'Sign Out',
    searchPlaceholder: 'Game khojein (gta5, elden ring)...',
    searchBtn: 'Khojein',
    allGames: 'Sabhi Games',
    viewDownload: 'Dekhein & Download',
    save: 'Save karein',
    saved: 'Saved',
    random: 'Random',
    shuffle: 'Shuffle',
    commentsTitle: 'Comments',
    writeComment: 'Apna comment likhein...',
    postComment: 'Post karein',
    reply: 'Reply',
    reportGame: 'Report',
    downloads: 'Downloads',
    likes: 'Likes',
    rating: 'Rating',
    loadMore: 'Aur Games',
  },
  ru: {
    navGames: 'Игры',
    navTop: 'Топ',
    navCollections: 'Серии',
    navSaved: 'Сохранено',
    navRequest: 'Запрос',
    login: 'Войти',
    logout: 'Выйти',
    searchBtn: 'Поиск',
    allGames: 'Все игры',
    viewDownload: 'Скачать',
    save: 'Сохранить',
    reportGame: 'Жалоба',
    downloads: 'Скачивания',
    likes: 'Лайки',
    rating: 'Рейтинг',
  },
  id: {
    navGames: 'Game',
    navTop: 'Terbaik',
    navCollections: 'Koleksi',
    navSaved: 'Tersimpan',
    navRequest: 'Minta',
    login: 'Masuk',
    logout: 'Keluar',
    searchPlaceholder: 'Cari game...',
    searchBtn: 'Cari',
    allGames: 'Semua Game',
    viewDownload: 'Lihat & Unduh',
    save: 'Simpan',
    saved: 'Tersimpan',
    random: 'Acak',
    shuffle: 'Acak Kartu',
    commentsTitle: 'Komentar',
    writeComment: 'Tulis komentar...',
    postComment: 'Kirim',
    reply: 'Balas',
    reportGame: 'Laporkan',
    downloads: 'Unduhan',
    likes: 'Suka',
    rating: 'Rating',
    loadMore: 'Muat Lagi',
  },
};

export function getTranslations(lang: LangCode): TranslationStrings {
  return { ...EN, ...(TRANSLATIONS[lang] ?? {}) };
}

export const LANG_STORAGE_KEY = 'gv_lang_v1';

export function readStoredLang(): LangCode {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEY) as LangCode | null;
    if (raw && raw in TRANSLATIONS) return raw;
  } catch {
    // Ignore storage issues
  }
  return 'en';
}
