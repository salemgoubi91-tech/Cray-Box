import type {
  GameDetailResponse,
  GameGenre,
  GameSortMode,
  HubFeedResponse,
} from '../shared/hubSchemas';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `فشل الطلب (${res.status}).`);
  }
  return data;
}

export async function fetchHubFeed(params: {
  sortBy: GameSortMode;
  genre?: GameGenre | 'all';
  query?: string;
  friendUids?: string[];
}): Promise<HubFeedResponse> {
  const qs = new URLSearchParams();
  qs.set('sort', params.sortBy);
  if (params.genre && params.genre !== 'all') qs.set('genre', params.genre);
  if (params.query?.trim()) qs.set('q', params.query.trim());
  if (params.friendUids && params.friendUids.length > 0) {
    qs.set('friendUids', params.friendUids.join(','));
  }
  const res = await fetch(`/api/hub/games?${qs.toString()}`);
  return parseJson<HubFeedResponse>(res);
}

export async function fetchGameDetail(
  gameId: string,
  friendUids: string[] = [],
): Promise<GameDetailResponse> {
  const qs = friendUids.length > 0 ? `?friendUids=${encodeURIComponent(friendUids.join(','))}` : '';
  const res = await fetch(`/api/hub/games/${encodeURIComponent(gameId)}${qs}`);
  return parseJson<GameDetailResponse>(res);
}

export async function fetchGameSceneJson(gameId: string): Promise<string> {
  const res = await fetch(`/api/hub/games/${encodeURIComponent(gameId)}/scene`);
  if (!res.ok) {
    throw new Error('تعذر تحميل مشهد اللعبة من الخادم.');
  }
  return res.text();
}

export async function recordGameVisit(gameId: string): Promise<{ gameId: string; visitCount: number }> {
  const res = await fetch(`/api/hub/games/${encodeURIComponent(gameId)}/visit`, {
    method: 'POST',
  });
  return parseJson<{ gameId: string; visitCount: number }>(res);
}
