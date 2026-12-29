import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import { AvatarConfig, DEFAULT_AVATAR_CONFIG } from '../src/client/avatar/schema.ts';
import {
  CHAT_MAX_PER_WINDOW,
  CHAT_MIN_INTERVAL_MS,
  CHAT_WINDOW_MS,
  ChatMessage,
  ClientWsMessage,
  DEFAULT_ROOM_CAPACITY,
  MAX_REMOTE_EVENTS_PER_SEC,
  PlayerTickState,
  RemotePlayerState,
  RoomSummary,
  SERVER_TICK_HZ,
  ServerWsMessage,
  UNRELIABLE_MAX_BYTES,
  utf8ByteLength,
} from '../src/shared/mpProtocol.ts';
import { Vec3 } from '../src/shared/math.ts';
import { filterChatText } from './chatFilter.ts';
import type { IPresenceDirectory, IRateLimiter } from './interfaces.ts';
import { DEFAULT_MOVEMENT_LIMITS, validatePlayerMovement } from './movementValidator.ts';
import { ServerPhysicsWorld } from './serverPhysics.ts';
import type { JoinTicketPayload } from './ticket.ts';
import { deserializePlace } from '../src/scene-format/serializer.ts';
import type { ScriptNode } from '../src/scene-format/schema.ts';
import { ServerScriptManager } from './scriptManager.ts';

interface ConnectedPlayer {
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  ws: WebSocket;
  avatar: AvatarConfig;
  pos: Vec3;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  running: boolean;
  airTime: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeld: boolean;
  lastSeq: number;
  violationCount: number;
  lastCorrectionMs: number;
  pendingMoveX: number;
  pendingMoveZ: number;
  pendingJump: boolean;
}

const MAX_CHAT_HISTORY = 30;

function sanitizeAvatar(raw: AvatarConfig | undefined): AvatarConfig {
  if (!raw) return structuredClone(DEFAULT_AVATAR_CONFIG);
  return {
    rigType: raw.rigType,
    bodyColors: { ...raw.bodyColors },
    scales: { ...raw.scales },
    shirtId: raw.shirtId === 'custom' ? 'explorer_jacket' : raw.shirtId,
    pantsId: raw.pantsId === 'custom' ? 'slate_jeans' : raw.pantsId,
    tshirtId: raw.tshirtId === 'custom' ? 'none' : raw.tshirtId,
    accessories: {
      Hat: raw.accessories.Hat === 'custom' ? null : raw.accessories.Hat,
      Hair: raw.accessories.Hair === 'custom' ? null : raw.accessories.Hair,
      Back: raw.accessories.Back === 'custom' ? null : raw.accessories.Back,
      Waist: raw.accessories.Waist === 'custom' ? null : raw.accessories.Waist,
      Grip: raw.accessories.Grip === 'custom' ? null : raw.accessories.Grip,
    },
  };
}

function sendJson(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState !== 1 /* OPEN */) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore closed/broken socket during send
  }
}

export class GameRoom {
  public readonly roomKey: string;
  public readonly gameId: string;
  public readonly version: string;
  public readonly roomId: string;
  public readonly capacity = DEFAULT_ROOM_CAPACITY;

  private readonly physics: ServerPhysicsWorld;
  private readonly scriptManager: ServerScriptManager | null = null;
  private readonly presence: IPresenceDirectory;
  private readonly rateLimiter: IRateLimiter;
  private readonly onEmpty: (roomKey: string) => void;
  private readonly players = new Map<string, ConnectedPlayer>();
  private readonly recentChat: ChatMessage[] = [];
  private tickHandle: NodeJS.Timeout | null = null;
  private tickCounter = 0;
  private disposed = false;

  constructor(opts: {
    roomKey: string;
    gameId: string;
    version: string;
    roomId: string;
    presence: IPresenceDirectory;
    rateLimiter: IRateLimiter;
    placeJson?: string;
    onEmpty: (roomKey: string) => void;
  }) {
    this.roomKey = opts.roomKey;
    this.gameId = opts.gameId;
    this.version = opts.version;
    this.roomId = opts.roomId;
    this.presence = opts.presence;
    this.rateLimiter = opts.rateLimiter;
    this.onEmpty = opts.onEmpty;
    this.physics = new ServerPhysicsWorld(opts.placeJson);

    if (opts.placeJson) {
      try {
        const model = deserializePlace(opts.placeJson);
        const doc = model.toDocument();
        const serverScripts = doc.nodes.filter(
          (n): n is ScriptNode => n.className === 'Script' && n.scriptType === 'server' && n.enabled,
        );
        if (serverScripts.length > 0) {
          this.scriptManager = new ServerScriptManager(doc, serverScripts);
          void this.scriptManager.init([]);
        }
      } catch {
        // Fallback cleanly when custom test room has no serialized scriptable scene
      }
    }

    const intervalMs = Math.round(1000 / SERVER_TICK_HZ);
    this.tickHandle = setInterval(() => this.tick(intervalMs / 1000), intervalMs);
    this.tickHandle.unref?.();
  }

  public getSummary(): RoomSummary {
    return {
      roomId: this.roomId,
      gameId: this.gameId,
      version: this.version,
      playerCount: this.players.size,
      capacity: this.capacity,
    };
  }

  public isFull(): boolean {
    return this.players.size >= this.capacity;
  }

  public addPlayer(
    ticket: JoinTicketPayload,
    ws: WebSocket,
    initialAvatar?: AvatarConfig,
  ): ConnectedPlayer {
    // If same user reconnects, kick old socket cleanly
    const existing = this.players.get(ticket.uid);
    if (existing) {
      this.removePlayer(ticket.uid);
      try {
        existing.ws.close(4001, 'Replaced by new connection');
      } catch {
        // Ignore
      }
    }

    const index = this.players.size;
    const angle = (index * 1.15) % (Math.PI * 2);
    const radius = index === 0 ? 0 : 1.6;
    const spawnOffset = {
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
    };
    const pos = this.physics.addPlayer(ticket.uid, spawnOffset);

    const player: ConnectedPlayer = {
      id: ticket.uid,
      username: ticket.username,
      displayName: ticket.displayName,
      isGuest: ticket.isGuest,
      ws,
      avatar: sanitizeAvatar(initialAvatar),
      pos,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      grounded: true,
      running: false,
      airTime: 0,
      coyoteTimer: 0.12,
      jumpBufferTimer: 0,
      jumpHeld: false,
      lastSeq: 0,
      violationCount: 0,
      lastCorrectionMs: 0,
      pendingMoveX: 0,
      pendingMoveZ: 0,
      pendingJump: false,
    };

    this.players.set(player.id, player);
    this.presence.setPlayerRoom({
      uid: player.id,
      username: player.username,
      displayName: player.displayName,
      gameId: this.gameId,
      version: this.version,
      roomId: this.roomId,
      updatedAtMs: Date.now(),
    });

    // Initial full state sync to joining client
    const roster = Array.from(this.players.values()).map((p) => this.toRemoteState(p));
    sendJson(ws, {
      type: 'welcome',
      selfId: player.id,
      roomId: this.roomId,
      gameId: this.gameId,
      version: this.version,
      serverTimeMs: Date.now(),
      players: roster,
      recentChat: this.recentChat,
    });

    // Notify everyone else
    this.broadcastExcept(player.id, {
      type: 'player:joined',
      player: this.toRemoteState(player),
    });

    if (this.scriptManager) {
      const toSnap = (p: ConnectedPlayer) => ({
        id: p.id,
        displayName: p.displayName,
        username: p.username,
        isGuest: p.isGuest,
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
      });
      this.scriptManager.onPlayerJoined(
        toSnap(player),
        Array.from(this.players.values()).map(toSnap),
      );
    }

    return player;
  }

  public removePlayer(playerId: string): void {
    const player = this.players.get(playerId);
    if (!player) return;
    this.players.delete(playerId);
    this.physics.removePlayer(playerId);
    this.rateLimiter.clear(playerId);
    this.presence.removePlayer(playerId, this.roomId);

    if (this.scriptManager) {
      this.scriptManager.syncPlayers(
        Array.from(this.players.values()).map((p) => ({
          id: p.id,
          displayName: p.displayName,
          username: p.username,
          isGuest: p.isGuest,
          x: p.pos.x,
          y: p.pos.y,
          z: p.pos.z,
        })),
      );
    }

    this.broadcastAll({
      type: 'player:left',
      playerId,
    });

    if (this.players.size === 0) {
      this.dispose();
      this.onEmpty(this.roomKey);
    }
  }

  public handleMessage(playerId: string, msg: ClientWsMessage): void {
    const player = this.players.get(playerId);
    if (!player) return;

    switch (msg.type) {
      case 'input':
        this.handleInput(player, msg);
        break;
      case 'avatar': {
        player.avatar = sanitizeAvatar(msg.avatar);
        this.broadcastExcept(player.id, {
          type: 'player:avatar',
          playerId: player.id,
          avatar: player.avatar,
        });
        break;
      }
      case 'respawn': {
        const spawn = { ...this.physics.spawnPosition };
        player.pos = spawn;
        player.vx = 0;
        player.vy = 0;
        player.vz = 0;
        player.grounded = true;
        player.airTime = 0;
        player.coyoteTimer = 0.12;
        player.jumpBufferTimer = 0;
        player.jumpHeld = false;
        this.physics.teleportPlayer(player.id, spawn);
        sendJson(player.ws, {
          type: 'correction',
          seq: player.lastSeq,
          reason: 'ok',
          x: spawn.x,
          y: spawn.y,
          z: spawn.z,
          vy: 0,
          grounded: true,
          violationCount: player.violationCount,
        });
        break;
      }
      case 'chat:send':
        this.handleChat(player, msg.text);
        break;
      case 'remote:reliable':
        this.handleRemoteReliable(player, msg.name, msg.payload);
        break;
      case 'remote:unreliable':
        this.handleRemoteUnreliable(player, msg.name, msg.payload);
        break;
    }
  }

  private handleInput(
    player: ConnectedPlayer,
    msg: Extract<ClientWsMessage, { type: 'input' }>,
  ): void {
    const nowMs = Date.now();
    const rateCheck = this.rateLimiter.consumeEvent(player.id, MAX_REMOTE_EVENTS_PER_SEC, nowMs);
    if (!rateCheck.allowed) {
      sendJson(player.ws, {
        type: 'event:dropped',
        channel: 'reliable',
        reason: 'rate_limit',
      });
      return;
    }

    if (msg.seq < player.lastSeq) return;
    player.lastSeq = msg.seq;

    const dt = Math.max(0.01, Math.min(0.2, msg.dt));
    const moveMag = Math.hypot(msg.moveX, msg.moveZ);
    const nx = moveMag > 1 ? msg.moveX / moveMag : msg.moveX;
    const nz = moveMag > 1 ? msg.moveZ / moveMag : msg.moveZ;

    const prevSnapshot = {
      pos: { ...player.pos },
      vy: player.vy,
      grounded: player.grounded,
      airTime: player.airTime,
    };

    const jumpJustPressed = msg.jump && !player.jumpHeld;
    if (jumpJustPressed) {
      player.jumpBufferTimer = 0.14;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }
    player.coyoteTimer = player.grounded ? 0.12 : Math.max(0, player.coyoteTimer - dt);

    const jumpedThisTick =
      (player.jumpBufferTimer > 0 || (msg.jump && player.grounded)) &&
      (player.grounded || player.coyoteTimer > 0) &&
      msg.claimedPos.y > prevSnapshot.pos.y - 0.05;

    if (jumpedThisTick) {
      player.jumpBufferTimer = 0;
      player.coyoteTimer = 0;
    }

    const claimDx = Number.isFinite(msg.claimedPos.x) ? msg.claimedPos.x - prevSnapshot.pos.x : 0;
    const claimDy = Number.isFinite(msg.claimedPos.y) ? msg.claimedPos.y - prevSnapshot.pos.y : 0;
    const claimDz = Number.isFinite(msg.claimedPos.z) ? msg.claimedPos.z - prevSnapshot.pos.z : 0;
    const claimDist = Math.hypot(claimDx, claimDy, claimDz);

    // Sweep claimed displacement through static Rapier world in short slices so thin walls cannot be tunneled.
    // Skip excessive slices on obvious teleport spikes (which validatePlayerMovement rejects immediately).
    const maxStepCap =
      DEFAULT_MOVEMENT_LIMITS.runSpeed * DEFAULT_MOVEMENT_LIMITS.speedToleranceFactor * dt +
      DEFAULT_MOVEMENT_LIMITS.teleportThresholdBase;
    let stepped = {
      feetPosition: { ...prevSnapshot.pos },
      grounded: player.grounded,
    };
    if (claimDist <= maxStepCap + 0.5) {
      const sliceCount = Math.min(6, Math.max(1, Math.ceil(claimDist / 0.45)));
      const sDx = claimDx / sliceCount;
      const sDy = claimDy / sliceCount;
      const sDz = claimDz / sliceCount;
      for (let s = 0; s < sliceCount; s++) {
        stepped = this.physics.movePlayer(player.id, sDx, sDy, sDz);
      }
    }

    const validation = validatePlayerMovement({
      prev: prevSnapshot,
      claimed: msg.claimedPos,
      physicsResult: stepped.feetPosition,
      dt,
      running: msg.running,
      jumpedThisTick,
    });

    player.yaw = msg.yaw;
    player.running = msg.running && moveMag > 0.05;
    player.jumpHeld = msg.jump;

    if (!validation.valid) {
      player.violationCount += 1;
      player.lastCorrectionMs = nowMs;
      // Keep authoritative server position strictly inside safe world
      if (validation.violation === 'oob') {
        const spawn = { ...this.physics.spawnPosition };
        this.physics.teleportPlayer(player.id, spawn);
        player.pos = spawn;
        player.vx = 0;
        player.vy = 0;
        player.vz = 0;
        player.grounded = true;
        player.airTime = 0;
        player.coyoteTimer = 0.12;
        player.jumpBufferTimer = 0;
      } else {
        this.physics.teleportPlayer(player.id, prevSnapshot.pos);
        player.pos = { ...prevSnapshot.pos };
        player.vx = 0;
        player.vy = Math.min(0, player.vy);
        player.vz = 0;
        player.jumpBufferTimer = 0;
      }

      sendJson(player.ws, {
        type: 'correction',
        seq: msg.seq,
        reason: validation.violation,
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        vy: player.vy,
        grounded: player.grounded,
        violationCount: player.violationCount,
      });
      return;
    }

    // Validated movement: accept authoritative Rapier-swept position
    player.pos = { ...stepped.feetPosition };
    player.vx = (player.pos.x - prevSnapshot.pos.x) / dt;
    player.vy = stepped.grounded && !jumpedThisTick
      ? 0
      : jumpedThisTick
        ? DEFAULT_MOVEMENT_LIMITS.jumpSpeed
        : Math.max(-38, (player.pos.y - prevSnapshot.pos.y) / dt);
    player.vz = (player.pos.z - prevSnapshot.pos.z) / dt;
    player.grounded = stepped.grounded;
    player.airTime = stepped.grounded ? 0 : player.airTime + dt;
    if (stepped.grounded) {
      player.coyoteTimer = 0.12;
    }
    player.pendingMoveX = nx;
    player.pendingMoveZ = nz;
    player.pendingJump = false;
  }

  private handleChat(player: ConnectedPlayer, rawText: string): void {
    const rate = this.rateLimiter.consumeChat(
      player.id,
      CHAT_MIN_INTERVAL_MS,
      CHAT_WINDOW_MS,
      CHAT_MAX_PER_WINDOW,
    );
    if (!rate.allowed) {
      sendJson(player.ws, {
        type: 'chat:rate_limited',
        retryAfterMs: rate.retryAfterMs,
        reason: rate.reason === 'window' ? 'window' : 'cooldown',
      });
      return;
    }

    const filtered = filterChatText(rawText);
    if (filtered.empty) {
      sendJson(player.ws, {
        type: 'chat:rate_limited',
        retryAfterMs: 0,
        reason: 'empty',
      });
      return;
    }

    const chatMsg: ChatMessage = {
      id: crypto.randomUUID(),
      senderId: player.id,
      username: player.username,
      displayName: player.displayName,
      text: filtered.text,
      filtered: filtered.filtered,
      timestampMs: Date.now(),
    };

    this.recentChat.push(chatMsg);
    if (this.recentChat.length > MAX_CHAT_HISTORY) {
      this.recentChat.shift();
    }

    this.broadcastAll({
      type: 'chat:message',
      message: chatMsg,
    });
  }

  private handleRemoteReliable(
    player: ConnectedPlayer,
    name: string,
    payload: Record<string, unknown>,
  ): void {
    const check = this.rateLimiter.consumeEvent(player.id, MAX_REMOTE_EVENTS_PER_SEC);
    if (!check.allowed) {
      sendJson(player.ws, {
        type: 'event:dropped',
        channel: 'reliable',
        reason: 'rate_limit',
      });
      return;
    }
    this.broadcastAll({
      type: 'remote:reliable',
      fromId: player.id,
      name,
      payload,
    });
  }

  private handleRemoteUnreliable(
    player: ConnectedPlayer,
    name: string,
    payload: Record<string, unknown>,
  ): void {
    const serialized = JSON.stringify(payload);
    if (utf8ByteLength(serialized) > UNRELIABLE_MAX_BYTES) {
      sendJson(player.ws, {
        type: 'event:dropped',
        channel: 'unreliable',
        reason: 'payload_too_large',
      });
      return;
    }
    const check = this.rateLimiter.consumeEvent(player.id, MAX_REMOTE_EVENTS_PER_SEC);
    if (!check.allowed) {
      sendJson(player.ws, {
        type: 'event:dropped',
        channel: 'unreliable',
        reason: 'rate_limit',
      });
      return;
    }
    this.broadcastAll({
      type: 'remote:unreliable',
      fromId: player.id,
      name,
      payload,
    });
  }

  private tick(dt: number): void {
    if (this.disposed) return;
    this.physics.step(dt);
    this.tickCounter += 1;

    if (this.players.size === 0) return;

    const states: PlayerTickState[] = [];
    for (const p of this.players.values()) {
      states.push({
        id: p.id,
        x: Math.round(p.pos.x * 100) / 100,
        y: Math.round(p.pos.y * 100) / 100,
        z: Math.round(p.pos.z * 100) / 100,
        vx: Math.round(p.vx * 100) / 100,
        vy: Math.round(p.vy * 100) / 100,
        vz: Math.round(p.vz * 100) / 100,
        yaw: Math.round(p.yaw * 1000) / 1000,
        g: p.grounded,
        r: p.running,
        seq: p.lastSeq,
      });
    }

    this.broadcastAll({
      type: 'snapshot',
      tick: this.tickCounter,
      serverTimeMs: Date.now(),
      players: states,
    });
  }

  private toRemoteState(p: ConnectedPlayer): RemotePlayerState {
    return {
      playerId: p.id,
      username: p.username,
      displayName: p.displayName,
      isGuest: p.isGuest,
      x: p.pos.x,
      y: p.pos.y,
      z: p.pos.z,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      yaw: p.yaw,
      grounded: p.grounded,
      running: p.running,
      avatar: p.avatar,
    };
  }

  private broadcastAll(msg: ServerWsMessage): void {
    const raw = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (p.ws.readyState === 1 /* OPEN */) {
        try {
          p.ws.send(raw);
        } catch {
          // Ignore dead socket
        }
      }
    }
  }

  private broadcastExcept(excludeId: string, msg: ServerWsMessage): void {
    const raw = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (p.id === excludeId) continue;
      if (p.ws.readyState === 1 /* OPEN */) {
        try {
          p.ws.send(raw);
        } catch {
          // Ignore dead socket
        }
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    this.scriptManager?.dispose();
    this.physics.dispose();
  }
}
