import { AvatarConfig } from '../avatar/schema';
import {
  ClientWsMessage,
  DEFAULT_GAME_ID,
  DEFAULT_GAME_VERSION,
  RemotePlayerState,
  RoomSummary,
  ServerWsMessage,
  ServerWsMessageSchema,
  type TicketResponse,
} from '../../shared/mpProtocol';

export type MpConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface FriendRoomInfo {
  uid: string;
  username: string;
  displayName: string;
  gameId: string;
  version: string;
  roomId: string;
  updatedAtMs: number;
}

export interface MpClientCallbacks {
  onStatusChange: (status: MpConnectionStatus, errorText?: string) => void;
  onWelcome: (msg: Extract<ServerWsMessage, { type: 'welcome' }>) => void;
  onSnapshot: (msg: Extract<ServerWsMessage, { type: 'snapshot' }>) => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerLeft: (playerId: string) => void;
  onPlayerAvatar: (playerId: string, avatar: AvatarConfig) => void;
  onCorrection: (msg: Extract<ServerWsMessage, { type: 'correction' }>) => void;
  onChatMessage: (msg: Extract<ServerWsMessage, { type: 'chat:message' }>) => void;
  onChatRateLimited: (msg: Extract<ServerWsMessage, { type: 'chat:rate_limited' }>) => void;
  onRemoteEvent: (
    channel: 'reliable' | 'unreliable',
    fromId: string,
    name: string,
    payload: Record<string, unknown>,
  ) => void;
  onEventDropped: (channel: 'reliable' | 'unreliable', reason: 'rate_limit' | 'payload_too_large') => void;
}

export interface ConnectOptions {
  roomId?: string;
  gameId?: string;
  version?: string;
  uid?: string;
  username?: string;
  displayName?: string;
  avatar: AvatarConfig;
}

export class MultiplayerClient {
  private readonly callbacks: MpClientCallbacks;
  private ws: WebSocket | null = null;
  private intentionallyClosed = false;
  private lastOptions: ConnectOptions | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private seq = 0;
  private selfId: string | null = null;
  private activeRoomId: string | null = null;

  constructor(callbacks: MpClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getSelfId(): string | null {
    return this.selfId;
  }

  public getRoomId(): string | null {
    return this.activeRoomId;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public async connect(opts: ConnectOptions): Promise<void> {
    this.intentionallyClosed = false;
    this.lastOptions = opts;
    this.clearReconnectTimer();
    this.closeSocketOnly();

    this.callbacks.onStatusChange(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

    try {
      const bodyPayload: Record<string, unknown> = {
        gameId: opts.gameId ?? DEFAULT_GAME_ID,
        version: opts.version ?? DEFAULT_GAME_VERSION,
        avatar: this.stripCustomForWire(opts.avatar),
      };
      if (opts.roomId) bodyPayload.roomId = opts.roomId;
      if (opts.uid) bodyPayload.uid = opts.uid;
      if (opts.username) bodyPayload.username = opts.username;
      if (opts.displayName) bodyPayload.displayName = opts.displayName;

      const res = await fetch('/api/multiplayer/ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `فشل إصدار تذكرة الاتصال (${res.status})`);
      }

      const ticketData = (await res.json()) as TicketResponse;
      if (this.intentionallyClosed) return;

      this.selfId = ticketData.playerId;
      this.activeRoomId = ticketData.roomId;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}${ticketData.wsPath}?ticket=${encodeURIComponent(ticketData.ticket)}`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        this.reconnectAttempt = 0;
        this.callbacks.onStatusChange('connected');
      });

      ws.addEventListener('message', (event) => {
        if (this.ws !== ws) return;
        const text = typeof event.data === 'string' ? event.data : '';
        if (!text) return;
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(text);
        } catch {
          return;
        }
        const validated = ServerWsMessageSchema.safeParse(parsedJson);
        if (!validated.success) return;
        this.dispatchMessage(validated.data);
      });

      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        this.ws = null;
        if (!this.intentionallyClosed) {
          this.scheduleReconnect();
        } else {
          this.callbacks.onStatusChange('disconnected');
        }
      });

      ws.addEventListener('error', () => {
        if (this.ws !== ws) return;
        // 'close' event follows and handles reconnect
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'تعذر الاتصال بخادم اللعب الجماعي.';
      this.callbacks.onStatusChange('error', msg);
      if (!this.intentionallyClosed) {
        this.scheduleReconnect();
      }
    }
  }

  public disconnect(): void {
    this.intentionallyClosed = true;
    this.clearReconnectTimer();
    this.closeSocketOnly();
    this.selfId = null;
    this.activeRoomId = null;
    this.callbacks.onStatusChange('disconnected');
  }

  public sendInput(input: {
    moveX: number;
    moveZ: number;
    yaw: number;
    jump: boolean;
    running: boolean;
    dt: number;
    claimedPos: { x: number; y: number; z: number };
  }): void {
    this.seq += 1;
    this.send({
      type: 'input',
      seq: this.seq,
      moveX: input.moveX,
      moveZ: input.moveZ,
      yaw: input.yaw,
      jump: input.jump,
      running: input.running,
      dt: Math.max(0.01, Math.min(0.2, input.dt)),
      claimedPos: input.claimedPos,
    });
  }

  /**
   * Sends an intentional forged teleport (+25 units X) so users can verify
   * server-side anti-cheat correction live in the browser.
   */
  public sendForgedTeleportTest(currentPos: { x: number; y: number; z: number }, yaw: number): void {
    this.seq += 1;
    this.send({
      type: 'input',
      seq: this.seq,
      moveX: 1,
      moveZ: 0,
      yaw,
      jump: false,
      running: true,
      dt: 0.05,
      claimedPos: {
        x: currentPos.x + 25,
        y: currentPos.y,
        z: currentPos.z,
      },
    });
  }

  public sendAvatarUpdate(avatar: AvatarConfig): void {
    this.send({
      type: 'avatar',
      avatar: this.stripCustomForWire(avatar),
    });
  }

  public sendRespawn(): void {
    this.send({ type: 'respawn' });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat:send', text });
  }

  public sendRemoteReliable(name: string, payload: Record<string, unknown>): void {
    this.send({
      type: 'remote:reliable',
      name,
      payload,
    });
  }

  public sendRemoteUnreliable(name: string, payload: Record<string, unknown>): void {
    this.send({
      type: 'remote:unreliable',
      name,
      payload,
    });
  }

  public async fetchActiveRooms(
    gameId = DEFAULT_GAME_ID,
    version = DEFAULT_GAME_VERSION,
  ): Promise<RoomSummary[]> {
    const res = await fetch(
      `/api/multiplayer/rooms?gameId=${encodeURIComponent(gameId)}&version=${encodeURIComponent(version)}`,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  }

  public async fetchFriendRooms(uids: string[]): Promise<Record<string, FriendRoomInfo>> {
    if (uids.length === 0) return {};
    const res = await fetch(
      `/api/multiplayer/friends-rooms?uids=${encodeURIComponent(uids.join(','))}`,
    );
    if (!res.ok) return {};
    const data = (await res.json()) as { friends?: Record<string, FriendRoomInfo> };
    return data.friends ?? {};
  }

  private stripCustomForWire(raw: AvatarConfig): AvatarConfig {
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

  private send(msg: ClientWsMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket
    }
  }

  private dispatchMessage(msg: ServerWsMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.selfId = msg.selfId;
        this.activeRoomId = msg.roomId;
        this.callbacks.onWelcome(msg);
        break;
      case 'snapshot':
        this.callbacks.onSnapshot(msg);
        break;
      case 'player:joined':
        this.callbacks.onPlayerJoined(msg.player);
        break;
      case 'player:left':
        this.callbacks.onPlayerLeft(msg.playerId);
        break;
      case 'player:avatar':
        this.callbacks.onPlayerAvatar(msg.playerId, msg.avatar);
        break;
      case 'correction':
        this.callbacks.onCorrection(msg);
        break;
      case 'chat:message':
        this.callbacks.onChatMessage(msg);
        break;
      case 'chat:rate_limited':
        this.callbacks.onChatRateLimited(msg);
        break;
      case 'remote:reliable':
        this.callbacks.onRemoteEvent('reliable', msg.fromId, msg.name, msg.payload);
        break;
      case 'remote:unreliable':
        this.callbacks.onRemoteEvent('unreliable', msg.fromId, msg.name, msg.payload);
        break;
      case 'event:dropped':
        this.callbacks.onEventDropped(msg.channel, msg.reason);
        break;
      case 'error':
        this.callbacks.onStatusChange('error', msg.message);
        break;
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    if (!this.lastOptions) return;
    this.reconnectAttempt += 1;
    const delayMs = Math.min(8_000, 800 * Math.pow(1.6, this.reconnectAttempt - 1));
    this.callbacks.onStatusChange('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      if (this.lastOptions && !this.intentionallyClosed) {
        void this.connect({
          ...this.lastOptions,
          roomId: this.activeRoomId ?? this.lastOptions.roomId,
        });
      }
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      try {
        s.close(1000, 'Client closed');
      } catch {
        // Ignore
      }
    }
  }
}
