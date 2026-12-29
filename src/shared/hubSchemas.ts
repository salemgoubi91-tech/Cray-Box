import { z } from 'zod';
import { SAFE_ID_PATTERN } from './mpProtocol.ts';

export const GameGenreSchema = z.enum(['hangout', 'obby', 'showcase', 'arena']);
export type GameGenre = z.infer<typeof GameGenreSchema>;

export const GameVisibilitySchema = z.enum(['public', 'friends', 'private']);
export type GameVisibility = z.infer<typeof GameVisibilitySchema>;

export const GameSortModeSchema = z.enum(['players', 'visits', 'trending']);
export type GameSortMode = z.infer<typeof GameSortModeSchema>;

export const ThumbnailThemeSchema = z.enum(['courtyard', 'skybridge', 'bazaar', 'arena', 'studio']);
export type ThumbnailTheme = z.infer<typeof ThumbnailThemeSchema>;

export const GameListingSchema = z.object({
  id: z.string().regex(SAFE_ID_PATTERN),
  titleAr: z.string().min(1).max(60),
  titleEn: z.string().min(1).max(60),
  descriptionAr: z.string().min(1).max(300),
  genre: GameGenreSchema,
  genreLabelAr: z.string().min(1).max(32),
  creatorId: z.string().min(2).max(128),
  creatorName: z.string().min(1).max(60),
  maxPlayers: z.number().int().min(1).max(100),
  visibility: GameVisibilitySchema,
  visitCount: z.number().int().min(0),
  activePlayers: z.number().int().min(0),
  version: z.string().min(1).max(24),
  thumbnailTheme: ThumbnailThemeSchema,
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  gamePassIds: z.array(z.string()),
  tags: z.array(z.string()),
  updatedAtMs: z.number().int().nonnegative(),
});
export type GameListing = z.infer<typeof GameListingSchema>;

export const FriendActiveSessionSchema = z.object({
  uid: z.string(),
  username: z.string(),
  displayName: z.string(),
  gameId: z.string(),
  gameTitleAr: z.string(),
  roomId: z.string(),
  version: z.string(),
});
export type FriendActiveSession = z.infer<typeof FriendActiveSessionSchema>;

export const HubRoomSummarySchema = z.object({
  roomId: z.string(),
  gameId: z.string(),
  version: z.string(),
  playerCount: z.number().int().min(0),
  capacity: z.number().int().min(1),
});
export type HubRoomSummary = z.infer<typeof HubRoomSummarySchema>;

export const HubFeedResponseSchema = z.object({
  games: z.array(GameListingSchema),
  totalActivePlayers: z.number().int().min(0),
  sortBy: GameSortModeSchema,
  friendsPlaying: z.array(FriendActiveSessionSchema),
});
export type HubFeedResponse = z.infer<typeof HubFeedResponseSchema>;

export const GameDetailResponseSchema = z.object({
  game: GameListingSchema,
  rooms: z.array(HubRoomSummarySchema),
  friendsInGame: z.array(FriendActiveSessionSchema),
});
export type GameDetailResponse = z.infer<typeof GameDetailResponseSchema>;

export function computeTrendingScore(game: Pick<GameListing, 'activePlayers' | 'visitCount'>): number {
  return game.activePlayers * 50 + Math.log10(Math.max(1, game.visitCount + 1)) * 100;
}

export function sortDiscoveryGames(
  games: ReadonlyArray<GameListing>,
  sortBy: GameSortMode,
  genre: GameGenre | 'all' = 'all',
  query = '',
): GameListing[] {
  const q = query.trim().toLowerCase();
  const filtered = games.filter((g) => {
    if (genre !== 'all' && g.genre !== genre) return false;
    if (!q) return true;
    return (
      g.titleAr.toLowerCase().includes(q) ||
      g.titleEn.toLowerCase().includes(q) ||
      g.descriptionAr.toLowerCase().includes(q) ||
      g.creatorName.toLowerCase().includes(q) ||
      g.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'players') {
      if (b.activePlayers !== a.activePlayers) return b.activePlayers - a.activePlayers;
      if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
      return a.titleAr.localeCompare(b.titleAr, 'ar');
    }
    if (sortBy === 'visits') {
      if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
      if (b.activePlayers !== a.activePlayers) return b.activePlayers - a.activePlayers;
      return a.titleAr.localeCompare(b.titleAr, 'ar');
    }
    const diff = computeTrendingScore(b) - computeTrendingScore(a);
    if (Math.abs(diff) > 0.001) return diff;
    return b.activePlayers - a.activePlayers;
  });
}

export function filterVisibleGames(
  games: ReadonlyArray<GameListing>,
  viewer: { uid?: string | null; friendIds?: ReadonlySet<string> },
): GameListing[] {
  return games.filter((g) => {
    if (g.visibility === 'public') return true;
    if (viewer.uid && g.creatorId === viewer.uid) return true;
    if (g.visibility === 'friends') {
      return Boolean(viewer.friendIds?.has(g.creatorId));
    }
    return false;
  });
}

export function buildGameInviteUrl(origin: string, gameId: string, roomId?: string): string {
  const url = new URL(origin);
  url.searchParams.set('game', gameId);
  if (roomId && SAFE_ID_PATTERN.test(roomId)) {
    url.searchParams.set('room', roomId);
  }
  url.searchParams.set('autostart', '1');
  return url.toString();
}
