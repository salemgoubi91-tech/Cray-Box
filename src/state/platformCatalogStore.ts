import { create } from 'zustand';
import type { LandingSceneVariant } from '../components/landing/GameSceneThumbnail';

export type ExperienceCategory =
  | 'action'
  | 'adventure'
  | 'survival'
  | 'building'
  | 'puzzle'
  | 'party'
  | 'racing'
  | 'rpg'
  | 'music';

export type DeviceFilter = 'all' | 'browser' | 'mobile' | 'desktop';
export type CountryFilter = 'all' | 'SA' | 'AE' | 'EG' | 'GLOBAL';

export interface ExperienceStoreItem {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  priceCoins: number;
}

export interface ExperienceBadgeItem {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  rarityPercent: number;
}

export interface ExperienceEventItem {
  id: string;
  titleAr: string;
  titleEn: string;
  startsAtAr: string;
  startsAtEn: string;
}

export interface ExperienceServerItem {
  id: string;
  name: string;
  playerCount: number;
  capacity: number;
  isPrivate: boolean;
  lockedToFriends?: boolean;
}

export interface ExperienceRecord {
  id: string;
  titleAr: string;
  titleEn: string;
  creatorAr: string;
  creatorEn: string;
  descriptionAr: string;
  descriptionEn: string;
  category: ExperienceCategory;
  devices: ('browser' | 'mobile' | 'desktop')[];
  country: 'SA' | 'AE' | 'EG' | 'GLOBAL';
  ageRating: '5+' | '9+' | '12+' | '16+' | '18+';
  approvalPercent: number;
  activePlayers: number;
  totalVisits: number;
  maxPlayers: number;
  sceneVariant: LandingSceneVariant;
  gallerySlides: LandingSceneVariant[];
  continuePlaying: boolean;
  todaysPick: boolean;
  storeItems: ExperienceStoreItem[];
  badges: ExperienceBadgeItem[];
  events: ExperienceEventItem[];
  publicServers: ExperienceServerItem[];
}

export interface FriendPlayingItem {
  id: string;
  username: string;
  displayNameAr: string;
  displayNameEn: string;
  experienceId: string;
  serverId: string;
}

export interface SearchablePlayer {
  id: string;
  username: string;
  displayNameAr: string;
  displayNameEn: string;
  status: 'online' | 'inGame';
}

export interface SearchableCommunity {
  id: string;
  nameAr: string;
  nameEn: string;
  membersCount: number;
}

export interface SearchableMarketItem {
  id: string;
  nameAr: string;
  nameEn: string;
  priceCoins: number;
  categoryAr: string;
  categoryEn: string;
}

export interface NotificationItem {
  id: string;
  kind: 'party' | 'event' | 'security' | 'community';
  titleAr: string;
  titleEn: string;
  timeAr: string;
  timeEn: string;
  read: boolean;
}

const UNSAFE_QUERY_RE = /(<script|javascript:|eval\(|onerror=|http:\/\/|\b(hack|cheat|exploit|steal)\b)/i;

export function isSearchQueryUnsafe(query: string): boolean {
  return UNSAFE_QUERY_RE.test(query.trim());
}

export function matchesSearchText(text: string, rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return true;
  const normalizedTarget = text.toLowerCase();

  // Exact phrase matching when wrapped in double quotes "..."
  const quotedMatch = q.match(/^"([^"]+)"$/);
  if (quotedMatch) {
    return normalizedTarget.includes(quotedMatch[1].toLowerCase());
  }

  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.every((token) => normalizedTarget.includes(token));
}

export function formatCompactCount(count: number, locale: 'ar' | 'en'): string {
  if (locale === 'ar') {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)} مليون`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)} ألف`;
    return String(count);
  }
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

export const INITIAL_EXPERIENCES: ExperienceRecord[] = [
  {
    id: 'sunlit-tower',
    titleAr: 'ساحة البرج المشمسة',
    titleEn: 'Sunlit Tower Courtyard',
    creatorAr: 'استوديو نادية',
    creatorEn: 'Nadia Studio',
    descriptionAr:
      'ساحة ثلاثية الأبعاد تجمع البناء التعاوني وتحديات القفز في خادم واحد مستقر حتى 50 لاعباً.',
    descriptionEn:
      'Sunlit 3D courtyard combining cooperative building and platforming challenges for up to 50 players.',
    category: 'building',
    devices: ['browser', 'mobile', 'desktop'],
    country: 'SA',
    ageRating: '9+',
    approvalPercent: 92,
    activePlayers: 4200,
    totalVisits: 1480000,
    maxPlayers: 50,
    sceneVariant: 'sunlitTower',
    gallerySlides: ['sunlitTower', 'skyObby', 'cubeMaze', 'orbitRace'],
    continuePlaying: true,
    todaysPick: true,
    storeItems: [
      {
        id: 'st-vip-pass',
        nameAr: 'بطاقة البناء السريع',
        nameEn: 'Fast Builder Pass',
        descAr: 'أدوات نسخ واصطفاف فورية داخل الساحة.',
        descEn: 'Instant snap and duplicate tools inside the courtyard.',
        priceCoins: 240,
      },
      {
        id: 'st-sky-glider',
        nameAr: 'مظلة البرج الهوائية',
        nameEn: 'Tower Glider',
        descAr: 'نزول متوازن من قمة البرج دون ضرر سقوط.',
        descEn: 'Balanced glide descent from the top tower.',
        priceCoins: 150,
      },
    ],
    badges: [
      {
        id: 'b-summit',
        nameAr: 'قمة البرج',
        nameEn: 'Tower Summit',
        descAr: 'الوصول إلى منصة العلم في أعلى البرج.',
        descEn: 'Reach the flag platform at the top of the tower.',
        rarityPercent: 24.5,
      },
      {
        id: 'b-builder',
        nameAr: 'معماري الساحة',
        nameEn: 'Courtyard Architect',
        descAr: 'وضع 100 كتلة متصلة مع الفريق.',
        descEn: 'Place 100 connected blocks with your squad.',
        rarityPercent: 11.2,
      },
    ],
    events: [
      {
        id: 'ev-1',
        titleAr: 'تحدي البناء الجماعي الأسبوعي',
        titleEn: 'Weekly Squad Build Jam',
        startsAtAr: 'الجمعة · 8:00 مساءً',
        startsAtEn: 'Friday · 8:00 PM',
      },
    ],
    publicServers: [
      { id: 'srv-st-1', name: 'الرياض 01', playerCount: 44, capacity: 50, isPrivate: false },
      { id: 'srv-st-2', name: 'دبي 04', playerCount: 31, capacity: 50, isPrivate: false },
    ],
  },
  {
    id: 'sky-obby',
    titleAr: 'جزيرة القفز السماوية',
    titleEn: 'Skyline Obby',
    creatorAr: 'فريق عمر',
    creatorEn: 'Omar Team',
    descriptionAr: 'مسار عقبات هوائي من 40 مرحلة مع نقاط حفظ تلقائية ولوحة أسرع زمن.',
    descriptionEn: '40-stage floating obstacle course with instant checkpoints and time trials.',
    category: 'adventure',
    devices: ['browser', 'mobile', 'desktop'],
    country: 'AE',
    ageRating: '5+',
    approvalPercent: 89,
    activePlayers: 3100,
    totalVisits: 980000,
    maxPlayers: 40,
    sceneVariant: 'skyObby',
    gallerySlides: ['skyObby', 'sunlitTower', 'orbitRace'],
    continuePlaying: true,
    todaysPick: true,
    storeItems: [
      {
        id: 'so-coil',
        nameAr: 'زنبرك القفز الخفيف',
        nameEn: 'Feather Jump Coil',
        descAr: 'قفزة إضافية لطيفة في المراحل المفتوحة.',
        descEn: 'Gentle extra jump height in open stages.',
        priceCoins: 180,
      },
    ],
    badges: [
      {
        id: 'b-obby-clear',
        nameAr: 'اجتياز المسار الكامل',
        nameEn: 'Course Finisher',
        descAr: 'إكمال جميع المراحل الأربعين.',
        descEn: 'Complete all 40 obstacle stages.',
        rarityPercent: 18.4,
      },
    ],
    events: [
      {
        id: 'ev-2',
        titleAr: 'سباق الزمن السماوي',
        titleEn: 'Skyline Time Trial',
        startsAtAr: 'السبت · 7:00 مساءً',
        startsAtEn: 'Saturday · 7:00 PM',
      },
    ],
    publicServers: [
      { id: 'srv-so-1', name: 'الخادم الرئيسي 01', playerCount: 36, capacity: 40, isPrivate: false },
    ],
  },
  {
    id: 'cube-maze',
    titleAr: 'متاهة المكعبات',
    titleEn: 'Cube Courtyard Maze',
    creatorAr: 'نادي البناة',
    creatorEn: 'Builders Club',
    descriptionAr: 'ألغاز منطقية متغيرة يومياً تتطلب التعاون لفتح البوابات المتزامنة.',
    descriptionEn: 'Daily shifting logic puzzles requiring teamwork to unlock synced gates.',
    category: 'puzzle',
    devices: ['browser', 'desktop'],
    country: 'EG',
    ageRating: '9+',
    approvalPercent: 95,
    activePlayers: 1800,
    totalVisits: 540000,
    maxPlayers: 24,
    sceneVariant: 'cubeMaze',
    gallerySlides: ['cubeMaze', 'sunlitTower', 'skyObby'],
    continuePlaying: true,
    todaysPick: false,
    storeItems: [
      {
        id: 'cm-compass',
        nameAr: 'بوصلة البوابة',
        nameEn: 'Gate Compass',
        descAr: 'تلميح اتجاهي للمرحلة اليومية.',
        descEn: 'Directional hint for the daily maze gate.',
        priceCoins: 90,
      },
    ],
    badges: [
      {
        id: 'b-maze-5',
        nameAr: 'حلال الألغاز',
        nameEn: 'Maze Solver',
        descAr: 'إنهاء 5 متاهات متتالية.',
        descEn: 'Clear 5 consecutive mazes.',
        rarityPercent: 31.0,
      },
    ],
    events: [],
    publicServers: [
      { id: 'srv-cm-1', name: 'القاهرة 02', playerCount: 19, capacity: 24, isPrivate: false },
    ],
  },
  {
    id: 'orbit-race',
    titleAr: 'سباق المدار الهادئ',
    titleEn: 'Quiet Orbit Circuit',
    creatorAr: 'مختبر كراي',
    creatorEn: 'Cray Lab',
    descriptionAr: 'حلبة سباق مركبات خفيفة بفيزياء دقيقة ودعم الحفلة حتى 6 أصدقاء.',
    descriptionEn: 'Precision lightweight kart circuit supporting 6-player party matchmaking.',
    category: 'racing',
    devices: ['browser', 'mobile', 'desktop'],
    country: 'GLOBAL',
    ageRating: '12+',
    approvalPercent: 91,
    activePlayers: 2600,
    totalVisits: 790000,
    maxPlayers: 32,
    sceneVariant: 'orbitRace',
    gallerySlides: ['orbitRace', 'cubeMaze', 'sunlitTower'],
    continuePlaying: true,
    todaysPick: true,
    storeItems: [
      {
        id: 'or-paint',
        nameAr: 'طلاء المركبة الكربوني',
        nameEn: 'Carbon Chassis Kit',
        descAr: 'تخصيص مظهر المركبة في الحلبة.',
        descEn: 'Custom kart body finish on the circuit.',
        priceCoins: 200,
      },
    ],
    badges: [
      {
        id: 'b-lap-1',
        nameAr: 'اللفة النظيفة',
        nameEn: 'Clean Lap',
        descAr: 'إنهاء لفة كاملة دون اصطدام.',
        descEn: 'Finish a full lap without collisions.',
        rarityPercent: 28.0,
      },
    ],
    events: [],
    publicServers: [
      { id: 'srv-or-1', name: 'أوروبا / الشرق الأوسط 01', playerCount: 27, capacity: 32, isPrivate: false },
    ],
  },
  {
    id: 'fortress-hold',
    titleAr: 'حماية الحصن',
    titleEn: 'Fortress Defense',
    creatorAr: 'استوديو طارق',
    creatorEn: 'Tarek Studio',
    descriptionAr: 'دفاع تعاوني عن القلعة عبر موجات متصاعدة من التحديات.',
    descriptionEn: 'Cooperative fortress defense against escalating tactical waves.',
    category: 'survival',
    devices: ['desktop', 'browser'],
    country: 'SA',
    ageRating: '12+',
    approvalPercent: 88,
    activePlayers: 1450,
    totalVisits: 410000,
    maxPlayers: 20,
    sceneVariant: 'cubeMaze',
    gallerySlides: ['cubeMaze', 'orbitRace'],
    continuePlaying: false,
    todaysPick: false,
    storeItems: [],
    badges: [],
    events: [],
    publicServers: [
      { id: 'srv-fh-1', name: 'حصن 01', playerCount: 16, capacity: 20, isPrivate: false },
    ],
  },
  {
    id: 'rhythm-square',
    titleAr: 'ساحة الإيقاع',
    titleEn: 'Rhythm Square',
    creatorAr: 'مجموعة نغم',
    creatorEn: 'Nagham Group',
    descriptionAr: 'مسرح إيقاعي جماعي متزامن مع إمكانية العزف الحر مع الأصدقاء.',
    descriptionEn: 'Synced rhythm plaza with collaborative jam pads.',
    category: 'music',
    devices: ['mobile', 'browser'],
    country: 'AE',
    ageRating: '5+',
    approvalPercent: 94,
    activePlayers: 2150,
    totalVisits: 630000,
    maxPlayers: 30,
    sceneVariant: 'skyObby',
    gallerySlides: ['skyObby', 'sunlitTower'],
    continuePlaying: false,
    todaysPick: true,
    storeItems: [],
    badges: [],
    events: [],
    publicServers: [
      { id: 'srv-rs-1', name: 'مسرح 03', playerCount: 22, capacity: 30, isPrivate: false },
    ],
  },
  {
    id: 'squad-arena',
    titleAr: 'منافسة الفرق السريعة',
    titleEn: 'Quick Squad Arena',
    creatorAr: 'فريق الميدان',
    creatorEn: 'Midan Team',
    descriptionAr: 'جولات أكشن قصيرة 4 ضد 4 في خريطة متوازنة.',
    descriptionEn: 'Fast 4v4 action rounds in a symmetrical arena.',
    category: 'action',
    devices: ['desktop', 'browser', 'mobile'],
    country: 'GLOBAL',
    ageRating: '16+',
    approvalPercent: 87,
    activePlayers: 1920,
    totalVisits: 512000,
    maxPlayers: 16,
    sceneVariant: 'orbitRace',
    gallerySlides: ['orbitRace', 'sunlitTower'],
    continuePlaying: false,
    todaysPick: false,
    storeItems: [],
    badges: [],
    events: [],
    publicServers: [
      { id: 'srv-sa-1', name: 'ميدان 01', playerCount: 14, capacity: 16, isPrivate: false },
    ],
  },
  {
    id: 'mini-party-bay',
    titleAr: 'ميناء الألعاب الجماعية',
    titleEn: 'Party Harbor Games',
    creatorAr: 'دار الترفيه',
    creatorEn: 'Fun Harbor',
    descriptionAr: '12 لعبة مصغرة متتالية لـ 8 لاعبين في جلسة واحدة.',
    descriptionEn: '12 consecutive minigames for up to 8 players per match.',
    category: 'party',
    devices: ['mobile', 'browser', 'desktop'],
    country: 'EG',
    ageRating: '5+',
    approvalPercent: 93,
    activePlayers: 2890,
    totalVisits: 840000,
    maxPlayers: 32,
    sceneVariant: 'sunlitTower',
    gallerySlides: ['sunlitTower', 'skyObby'],
    continuePlaying: false,
    todaysPick: false,
    storeItems: [],
    badges: [],
    events: [],
    publicServers: [
      { id: 'srv-mp-1', name: 'بارتي 02', playerCount: 28, capacity: 32, isPrivate: false },
    ],
  },
  {
    id: 'desert-chronicles',
    titleAr: 'حكايات الواحة',
    titleEn: 'Oasis Chronicles',
    creatorAr: 'استوديو السراب',
    creatorEn: 'Mirage Works',
    descriptionAr: 'عالم تقمص أدوار واستكشاف مفتوح بمهام قصصية ومهارات حرفية.',
    descriptionEn: 'Open RPG exploration world with story quests and crafting skills.',
    category: 'rpg',
    devices: ['desktop', 'browser'],
    country: 'SA',
    ageRating: '18+',
    approvalPercent: 90,
    activePlayers: 1340,
    totalVisits: 395000,
    maxPlayers: 40,
    sceneVariant: 'cubeMaze',
    gallerySlides: ['cubeMaze', 'sunlitTower'],
    continuePlaying: false,
    todaysPick: false,
    storeItems: [],
    badges: [],
    events: [],
    publicServers: [
      { id: 'srv-dc-1', name: 'الواحة 01', playerCount: 29, capacity: 40, isPrivate: false },
    ],
  },
];

export const FRIENDS_PLAYING: FriendPlayingItem[] = [
  {
    id: 'fp-1',
    username: 'nadia_build',
    displayNameAr: 'نادية',
    displayNameEn: 'Nadia',
    experienceId: 'sunlit-tower',
    serverId: 'srv-st-1',
  },
  {
    id: 'fp-2',
    username: 'omar_sky',
    displayNameAr: 'عمر',
    displayNameEn: 'Omar',
    experienceId: 'sky-obby',
    serverId: 'srv-so-1',
  },
  {
    id: 'fp-3',
    username: 'lina_race',
    displayNameAr: 'لينا',
    displayNameEn: 'Lina',
    experienceId: 'orbit-race',
    serverId: 'srv-or-1',
  },
];

export const SEARCH_PLAYERS: SearchablePlayer[] = [
  { id: 'pl-1', username: 'nadia_build', displayNameAr: 'نادية', displayNameEn: 'Nadia', status: 'inGame' },
  { id: 'pl-2', username: 'omar_sky', displayNameAr: 'عمر', displayNameEn: 'Omar', status: 'inGame' },
  { id: 'pl-3', username: 'lina_race', displayNameAr: 'لينا', displayNameEn: 'Lina', status: 'online' },
  { id: 'pl-4', username: 'tarek_dev', displayNameAr: 'طارق', displayNameEn: 'Tarek', status: 'online' },
];

export const SEARCH_COMMUNITIES: SearchableCommunity[] = [
  { id: 'com-1', nameAr: 'مبدعو الساحات العربية', nameEn: 'Arab World Builders', membersCount: 14200 },
  { id: 'com-2', nameAr: 'نادي سباق المدار', nameEn: 'Orbit Racing League', membersCount: 6850 },
  { id: 'com-3', nameAr: 'تحدي الألغاز اليومي', nameEn: 'Daily Maze Solvers', membersCount: 4920 },
];

export const SEARCH_MARKET_ITEMS: SearchableMarketItem[] = [
  { id: 'mk-1', nameAr: 'سترة المعماري البيضاء', nameEn: 'Architect White Jacket', priceCoins: 180, categoryAr: 'ملابس', categoryEn: 'Clothing' },
  { id: 'mk-2', nameAr: 'نظارة التحديد السماوية', nameEn: 'Cyan Visor Glasses', priceCoins: 120, categoryAr: 'إكسسوارات', categoryEn: 'Accessories' },
  { id: 'mk-3', nameAr: 'خوذة المدار الخفيفة', nameEn: 'Orbit Light Helmet', priceCoins: 260, categoryAr: 'الرأس', categoryEn: 'Head' },
];

interface PlatformCatalogState {
  experiences: ExperienceRecord[];
  coins: number;
  hasPlus: boolean;
  ownedItemIds: string[];
  privateServersByExp: Record<string, ExperienceServerItem[]>;
  notifications: NotificationItem[];
  buyCoinsPackage: (amount: number) => void;
  togglePlus: () => void;
  purchaseStoreItem: (itemId: string, basePrice: number) => boolean;
  createPrivateServer: (
    expId: string,
    name: string,
    capacity: number,
    lockedToFriends: boolean,
  ) => boolean;
  markAllNotificationsRead: () => void;
}

export const usePlatformCatalogStore = create<PlatformCatalogState>((set, get) => ({
  experiences: INITIAL_EXPERIENCES,
  coins: 1250,
  hasPlus: false,
  ownedItemIds: [],
  privateServersByExp: {},
  notifications: [
    {
      id: 'n-1',
      kind: 'party',
      titleAr: 'دعوة حفلة من @nadia_build في ساحة البرج المشمسة',
      titleEn: 'Party invite from @nadia_build in Sunlit Tower Courtyard',
      timeAr: 'منذ دقيقتين',
      timeEn: '2m ago',
      read: false,
    },
    {
      id: 'n-2',
      kind: 'event',
      titleAr: 'تحدي البناء الجماعي يبدأ يوم الجمعة 8:00 مساءً',
      titleEn: 'Weekly Squad Build Jam starts Friday at 8:00 PM',
      timeAr: 'منذ ساعة',
      timeEn: '1h ago',
      read: false,
    },
    {
      id: 'n-3',
      kind: 'security',
      titleAr: 'تذكير أمان: فعّل التحقق الثنائي لحماية حسابك',
      titleEn: 'Security reminder: enable 2SV to protect your account',
      timeAr: 'اليوم',
      timeEn: 'Today',
      read: true,
    },
    {
      id: 'n-4',
      kind: 'community',
      titleAr: 'استطلاع جديد في مجتمع مبدعو الساحات العربية',
      titleEn: 'New poll posted in Arab World Builders',
      timeAr: 'أمس',
      timeEn: 'Yesterday',
      read: true,
    },
  ],

  buyCoinsPackage: (amount) =>
    set((state) => ({
      coins: state.coins + amount,
    })),

  togglePlus: () =>
    set((state) => ({
      hasPlus: !state.hasPlus,
    })),

  purchaseStoreItem: (itemId, basePrice) => {
    const state = get();
    if (state.ownedItemIds.includes(itemId)) return true;
    const finalPrice = state.hasPlus ? Math.round(basePrice * 0.9) : basePrice;
    if (state.coins < finalPrice) return false;
    set({
      coins: state.coins - finalPrice,
      ownedItemIds: [...state.ownedItemIds, itemId],
    });
    return true;
  },

  createPrivateServer: (expId, name, capacity, lockedToFriends) => {
    const state = get();
    const cost = state.hasPlus ? 0 : 100;
    if (state.coins < cost) return false;
    const clampedCap = Math.max(2, Math.min(50, Math.floor(capacity)));
    const existing = state.privateServersByExp[expId] ?? [];
    const newServer: ExperienceServerItem = {
      id: `priv-${Date.now()}`,
      name: name.trim() || 'Private Server',
      playerCount: 1,
      capacity: clampedCap,
      isPrivate: true,
      lockedToFriends,
    };
    set({
      coins: state.coins - cost,
      privateServersByExp: {
        ...state.privateServersByExp,
        [expId]: [newServer, ...existing],
      },
    });
    return true;
  },

  markAllNotificationsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    })),
}));
