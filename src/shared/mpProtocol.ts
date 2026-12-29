import { z } from 'zod';
import { AvatarConfigSchema } from '../client/avatar/schema.ts';

export const DEFAULT_GAME_ID = 'sunlit-courtyard';
export const DEFAULT_GAME_VERSION = 'v1';
export const DEFAULT_ROOM_CAPACITY = 24;

export const MP_WS_PATH = '/ws/game';
export const TICKET_TTL_SECONDS = 60;
export const SERVER_TICK_HZ = 20;
export const CLIENT_SEND_HZ = 20;
export const UNRELIABLE_MAX_BYTES = 1000;
export const MAX_REMOTE_EVENTS_PER_SEC = 500;
export const CHAT_MAX_LEN = 180;
export const CHAT_MIN_INTERVAL_MS = 600;
export const CHAT_WINDOW_MS = 5000;
export const CHAT_MAX_PER_WINDOW = 4;

export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{3,40}$/;

export const MovementViolationSchema = z.enum([
  'ok',
  'invalid_coords',
  'teleport',
  'speed',
  'gravity',
  'noclip',
  'oob',
]);
export type MovementViolation = z.infer<typeof MovementViolationSchema>;

export const Vec3Schema = z.object({
  x: z.number().finite().min(-500).max(500),
  y: z.number().finite().min(-100).max(300),
  z: z.number().finite().min(-500).max(500),
});

export const EmoteKindSchema = z.enum(['wave', 'cheer', 'ping']);
export type EmoteKind = z.infer<typeof EmoteKindSchema>;

export const RemotePlayerStateSchema = z.object({
  playerId: z.string().min(1).max(128),
  username: z.string().min(1).max(32),
  displayName: z.string().min(1).max(32),
  isGuest: z.boolean(),
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
  vx: z.number().finite(),
  vy: z.number().finite(),
  vz: z.number().finite(),
  yaw: z.number().finite(),
  grounded: z.boolean(),
  running: z.boolean(),
  avatar: AvatarConfigSchema,
});
export type RemotePlayerState = z.infer<typeof RemotePlayerStateSchema>;

// Compact tick snapshot state (avatar sent on join/change to keep snapshots tiny)
export const PlayerTickStateSchema = z.object({
  id: z.string().min(1).max(128),
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
  vx: z.number().finite(),
  vy: z.number().finite(),
  vz: z.number().finite(),
  yaw: z.number().finite(),
  g: z.boolean(), // grounded
  r: z.boolean(), // running
  seq: z.number().int().nonnegative(),
});
export type PlayerTickState = z.infer<typeof PlayerTickStateSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().min(1).max(64),
  senderId: z.string().min(1).max(128),
  username: z.string().min(1).max(32),
  displayName: z.string().min(1).max(32),
  text: z.string().min(1).max(CHAT_MAX_LEN),
  filtered: z.boolean(),
  timestampMs: z.number().int().nonnegative(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

// --- Client → Server WebSocket Messages ---
export const ClientInputMsgSchema = z.object({
  type: z.literal('input'),
  seq: z.number().int().nonnegative().max(1_000_000_000),
  moveX: z.number().finite().min(-1).max(1),
  moveZ: z.number().finite().min(-1).max(1),
  yaw: z.number().finite().min(-100).max(100),
  jump: z.boolean(),
  running: z.boolean(),
  dt: z.number().finite().min(0.001).max(0.25),
  claimedPos: Vec3Schema,
});

export const ClientAvatarMsgSchema = z.object({
  type: z.literal('avatar'),
  avatar: AvatarConfigSchema,
});

export const ClientChatMsgSchema = z.object({
  type: z.literal('chat:send'),
  text: z.string().min(1).max(CHAT_MAX_LEN + 40),
});

export const ClientRespawnMsgSchema = z.object({
  type: z.literal('respawn'),
});

// Explicit reliable RemoteEvent envelope (rate-limited ≤500/s)
export const ClientRemoteReliableMsgSchema = z.object({
  type: z.literal('remote:reliable'),
  name: z.string().min(1).max(40).regex(/^[a-zA-Z0-9_:.-]+$/),
  payload: z.record(z.string(), z.unknown()),
});

// Explicit unreliable RemoteEvent envelope (≤1000 bytes UTF-8)
export const ClientRemoteUnreliableMsgSchema = z.object({
  type: z.literal('remote:unreliable'),
  name: z.string().min(1).max(40).regex(/^[a-zA-Z0-9_:.-]+$/),
  payload: z.record(z.string(), z.unknown()),
});

export const ClientWsMessageSchema = z.discriminatedUnion('type', [
  ClientInputMsgSchema,
  ClientAvatarMsgSchema,
  ClientChatMsgSchema,
  ClientRespawnMsgSchema,
  ClientRemoteReliableMsgSchema,
  ClientRemoteUnreliableMsgSchema,
]);
export type ClientWsMessage = z.infer<typeof ClientWsMessageSchema>;

// --- Server → Client WebSocket Messages ---
export const ServerWsMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('welcome'),
    selfId: z.string(),
    roomId: z.string(),
    gameId: z.string(),
    version: z.string(),
    serverTimeMs: z.number(),
    players: z.array(RemotePlayerStateSchema),
    recentChat: z.array(ChatMessageSchema),
  }),
  z.object({
    type: z.literal('snapshot'),
    tick: z.number().int().nonnegative(),
    serverTimeMs: z.number(),
    players: z.array(PlayerTickStateSchema),
  }),
  z.object({
    type: z.literal('player:joined'),
    player: RemotePlayerStateSchema,
  }),
  z.object({
    type: z.literal('player:left'),
    playerId: z.string(),
  }),
  z.object({
    type: z.literal('player:avatar'),
    playerId: z.string(),
    avatar: AvatarConfigSchema,
  }),
  z.object({
    type: z.literal('correction'),
    seq: z.number().int().nonnegative(),
    reason: MovementViolationSchema,
    x: z.number().finite(),
    y: z.number().finite(),
    z: z.number().finite(),
    vy: z.number().finite(),
    grounded: z.boolean(),
    violationCount: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal('chat:message'),
    message: ChatMessageSchema,
  }),
  z.object({
    type: z.literal('chat:rate_limited'),
    retryAfterMs: z.number().int().nonnegative(),
    reason: z.enum(['cooldown', 'window', 'empty']),
  }),
  z.object({
    type: z.literal('remote:reliable'),
    fromId: z.string(),
    name: z.string(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    type: z.literal('remote:unreliable'),
    fromId: z.string(),
    name: z.string(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    type: z.literal('event:dropped'),
    channel: z.enum(['reliable', 'unreliable']),
    reason: z.enum(['rate_limit', 'payload_too_large']),
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
  }),
]);
export type ServerWsMessage = z.infer<typeof ServerWsMessageSchema>;

// --- REST Ticket Request / Response ---
export const TicketRequestSchema = z.object({
  gameId: z.string().regex(SAFE_ID_PATTERN).default(DEFAULT_GAME_ID),
  version: z.string().regex(SAFE_ID_PATTERN).default(DEFAULT_GAME_VERSION),
  roomId: z.string().regex(ROOM_ID_PATTERN).optional(),
  guestName: z.string().trim().min(1).max(24).optional(),
  uid: z.string().regex(/^[a-zA-Z0-9_-]{3,128}$/).optional(),
  username: z.string().trim().min(3).max(20).regex(/^[a-z0-9_]+$/).optional(),
  displayName: z.string().trim().min(1).max(32).optional(),
  avatar: AvatarConfigSchema.optional(),
});
export type TicketRequest = z.infer<typeof TicketRequestSchema>;

export interface TicketResponse {
  ticket: string;
  playerId: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  gameId: string;
  version: string;
  roomId: string;
  expiresAtMs: number;
  wsPath: string;
}

export interface RoomSummary {
  roomId: string;
  gameId: string;
  version: string;
  playerCount: number;
  capacity: number;
}

export function makeRoomKey(gameId: string, version: string, roomId: string): string {
  return `${gameId}:${version}:${roomId}`;
}

export function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).byteLength;
}
