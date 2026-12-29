import type { RoomSummary } from '../src/shared/mpProtocol.ts';

export interface PlayerRoomPresence {
  uid: string;
  username: string;
  displayName: string;
  gameId: string;
  version: string;
  roomId: string;
  updatedAtMs: number;
}

/**
 * Abstraction layer so room registry, presence, and rate limits can later
 * move from single-instance memory to Redis without changing room logic.
 */
export interface IRoomRegistry<TRoom> {
  get(roomKey: string): TRoom | undefined;
  set(roomKey: string, room: TRoom): void;
  delete(roomKey: string): void;
  values(): IterableIterator<TRoom>;
  listSummaries(gameId?: string, version?: string): RoomSummary[];
}

export interface IPresenceDirectory {
  setPlayerRoom(entry: PlayerRoomPresence): void;
  removePlayer(uid: string, roomId?: string): void;
  getPlayerRoom(uid: string): PlayerRoomPresence | null;
  getMany(uids: string[]): Record<string, PlayerRoomPresence>;
}

export interface RateCheckResult {
  allowed: boolean;
  retryAfterMs: number;
}

export interface IRateLimiter {
  consumeEvent(clientId: string, maxPerSec: number, nowMs?: number): RateCheckResult;
  consumeChat(
    clientId: string,
    minIntervalMs: number,
    windowMs: number,
    maxPerWindow: number,
    nowMs?: number,
  ): { allowed: boolean; retryAfterMs: number; reason: 'ok' | 'cooldown' | 'window' };
  clear(clientId: string): void;
}

export class InMemoryRoomRegistry<TRoom extends { getSummary: () => RoomSummary }>
  implements IRoomRegistry<TRoom>
{
  private readonly rooms = new Map<string, TRoom>();

  public get(roomKey: string): TRoom | undefined {
    return this.rooms.get(roomKey);
  }

  public set(roomKey: string, room: TRoom): void {
    this.rooms.set(roomKey, room);
  }

  public delete(roomKey: string): void {
    this.rooms.delete(roomKey);
  }

  public values(): IterableIterator<TRoom> {
    return this.rooms.values();
  }

  public listSummaries(gameId?: string, version?: string): RoomSummary[] {
    const out: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      const s = room.getSummary();
      if (gameId && s.gameId !== gameId) continue;
      if (version && s.version !== version) continue;
      out.push(s);
    }
    return out.sort((a, b) => b.playerCount - a.playerCount);
  }
}

export class InMemoryPresenceDirectory implements IPresenceDirectory {
  private readonly byUid = new Map<string, PlayerRoomPresence>();

  public setPlayerRoom(entry: PlayerRoomPresence): void {
    this.byUid.set(entry.uid, entry);
  }

  public removePlayer(uid: string, roomId?: string): void {
    const current = this.byUid.get(uid);
    if (!current) return;
    if (!roomId || current.roomId === roomId) {
      this.byUid.delete(uid);
    }
  }

  public getPlayerRoom(uid: string): PlayerRoomPresence | null {
    return this.byUid.get(uid) ?? null;
  }

  public getMany(uids: string[]): Record<string, PlayerRoomPresence> {
    const result: Record<string, PlayerRoomPresence> = {};
    for (const uid of uids.slice(0, 50)) {
      const found = this.byUid.get(uid);
      if (found) result[uid] = found;
    }
    return result;
  }
}

interface EventBucket {
  tokens: number;
  lastRefillMs: number;
}

interface ChatBucket {
  timestamps: number[];
  lastSentMs: number;
}

export class InMemoryRateLimiter implements IRateLimiter {
  private readonly eventBuckets = new Map<string, EventBucket>();
  private readonly chatBuckets = new Map<string, ChatBucket>();

  public consumeEvent(clientId: string, maxPerSec: number, nowMs = Date.now()): RateCheckResult {
    let bucket = this.eventBuckets.get(clientId);
    if (!bucket) {
      bucket = { tokens: maxPerSec, lastRefillMs: nowMs };
      this.eventBuckets.set(clientId, bucket);
    }
    const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
    bucket.tokens = Math.min(maxPerSec, bucket.tokens + elapsedSec * maxPerSec);
    bucket.lastRefillMs = nowMs;

    if (bucket.tokens < 1) {
      return {
        allowed: false,
        retryAfterMs: Math.max(10, Math.ceil(((1 - bucket.tokens) / maxPerSec) * 1000)),
      };
    }
    bucket.tokens -= 1;
    return { allowed: true, retryAfterMs: 0 };
  }

  public consumeChat(
    clientId: string,
    minIntervalMs: number,
    windowMs: number,
    maxPerWindow: number,
    nowMs = Date.now(),
  ): { allowed: boolean; retryAfterMs: number; reason: 'ok' | 'cooldown' | 'window' } {
    let bucket = this.chatBuckets.get(clientId);
    if (!bucket) {
      bucket = { timestamps: [], lastSentMs: 0 };
      this.chatBuckets.set(clientId, bucket);
    }

    const sinceLast = nowMs - bucket.lastSentMs;
    if (bucket.lastSentMs > 0 && sinceLast < minIntervalMs) {
      return {
        allowed: false,
        retryAfterMs: Math.ceil(minIntervalMs - sinceLast),
        reason: 'cooldown',
      };
    }

    const cutoff = nowMs - windowMs;
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    if (bucket.timestamps.length >= maxPerWindow) {
      const oldest = bucket.timestamps[0] ?? nowMs;
      return {
        allowed: false,
        retryAfterMs: Math.max(100, Math.ceil(oldest + windowMs - nowMs)),
        reason: 'window',
      };
    }

    bucket.timestamps.push(nowMs);
    bucket.lastSentMs = nowMs;
    return { allowed: true, retryAfterMs: 0, reason: 'ok' };
  }

  public clear(clientId: string): void {
    this.eventBuckets.delete(clientId);
    this.chatBuckets.delete(clientId);
  }
}
