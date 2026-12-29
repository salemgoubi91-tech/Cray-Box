import { create } from 'zustand';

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

interface PlatformCatalogState {
  experiences: ExperienceRecord[];
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
}

/**
 * Clean catalog store with zero bundled/demo maps, fake coins, fake players,
 * fake communities, or seeded notifications.
 */
export const usePlatformCatalogStore = create<PlatformCatalogState>((set) => ({
  experiences: [],
  notifications: [],

  markAllNotificationsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    })),
}));
