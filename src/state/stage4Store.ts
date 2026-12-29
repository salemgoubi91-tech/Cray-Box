import { create } from 'zustand';
import {
  AvatarAttachmentSlot,
  AvatarConfig,
  DEFAULT_AVATAR_CONFIG,
} from '../client/avatar/schema';

export type FriendStatusGroup = 'inGame' | 'online' | 'request' | 'offline';

export interface SocialFriend {
  id: string;
  username: string;
  displayNameAr: string;
  displayNameEn: string;
  status: FriendStatusGroup;
  trusted: boolean;
  playingExperienceAr?: string;
  playingExperienceEn?: string;
}

export interface PartyMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  filtered?: boolean;
}

export interface SavedOutfit {
  id: string;
  name: string;
  config: AvatarConfig;
  savedAt: number;
}

export type MarketItemCategory = 'headFace' | 'clothing' | 'accessories' | 'emotes';

export interface MarketItem {
  id: string;
  category: MarketItemCategory;
  nameAr: string;
  nameEn: string;
  creatorAr: string;
  creatorEn: string;
  priceCoins: number;
  accentHex: string;
  applyPatch?: {
    slot?: AvatarAttachmentSlot;
    presetId?: string;
    shirtId?: string;
    pantsId?: string;
    tshirtId?: string;
    skinHex?: string;
  };
}

export type PublishStatus = 'published' | 'draft' | 'review';
export type CreatorAgeRating = '5+' | '9+' | '12+' | '16+' | '18+';

export interface CreatorEvent {
  id: string;
  title: string;
  schedule: string;
  ticketPrice: number;
  ticketsSold: number;
}

export interface CreatorExperience {
  id: string;
  titleAr: string;
  titleEn: string;
  category: 'building' | 'adventure' | 'puzzle' | 'racing' | 'party' | 'action' | 'survival' | 'rpg' | 'music';
  status: PublishStatus;
  ageRating: CreatorAgeRating;
  ccu: number;
  visits: number;
  maxPlayers: number;
  events: CreatorEvent[];
}

const MAX_OUTFITS = 25;
const MAX_PARTY_SIZE = 6;
const OUTFITS_STORAGE_KEY = 'craybox-stage4-outfits';

const STRICT_CHAT_FILTER_RE = /(http:\/\/|https:\/\/|www\.|\b(spam|hack|cheat|idiot|stupid|scam|hate|kill)\b|شتيمة|احتيال|رابط)/i;

export function filterPartyMessage(raw: string, strictMode: boolean): {
  allowed: boolean;
  sanitized: string;
  wasFiltered: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { allowed: false, sanitized: '', wasFiltered: false };
  }
  if (STRICT_CHAT_FILTER_RE.test(trimmed)) {
    if (strictMode) {
      return { allowed: false, sanitized: '', wasFiltered: true };
    }
    return {
      allowed: true,
      sanitized: trimmed.replace(STRICT_CHAT_FILTER_RE, '***'),
      wasFiltered: true,
    };
  }
  return { allowed: true, sanitized: trimmed.slice(0, 180), wasFiltered: false };
}

function readStoredOutfits(): SavedOutfit[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OUTFITS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedOutfit[];
    if (Array.isArray(parsed)) {
      return parsed.slice(0, MAX_OUTFITS);
    }
  } catch {
    // Ignore storage read errors.
  }
  return [];
}

function persistOutfits(outfits: SavedOutfit[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OUTFITS_STORAGE_KEY, JSON.stringify(outfits.slice(0, MAX_OUTFITS)));
  } catch {
    // Ignore storage write errors.
  }
}

export const INITIAL_FRIENDS: SocialFriend[] = [
  {
    id: 'fr-nadia',
    username: 'nadia_build',
    displayNameAr: 'نادية',
    displayNameEn: 'Nadia',
    status: 'inGame',
    trusted: true,
    playingExperienceAr: 'ساحة البرج المشمسة',
    playingExperienceEn: 'Sunlit Tower Courtyard',
  },
  {
    id: 'fr-omar',
    username: 'omar_sky',
    displayNameAr: 'عمر',
    displayNameEn: 'Omar',
    status: 'inGame',
    trusted: true,
    playingExperienceAr: 'جزيرة القفز السماوية',
    playingExperienceEn: 'Skyline Obby',
  },
  {
    id: 'fr-lina',
    username: 'lina_race',
    displayNameAr: 'لينا',
    displayNameEn: 'Lina',
    status: 'online',
    trusted: false,
  },
  {
    id: 'fr-tarek',
    username: 'tarek_dev',
    displayNameAr: 'طارق',
    displayNameEn: 'Tarek',
    status: 'request',
    trusted: false,
  },
  {
    id: 'fr-sami',
    username: 'sami_craft',
    displayNameAr: 'سامي',
    displayNameEn: 'Sami',
    status: 'offline',
    trusted: true,
  },
];

export const MARKET_CATALOG: MarketItem[] = [
  {
    id: 'mk-hat-crown',
    category: 'headFace',
    nameAr: 'تاج ذهبي',
    nameEn: 'Golden Crown',
    creatorAr: 'استوديو كراي',
    creatorEn: 'Cray Studio',
    priceCoins: 280,
    accentHex: '#D9820B',
    applyPatch: { slot: 'Hat', presetId: 'golden_crown' },
  },
  {
    id: 'mk-hat-helmet',
    category: 'headFace',
    nameAr: 'خوذة البنّاء',
    nameEn: 'Builder Helmet',
    creatorAr: 'نادي البناة',
    creatorEn: 'Builders Club',
    priceCoins: 140,
    accentHex: '#2B7BB9',
    applyPatch: { slot: 'Hat', presetId: 'builder_helmet' },
  },
  {
    id: 'mk-hair-teal',
    category: 'headFace',
    nameAr: 'تسريحة فيروزية',
    nameEn: 'Teal Quiff Hair',
    creatorAr: 'دار المظهر',
    creatorEn: 'Look Studio',
    priceCoins: 120,
    accentHex: '#00A8C6',
    applyPatch: { slot: 'Hair', presetId: 'teal_quiff' },
  },
  {
    id: 'mk-shirt-varsity',
    category: 'clothing',
    nameAr: 'جاكيت كراي الجامعي',
    nameEn: 'Cray Varsity Jacket',
    creatorAr: 'استوديو نادية',
    creatorEn: 'Nadia Studio',
    priceCoins: 180,
    accentHex: '#FF3B5C',
    applyPatch: { shirtId: 'cray_varsity' },
  },
  {
    id: 'mk-shirt-hoodie',
    category: 'clothing',
    nameAr: 'هودي أزرق هادئ',
    nameEn: 'Cobalt Hoodie',
    creatorAr: 'فريق عمر',
    creatorEn: 'Omar Team',
    priceCoins: 150,
    accentHex: '#2B7BB9',
    applyPatch: { shirtId: 'cobalt_hoodie' },
  },
  {
    id: 'mk-pants-cargo',
    category: 'clothing',
    nameAr: 'بنطال كارغو زيتي',
    nameEn: 'Olive Cargo Pants',
    creatorAr: 'مختبر كراي',
    creatorEn: 'Cray Lab',
    priceCoins: 110,
    accentHex: '#1F9D63',
    applyPatch: { pantsId: 'cargo_olive' },
  },
  {
    id: 'mk-acc-jetpack',
    category: 'accessories',
    nameAr: 'حقيبة نفاثة خفيفة',
    nameEn: 'Compact Jetpack',
    creatorAr: 'مختبر كراي',
    creatorEn: 'Cray Lab',
    priceCoins: 320,
    accentHex: '#FF3B5C',
    applyPatch: { slot: 'Back', presetId: 'jetpack' },
  },
  {
    id: 'mk-acc-wings',
    category: 'accessories',
    nameAr: 'أجنحة سماوية',
    nameEn: 'Sky Wings',
    creatorAr: 'استوديو نادية',
    creatorEn: 'Nadia Studio',
    priceCoins: 350,
    accentHex: '#00A8C6',
    applyPatch: { slot: 'Back', presetId: 'star_wings' },
  },
  {
    id: 'mk-acc-lantern',
    category: 'accessories',
    nameAr: 'فانوس المنارة',
    nameEn: 'Beacon Lantern',
    creatorAr: 'نادي البناة',
    creatorEn: 'Builders Club',
    priceCoins: 190,
    accentHex: '#D9820B',
    applyPatch: { slot: 'Grip', presetId: 'beacon_lantern' },
  },
  {
    id: 'mk-em-wave',
    category: 'emotes',
    nameAr: 'تحية سريعة',
    nameEn: 'Quick Salute Emote',
    creatorAr: 'استوديو كراي',
    creatorEn: 'Cray Studio',
    priceCoins: 90,
    accentHex: '#1F9D63',
  },
];

export const INITIAL_CREATOR_EXPERIENCES: CreatorExperience[] = [
  {
    id: 'sunlit-tower',
    titleAr: 'ساحة البرج المشمسة',
    titleEn: 'Sunlit Tower Courtyard',
    category: 'building',
    status: 'published',
    ageRating: '9+',
    ccu: 4200,
    visits: 1480000,
    maxPlayers: 50,
    events: [
      {
        id: 'cev-1',
        title: 'تحدي البناء الجماعي الأسبوعي',
        schedule: 'الجمعة · 8:00 م',
        ticketPrice: 50,
        ticketsSold: 312,
      },
    ],
  },
  {
    id: 'sky-obby',
    titleAr: 'جزيرة القفز السماوية',
    titleEn: 'Skyline Obby',
    category: 'adventure',
    status: 'published',
    ageRating: '5+',
    ccu: 3100,
    visits: 980000,
    maxPlayers: 40,
    events: [
      {
        id: 'cev-2',
        title: 'سباق الزمن السماوي',
        schedule: 'السبت · 7:00 م',
        ticketPrice: 0,
        ticketsSold: 840,
      },
    ],
  },
  {
    id: 'cloud-sandbox',
    titleAr: 'مختبر السحاب التجريبي',
    titleEn: 'Cloud Sandbox Lab',
    category: 'puzzle',
    status: 'draft',
    ageRating: '9+',
    ccu: 0,
    visits: 120,
    maxPlayers: 20,
    events: [],
  },
];

interface Stage4State {
  // Social & Party
  friends: SocialFriend[];
  partyMemberIds: string[];
  partyVoiceEnabled: boolean;
  partyMessages: PartyMessage[];
  sendFriendRequest: (username: string) => 'sent' | 'exists';
  acceptFriendRequest: (id: string) => void;
  declineFriendRequest: (id: string) => void;
  toggleTrustedFriend: (id: string) => void;
  inviteToParty: (friendId: string) => boolean;
  removeFromParty: (friendId: string) => void;
  togglePartyVoice: () => void;
  addPartyMessage: (sender: string, text: string, filtered?: boolean) => void;

  // Avatar & Marketplace
  avatarConfig: AvatarConfig;
  savedOutfits: SavedOutfit[];
  ownedMarketIds: string[];
  setAvatarConfig: (next: AvatarConfig) => void;
  patchAvatarConfig: (updater: (prev: AvatarConfig) => AvatarConfig) => void;
  saveCurrentOutfit: (name: string) => boolean;
  loadOutfit: (id: string) => void;
  deleteOutfit: (id: string) => void;
  markMarketItemOwned: (id: string) => void;

  // Creator Hub
  creatorExperiences: CreatorExperience[];
  createExperience: (params: {
    title: string;
    category: CreatorExperience['category'];
    ageRating: CreatorAgeRating;
    maxPlayers: number;
  }) => void;
  toggleExperienceStatus: (id: string) => void;
  updateExperienceAgeRating: (id: string, rating: CreatorAgeRating) => void;
  addExperienceEvent: (expId: string, event: Omit<CreatorEvent, 'id' | 'ticketsSold'>) => void;
  removeExperienceEvent: (expId: string, eventId: string) => void;
}

export const useStage4Store = create<Stage4State>((set, get) => ({
  friends: INITIAL_FRIENDS,
  partyMemberIds: ['fr-nadia'],
  partyVoiceEnabled: false,
  partyMessages: [
    {
      id: 'pm-1',
      sender: 'nadia_build',
      text: 'جاهزون لجولة البناء في ساحة البرج؟',
      time: '10:42',
    },
  ],

  sendFriendRequest: (rawUsername) => {
    const clean = rawUsername.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return 'exists';
    const existing = get().friends.some((f) => f.username.toLowerCase() === clean);
    if (existing) return 'exists';
    const created: SocialFriend = {
      id: `fr-${Date.now()}`,
      username: clean,
      displayNameAr: clean,
      displayNameEn: clean,
      status: 'request',
      trusted: false,
    };
    set((state) => ({ friends: [created, ...state.friends] }));
    return 'sent';
  },

  acceptFriendRequest: (id) =>
    set((state) => ({
      friends: state.friends.map((f) => (f.id === id ? { ...f, status: 'online' } : f)),
    })),

  declineFriendRequest: (id) =>
    set((state) => ({
      friends: state.friends.filter((f) => f.id !== id),
    })),

  toggleTrustedFriend: (id) =>
    set((state) => ({
      friends: state.friends.map((f) => (f.id === id ? { ...f, trusted: !f.trusted } : f)),
    })),

  inviteToParty: (friendId) => {
    const state = get();
    if (state.partyMemberIds.includes(friendId)) return true;
    // Max 6 players including current user -> max 5 invited friends
    if (state.partyMemberIds.length >= MAX_PARTY_SIZE - 1) return false;
    set({ partyMemberIds: [...state.partyMemberIds, friendId] });
    return true;
  },

  removeFromParty: (friendId) =>
    set((state) => ({
      partyMemberIds: state.partyMemberIds.filter((id) => id !== friendId),
    })),

  togglePartyVoice: () =>
    set((state) => ({ partyVoiceEnabled: !state.partyVoiceEnabled })),

  addPartyMessage: (sender, text, filtered = false) => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    set((state) => ({
      partyMessages: [
        ...state.partyMessages,
        { id: `pm-${Date.now()}`, sender, text, time, filtered },
      ],
    }));
  },

  avatarConfig: structuredClone(DEFAULT_AVATAR_CONFIG),
  savedOutfits: readStoredOutfits(),
  ownedMarketIds: ['mk-hat-helmet', 'mk-shirt-hoodie'],

  setAvatarConfig: (next) => set({ avatarConfig: structuredClone(next) }),

  patchAvatarConfig: (updater) =>
    set((state) => ({
      avatarConfig: updater(structuredClone(state.avatarConfig)),
    })),

  saveCurrentOutfit: (rawName) => {
    const state = get();
    if (state.savedOutfits.length >= MAX_OUTFITS) return false;
    const outfit: SavedOutfit = {
      id: `outfit-${Date.now()}`,
      name: rawName.trim() || `Look ${state.savedOutfits.length + 1}`,
      config: structuredClone(state.avatarConfig),
      savedAt: Date.now(),
    };
    const next = [outfit, ...state.savedOutfits].slice(0, MAX_OUTFITS);
    persistOutfits(next);
    set({ savedOutfits: next });
    return true;
  },

  loadOutfit: (id) => {
    const found = get().savedOutfits.find((o) => o.id === id);
    if (found) {
      set({ avatarConfig: structuredClone(found.config) });
    }
  },

  deleteOutfit: (id) => {
    const next = get().savedOutfits.filter((o) => o.id !== id);
    persistOutfits(next);
    set({ savedOutfits: next });
  },

  markMarketItemOwned: (id) =>
    set((state) => ({
      ownedMarketIds: state.ownedMarketIds.includes(id)
        ? state.ownedMarketIds
        : [...state.ownedMarketIds, id],
    })),

  creatorExperiences: INITIAL_CREATOR_EXPERIENCES,

  createExperience: ({ title, category, ageRating, maxPlayers }) => {
    const clean = title.trim();
    if (!clean) return;
    const created: CreatorExperience = {
      id: `exp-${Date.now()}`,
      titleAr: clean,
      titleEn: clean,
      category,
      status: 'draft',
      ageRating,
      ccu: 0,
      visits: 0,
      maxPlayers: Math.max(2, Math.min(50, Math.floor(maxPlayers))),
      events: [],
    };
    set((state) => ({
      creatorExperiences: [created, ...state.creatorExperiences],
    }));
  },

  toggleExperienceStatus: (id) =>
    set((state) => ({
      creatorExperiences: state.creatorExperiences.map((exp) =>
        exp.id === id
          ? {
              ...exp,
              status: exp.status === 'published' ? 'draft' : 'published',
            }
          : exp,
      ),
    })),

  updateExperienceAgeRating: (id, rating) =>
    set((state) => ({
      creatorExperiences: state.creatorExperiences.map((exp) =>
        exp.id === id ? { ...exp, ageRating: rating } : exp,
      ),
    })),

  addExperienceEvent: (expId, event) =>
    set((state) => ({
      creatorExperiences: state.creatorExperiences.map((exp) =>
        exp.id === expId
          ? {
              ...exp,
              events: [
                ...exp.events,
                {
                  ...event,
                  id: `cev-${Date.now()}`,
                  ticketsSold: 0,
                },
              ],
            }
          : exp,
      ),
    })),

  removeExperienceEvent: (expId, eventId) =>
    set((state) => ({
      creatorExperiences: state.creatorExperiences.map((exp) =>
        exp.id === expId
          ? {
              ...exp,
              events: exp.events.filter((ev) => ev.id !== eventId),
            }
          : exp,
      ),
    })),
}));
