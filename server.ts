import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import {
  ClientWsMessageSchema,
  DEFAULT_GAME_ID,
  DEFAULT_GAME_VERSION,
  makeRoomKey,
  MP_WS_PATH,
  SAFE_ID_PATTERN,
  TicketRequestSchema,
  type TicketResponse,
} from './src/shared/mpProtocol.ts';
import type { AvatarConfig } from './src/client/avatar/schema.ts';
import { GameRoom } from './server/gameRoom.ts';
import {
  InMemoryPresenceDirectory,
  InMemoryRateLimiter,
  InMemoryRoomRegistry,
} from './server/interfaces.ts';
import { ensureServerRapier } from './server/serverPhysics.ts';
import { TicketSigner } from './server/ticket.ts';
import { InMemoryEconomyStore } from './server/economyStore.ts';
import {
  BootstrapRequestSchema,
  BuyRequestSchema,
  BuyResaleRequestSchema,
  EconomyError,
  EquipRequestSchema,
  EscrowReleaseRequestSchema,
  ListResaleRequestSchema,
  SAFE_ECONOMY_ID_PATTERN,
} from './src/shared/economySchemas.ts';
import { HubRegistry } from './server/hubPlaces.ts';
import { InMemoryStudioStore, StudioError } from './server/studioStore.ts';
import { runIsolatedServerScript } from './server/scriptManager.ts';
import {
  CreateStudioPlaceRequestSchema,
  PublishPlaceRequestSchema,
  SaveDraftRequestSchema,
  sanitizeAndStripPlaceDocument,
} from './src/shared/studioSchemas.ts';
import {
  GameGenreSchema,
  GameSortModeSchema,
  sortDiscoveryGames,
  type FriendActiveSession,
} from './src/shared/hubSchemas.ts';

const PORT = Number(process.env.PORT || 3000);
const MAX_WS_MESSAGE_BYTES = 64 * 1024;
const DEFAULT_PUBLIC_ROOM_ID = 'courtyard-1';

const roomRegistry = new InMemoryRoomRegistry<GameRoom>();
const presenceDirectory = new InMemoryPresenceDirectory();
const rateLimiter = new InMemoryRateLimiter();
const ticketSigner = new TicketSigner(process.env.TICKET_SECRET);
const economyStore = new InMemoryEconomyStore();
const hubRegistry = new HubRegistry();
const studioStore = new InMemoryStudioStore(hubRegistry);
const pendingAvatars = new Map<string, AvatarConfig>();

function logServer(level: 'info' | 'warn' | 'error', scope: string, message: string, data?: Record<string, unknown>): void {
  const line = JSON.stringify({
    level,
    scope,
    message,
    ...(data ? { data } : {}),
    timestamp: new Date().toISOString(),
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

function getOrCreateRoom(gameId: string, version: string, roomId: string): GameRoom {
  const roomKey = makeRoomKey(gameId, version, roomId);
  let room = roomRegistry.get(roomKey);
  if (!room) {
    const placeJson = hubRegistry.getPlaceJson(gameId) ?? undefined;
    room = new GameRoom({
      roomKey,
      gameId,
      version,
      roomId,
      presence: presenceDirectory,
      rateLimiter,
      placeJson,
      onEmpty: (key) => {
        roomRegistry.delete(key);
        logServer('info', 'rooms', 'Room disposed (empty)', { roomKey: key });
      },
    });
    roomRegistry.set(roomKey, room);
    logServer('info', 'rooms', 'Room created', { roomKey });
  }
  return room;
}

function pickAvailableRoomId(gameId: string, version: string): string {
  const summaries = roomRegistry.listSummaries(gameId, version);
  const open = summaries.find((s) => s.playerCount < s.capacity);
  if (open) return open.roomId;
  return summaries.length === 0 ? DEFAULT_PUBLIC_ROOM_ID : `room-${crypto.randomBytes(3).toString('hex')}`;
}

async function startServer(): Promise<void> {
  await ensureServerRapier();
  logServer('info', 'physics', 'Server Rapier3D WASM ready');

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use('/api/studio', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomRegistry.listSummaries().length,
    });
  });

  // ---- Stage 6: Hub Discovery, Game Pages & Multi-Place Scenes ----
  const computeLiveCountsByGame = (): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const s of roomRegistry.listSummaries()) {
      counts.set(s.gameId, (counts.get(s.gameId) ?? 0) + s.playerCount);
    }
    return counts;
  };

  const resolveFriendSessions = (rawUids: unknown): FriendActiveSession[] => {
    if (typeof rawUids !== 'string' || !rawUids.trim()) return [];
    const uids = rawUids
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-zA-Z0-9_-]{3,128}$/.test(s))
      .slice(0, 50);
    const activeMap = presenceDirectory.getMany(uids);
    const out: FriendActiveSession[] = [];
    for (const uid of uids) {
      const info = activeMap[uid];
      if (!info) continue;
      const listing = hubRegistry.getListing(info.gameId);
      out.push({
        uid: info.uid,
        username: info.username,
        displayName: info.displayName,
        gameId: info.gameId,
        gameTitleAr: listing?.titleAr ?? info.gameId,
        roomId: info.roomId,
        version: info.version,
      });
    }
    return out;
  };

  app.get('/api/hub/games', (req, res) => {
    const sortParsed = GameSortModeSchema.safeParse(req.query.sort ?? 'players');
    const sortBy = sortParsed.success ? sortParsed.data : 'players';
    const genreRaw = typeof req.query.genre === 'string' ? req.query.genre : 'all';
    const genreParsed = GameGenreSchema.safeParse(genreRaw);
    const genre = genreParsed.success ? genreParsed.data : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';

    const liveCounts = computeLiveCountsByGame();
    let totalActivePlayers = 0;
    for (const c of liveCounts.values()) totalActivePlayers += c;

    const listings = hubRegistry.listListings(liveCounts);
    const sorted = sortDiscoveryGames(listings, sortBy, genre, q);
    const friendsPlaying = resolveFriendSessions(req.query.friendUids);

    res.json({
      games: sorted,
      totalActivePlayers,
      sortBy,
      friendsPlaying,
    });
  });

  app.get('/api/hub/games/:gameId', (req, res) => {
    const { gameId } = req.params;
    if (!SAFE_ID_PATTERN.test(gameId)) {
      res.status(400).json({ error: 'معرّف اللعبة غير صالح.' });
      return;
    }
    const liveCounts = computeLiveCountsByGame();
    const game = hubRegistry.getListing(gameId, liveCounts.get(gameId) ?? 0);
    if (!game) {
      res.status(404).json({ error: 'اللعبة غير موجودة.' });
      return;
    }
    const rooms = roomRegistry.listSummaries(gameId);
    const friendsInGame = resolveFriendSessions(req.query.friendUids).filter(
      (f) => f.gameId === gameId,
    );
    res.json({ game, rooms, friendsInGame });
  });

  app.get('/api/hub/games/:gameId/scene', (req, res) => {
    const { gameId } = req.params;
    if (!SAFE_ID_PATTERN.test(gameId)) {
      res.status(400).json({ error: 'معرّف اللعبة غير صالح.' });
      return;
    }
    const raw = hubRegistry.getPlaceJson(gameId);
    if (!raw) {
      res.status(404).json({ error: 'ملف المشهد غير موجود.' });
      return;
    }
    res.type('application/json').send(raw);
  });

  app.post('/api/hub/games/:gameId/visit', (req, res) => {
    const { gameId } = req.params;
    if (!SAFE_ID_PATTERN.test(gameId)) {
      res.status(400).json({ error: 'معرّف اللعبة غير صالح.' });
      return;
    }
    if (!hubRegistry.hasGame(gameId)) {
      res.status(404).json({ error: 'اللعبة غير موجودة.' });
      return;
    }
    const visitCount = hubRegistry.incrementVisit(gameId);
    res.json({ gameId, visitCount });
  });

  app.get('/api/multiplayer/rooms', (req, res) => {
    const gameId =
      typeof req.query.gameId === 'string' && SAFE_ID_PATTERN.test(req.query.gameId)
        ? req.query.gameId
        : DEFAULT_GAME_ID;
    const version =
      typeof req.query.version === 'string' && SAFE_ID_PATTERN.test(req.query.version)
        ? req.query.version
        : DEFAULT_GAME_VERSION;
    res.json({
      gameId,
      version,
      rooms: roomRegistry.listSummaries(gameId, version),
    });
  });

  app.get('/api/multiplayer/friends-rooms', (req, res) => {
    const rawUids = typeof req.query.uids === 'string' ? req.query.uids : '';
    const uids = rawUids
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-zA-Z0-9_-]{3,128}$/.test(s))
      .slice(0, 50);
    res.json({
      friends: presenceDirectory.getMany(uids),
    });
  });

  app.post('/api/multiplayer/ticket', (req, res) => {
    const parsed = TicketRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات طلب التذكرة غير صالحة.' });
      return;
    }

    const input = parsed.data;
    const isGuest = !input.uid;
    const shortId = crypto.randomBytes(3).toString('hex');
    const playerId = input.uid ?? `guest_${crypto.randomBytes(6).toString('hex')}`;
    const username = input.username ?? `guest_${shortId}`;
    const displayName = input.displayName ?? input.guestName ?? `زائر ${shortId.slice(0, 4)}`;
    const roomId = input.roomId ?? pickAvailableRoomId(input.gameId, input.version);

    const existingRoom = roomRegistry.get(makeRoomKey(input.gameId, input.version, roomId));
    if (existingRoom && existingRoom.isFull()) {
      res.status(409).json({ error: 'هذه الغرفة ممتلئة حالياً.' });
      return;
    }

    const { token, payload } = ticketSigner.issue({
      uid: playerId,
      username,
      displayName,
      isGuest,
      gameId: input.gameId,
      version: input.version,
      roomId,
    });

    if (input.avatar) {
      pendingAvatars.set(payload.tid, input.avatar);
      // Clean up unused pending avatar shortly after ticket expires
      setTimeout(() => pendingAvatars.delete(payload.tid), 70_000).unref?.();
    }

    const response: TicketResponse = {
      ticket: token,
      playerId,
      username,
      displayName,
      isGuest,
      gameId: input.gameId,
      version: input.version,
      roomId,
      expiresAtMs: payload.exp * 1000,
      wsPath: MP_WS_PATH,
    };
    res.json(response);
  });

  // ---- Stage 5: Authoritative Economy & Marketplace API ----
  const handleEconomyError = (res: express.Response, err: unknown): void => {
    if (err instanceof EconomyError) {
      res.status(err.httpStatus).json({ error: err.message, code: err.code });
      return;
    }
    logServer('error', 'economy', 'Unexpected economy error', {
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'حدث خطأ داخلي في نظام الاقتصاد.' });
  };

  app.get('/api/economy/catalog', async (req, res) => {
    const rawUid = typeof req.query.uid === 'string' ? req.query.uid : undefined;
    const uid = rawUid && SAFE_ECONOMY_ID_PATTERN.test(rawUid) ? rawUid : undefined;
    try {
      const snapshot = await economyStore.getCatalogSnapshot(uid);
      res.json(snapshot);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/bootstrap', async (req, res) => {
    const parsed = BootstrapRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات الحساب غير صالحة.' });
      return;
    }
    try {
      const account = await economyStore.bootstrapAccount(parsed.data.uid, parsed.data.displayName);
      res.json(account);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/buy', async (req, res) => {
    const parsed = BuyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات طلب الشراء غير صالحة.' });
      return;
    }
    try {
      // Never trusts price, balance, or split from client — server looks up catalog price directly.
      const result = await economyStore.purchaseAsset({
        buyerId: parsed.data.buyerId,
        buyerName: parsed.data.buyerName,
        assetId: parsed.data.assetId,
        idempotencyKey: parsed.data.idempotencyKey,
        saleKind: parsed.data.saleKind,
        gameId: parsed.data.gameId ?? null,
      });
      res.json(result);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/resale/list', async (req, res) => {
    const parsed = ListResaleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات عرض إعادة البيع غير صالحة.' });
      return;
    }
    try {
      const item = await economyStore.listLimitedForResale(parsed.data);
      res.json({ item });
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/resale/buy', async (req, res) => {
    const parsed = BuyResaleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات شراء النسخة المحدودة غير صالحة.' });
      return;
    }
    try {
      const result = await economyStore.purchaseResale({
        buyerId: parsed.data.buyerId,
        buyerName: parsed.data.buyerName,
        inventoryId: parsed.data.inventoryId,
        idempotencyKey: parsed.data.idempotencyKey,
        gameId: parsed.data.gameId ?? null,
      });
      res.json(result);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/equip', async (req, res) => {
    const parsed = EquipRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات طلب الارتداء غير صالحة.' });
      return;
    }
    try {
      const owns = await economyStore.ownsAsset(parsed.data.uid, parsed.data.assetId);
      if (!owns) {
        res.status(403).json({ error: 'يجب شراء العنصر قبل ارتدائه.', code: 'NOT_OWNER' });
        return;
      }
      const asset = await economyStore.getAsset(parsed.data.assetId);
      res.json({ ok: true, asset });
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.post('/api/economy/escrow/release', async (req, res) => {
    const parsed = EscrowReleaseRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'معلمات تحرير الضمان غير صالحة.' });
      return;
    }
    try {
      const baseNow = parsed.data.nowMs ?? Date.now();
      const targetNow =
        parsed.data.simulateDaysAhead !== undefined
          ? baseNow + parsed.data.simulateDaysAhead * 24 * 60 * 60 * 1000
          : baseNow;
      const result = await economyStore.releaseDueEscrow(targetNow);
      res.json(result);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.get('/api/economy/pass/:uid/:passId', async (req, res) => {
    const { uid, passId } = req.params;
    if (!SAFE_ECONOMY_ID_PATTERN.test(uid) || !SAFE_ECONOMY_ID_PATTERN.test(passId)) {
      res.status(400).json({ error: 'معرّفات غير صالحة.' });
      return;
    }
    try {
      const owned = await economyStore.hasGamePass(uid, passId);
      res.json({ uid, passId, owned });
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  app.get('/api/economy/creator/:creatorId', async (req, res) => {
    const { creatorId } = req.params;
    if (!SAFE_ECONOMY_ID_PATTERN.test(creatorId)) {
      res.status(400).json({ error: 'معرّف المبدع غير صالح.' });
      return;
    }
    try {
      const summary = await economyStore.getCreatorRevenue(creatorId);
      res.json(summary);
    } catch (err) {
      handleEconomyError(res, err);
    }
  });

  // ---- Stage 7: Studio Places, Validation, Stripping & Immutable Publishing ----
  const handleStudioError = (res: express.Response, err: unknown): void => {
    if (err instanceof StudioError) {
      res.status(err.httpStatus).json({ error: err.message, code: err.code });
      return;
    }
    logServer('error', 'studio', 'Unexpected studio error', {
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'حدث خطأ داخلي في استوديو الإنشاء.' });
  };

  app.get('/api/studio/places', (req, res) => {
    const rawOwner = typeof req.query.ownerId === 'string' ? req.query.ownerId : '';
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(rawOwner)) {
      res.status(400).json({ error: 'معرّف المالك غير صالح.' });
      return;
    }
    res.json({ places: studioStore.listPlacesByOwner(rawOwner) });
  });

  app.post('/api/studio/places', (req, res) => {
    const parsed = CreateStudioPlaceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات إنشاء المكان غير صالحة.' });
      return;
    }
    try {
      const bundle = studioStore.createPlace(parsed.data);
      res.status(201).json(bundle);
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  app.get('/api/studio/places/:placeId', (req, res) => {
    const { placeId } = req.params;
    const rawOwner = typeof req.query.ownerId === 'string' ? req.query.ownerId : '';
    if (!SAFE_ID_PATTERN.test(placeId) || !/^[a-zA-Z0-9_-]{3,128}$/.test(rawOwner)) {
      res.status(400).json({ error: 'معرّف المكان أو المالك غير صالح.' });
      return;
    }
    try {
      const bundle = studioStore.getBundle(placeId, rawOwner);
      res.json(bundle);
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  app.put('/api/studio/places/:placeId', (req, res) => {
    const { placeId } = req.params;
    if (!SAFE_ID_PATTERN.test(placeId)) {
      res.status(400).json({ error: 'معرّف المكان غير صالح.' });
      return;
    }
    const parsed = SaveDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات حفظ المسودة غير صالحة.' });
      return;
    }
    try {
      const bundle = studioStore.saveDraft(placeId, parsed.data);
      res.json(bundle);
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  app.post('/api/studio/places/:placeId/publish', (req, res) => {
    const { placeId } = req.params;
    if (!SAFE_ID_PATTERN.test(placeId)) {
      res.status(400).json({ error: 'معرّف المكان غير صالح.' });
      return;
    }
    const parsed = PublishPlaceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات نشر المكان غير صالحة.' });
      return;
    }
    try {
      const result = studioStore.publishPlace(placeId, parsed.data);
      logServer('info', 'studio', 'Published place version', {
        placeId,
        gameId: result.listing.id,
        version: result.version.versionLabel,
        strippedCount: result.version.strippedPropertiesCount,
      });
      res.status(201).json(result);
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  app.get('/api/studio/places/:placeId/versions', (req, res) => {
    const { placeId } = req.params;
    const rawOwner = typeof req.query.ownerId === 'string' ? req.query.ownerId : '';
    if (!SAFE_ID_PATTERN.test(placeId) || !/^[a-zA-Z0-9_-]{3,128}$/.test(rawOwner)) {
      res.status(400).json({ error: 'معرّف المكان أو المالك غير صالح.' });
      return;
    }
    try {
      const versions = studioStore.listVersions(placeId, rawOwner);
      res.json({ versions });
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  const RunStudioScriptSchema = z.object({
    ownerId: z.string().regex(/^[a-zA-Z0-9_-]{3,128}$/),
    scriptName: z.string().trim().min(1).max(80).default('ServerScript'),
    source: z.string().max(65536),
    rawDocument: z.unknown().optional(),
  });

  app.post('/api/studio/places/:placeId/run-script', async (req, res) => {
    const { placeId } = req.params;
    if (!SAFE_ID_PATTERN.test(placeId)) {
      res.status(400).json({ error: 'معرّف المكان غير صالح.' });
      return;
    }
    const parsed = RunStudioScriptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات تشغيل السكربت غير صالحة.' });
      return;
    }
    try {
      const bundle = studioStore.getBundle(placeId, parsed.data.ownerId);
      let targetDoc = bundle.draft;
      if (parsed.data.rawDocument !== undefined) {
        const sanitized = sanitizeAndStripPlaceDocument(parsed.data.rawDocument);
        if (!sanitized.ok) {
          res.status(400).json({ error: sanitized.error });
          return;
        }
        targetDoc = sanitized.doc;
      }
      const result = await runIsolatedServerScript({
        doc: targetDoc,
        source: parsed.data.source,
        scriptName: `${parsed.data.scriptName}.ts`,
        mode: 'studio',
        isolatedWasm: true,
        player: {
          id: bundle.meta.ownerId,
          displayName: bundle.meta.ownerName,
          username: bundle.meta.ownerId.toLowerCase().slice(0, 20),
          isGuest: false,
          x: 0,
          y: 0.5,
          z: 10,
        },
      });
      res.json(result);
    } catch (err) {
      handleStudioError(res, err);
    }
  });

  // Mount Vite middlewares in dev, or serve static dist/ in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));
  if (isProd) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_MESSAGE_BYTES,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url ?? '';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, `http://${request.headers.host ?? 'localhost'}`);
    } catch {
      socket.destroy();
      return;
    }

    if (parsedUrl.pathname !== MP_WS_PATH) {
      // Do not destroy non-game upgrade paths (e.g. Vite)
      return;
    }

    const ticket = parsedUrl.searchParams.get('ticket') ?? '';
    const verified = ticketSigner.verifyAndConsume(ticket);
    if (!verified.ok) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      logServer('warn', 'ws', 'Rejected WebSocket upgrade', { reason: verified.error });
      return;
    }

    const claims = verified.payload;
    wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
      const room = getOrCreateRoom(claims.gameId, claims.version, claims.roomId);
      const avatar = pendingAvatars.get(claims.tid);
      pendingAvatars.delete(claims.tid);

      if (room.isFull()) {
        ws.send(JSON.stringify({ type: 'error', code: 'room_full', message: 'الغرفة ممتلئة.' }));
        ws.close(4002, 'Room full');
        return;
      }

      const player = room.addPlayer(claims, ws, avatar);
      hubRegistry.incrementVisit(claims.gameId);
      logServer('info', 'ws', 'Player connected', {
        roomKey: room.roomKey,
        playerId: player.id,
        isGuest: player.isGuest,
      });

      ws.on('message', (data) => {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        let rawJson: unknown;
        try {
          rawJson = JSON.parse(text);
        } catch {
          return;
        }
        const parsedMsg = ClientWsMessageSchema.safeParse(rawJson);
        if (!parsedMsg.success) {
          return;
        }
        room.handleMessage(player.id, parsedMsg.data);
      });

      ws.on('close', () => {
        room.removePlayer(player.id);
        logServer('info', 'ws', 'Player disconnected', {
          roomKey: room.roomKey,
          playerId: player.id,
        });
      });

      ws.on('error', () => {
        room.removePlayer(player.id);
      });
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    logServer('info', 'server', `Cray Box server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  logServer('error', 'server', 'Fatal startup error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
