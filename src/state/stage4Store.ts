import { create } from 'zustand';
import {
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

interface Stage4State {
  // Social & Party (starts genuinely empty — zero mock friends/messages)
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

  // Avatar & locally saved outfits
  avatarConfig: AvatarConfig;
  savedOutfits: SavedOutfit[];
  setAvatarConfig: (next: AvatarConfig) => void;
  patchAvatarConfig: (updater: (prev: AvatarConfig) => AvatarConfig) => void;
  saveCurrentOutfit: (name: string) => boolean;
  loadOutfit: (id: string) => void;
  deleteOutfit: (id: string) => void;
}

export const useStage4Store = create<Stage4State>((set, get) => ({
  friends: [],
  partyMemberIds: [],
  partyVoiceEnabled: false,
  partyMessages: [],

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
}));
