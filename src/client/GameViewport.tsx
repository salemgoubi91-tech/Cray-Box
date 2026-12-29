import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { createNeutralGroundModel } from '../scene-format/neutralGround';
import { AvatarAttachmentSlot, AvatarConfig } from './avatar/schema';
import { AuthSync } from '../hub/AuthProvider';
import { InGameHudOverlay } from '../components/hud/InGameHudOverlay';
import { isTouchCapableDevice } from './deviceProfile';
import { MultiplayerClient } from './multiplayer/mpClient';
import { useClientStore } from './store';
import { WorldEngine } from './WorldEngine';

const GameHud = lazy(() =>
  import('./components/GameHud').then((m) => ({ default: m.GameHud })),
);
import { createUuid } from '../shared/math';
import { mapAssetToAvatarPatch, type CatalogAsset } from '../shared/economySchemas';
import {
  bootstrapEconomyAccount,
  buyCatalogAsset,
  buyResaleItem,
  checkGamePass,
  fetchCreatorRevenue,
  fetchEconomyCatalog,
  getOrCreateGuestEconomyId,
  listItemForResale,
  triggerEscrowRelease,
  verifyAndEquipAsset,
} from '../hub/economyClient';
import { fetchGameDetail, fetchGameSceneJson, fetchHubFeed } from '../hub/hubClient';
import type { GameGenre, GameSortMode } from '../shared/hubSchemas';

export interface GameViewportProps {
  stage5Mode?: boolean;
  onLeaveGame?: () => void;
}

export function GameViewport({ stage5Mode = false, onLeaveGame }: GameViewportProps = {}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const mpAutoJoinedRef = useRef(false);
  const errorMessage = useClientStore((s) => s.errorMessage);

  const connectMultiplayer = useCallback((roomId?: string, gameIdOverride?: string) => {
    const client = mpClientRef.current;
    if (!client) return;
    const state = useClientStore.getState();
    const urlParams = new URLSearchParams(window.location.search);
    const urlRoom = urlParams.get('room') ?? undefined;
    const urlGame = urlParams.get('game') ?? undefined;
    const targetRoom = roomId ?? (urlRoom && /^[a-zA-Z0-9_-]{3,40}$/.test(urlRoom) ? urlRoom : undefined);
    const targetGame =
      gameIdOverride ??
      (urlGame && /^[a-zA-Z0-9_-]{3,40}$/.test(urlGame) ? urlGame : state.activeGameId);
    const profile = state.userProfile;

    void client.connect({
      gameId: targetGame,
      roomId: targetRoom,
      uid: profile?.uid,
      username: profile?.username,
      displayName: profile?.displayName,
      avatar: state.avatar,
    });
  }, []);

  const refreshRoomsAndFriends = useCallback(() => {
    const client = mpClientRef.current;
    if (!client) return;
    void client.fetchActiveRooms().then((rooms) => {
      useClientStore.getState().setMpActiveRooms(rooms);
    });
    const state = useClientStore.getState();
    if (state.authUid && state.friendships.length > 0) {
      const friendUids = state.friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => (f.requesterId === state.authUid ? f.addresseeId : f.requesterId));
      if (friendUids.length > 0) {
        void client.fetchFriendRooms(friendUids).then((map) => {
          useClientStore.getState().setMpFriendRooms(map);
        });
      }
    }
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const checkTouchOrMobile = (): void => {
      useClientStore.getState().setIsTouchDevice(isTouchCapableDevice());
    };
    checkTouchOrMobile();
    const coarseMq = window.matchMedia?.('(pointer: coarse)');
    coarseMq?.addEventListener?.('change', checkTouchOrMobile);
    window.addEventListener('resize', checkTouchOrMobile);

    const mpClient = new MultiplayerClient({
      onStatusChange: (status, errText) => {
        useClientStore.getState().setMpStatus(status, errText ?? null);
      },
      onWelcome: (msg) => {
        const store = useClientStore.getState();
        const engine = engineRef.current;
        store.setMpRoomInfo(msg.roomId, msg.selfId);
        store.setMpRoster(
          msg.players.map((p) => ({
            playerId: p.playerId,
            username: p.username,
            displayName: p.displayName,
            isGuest: p.isGuest,
          })),
        );
        store.setMpChatHistory(msg.recentChat);
        store.recordMpCorrection('ok', 0);
        engine?.clearRemotePlayers();
        for (const p of msg.players) {
          if (p.playerId === msg.selfId) {
            engine?.applyServerCorrection(p.x, p.y, p.z, p.vy, p.grounded);
            continue;
          }
          engine?.upsertRemotePlayer({
            playerId: p.playerId,
            displayName: p.displayName,
            username: p.username,
            isGuest: p.isGuest,
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.yaw,
            avatarConfig: p.avatar,
          });
        }
        refreshRoomsAndFriends();
      },
      onSnapshot: (msg) => {
        const store = useClientStore.getState();
        const engine = engineRef.current;
        if (!engine) return;
        for (const p of msg.players) {
          if (p.id === store.mpSelfId) continue;
          engine.updateRemotePlayerTarget(p.id, {
            x: p.x,
            y: p.y,
            z: p.z,
            vx: p.vx,
            vy: p.vy,
            vz: p.vz,
            yaw: p.yaw,
            grounded: p.g,
          });
        }
      },
      onPlayerJoined: (player) => {
        const store = useClientStore.getState();
        store.upsertMpRosterPlayer({
          playerId: player.playerId,
          username: player.username,
          displayName: player.displayName,
          isGuest: player.isGuest,
        });
        if (player.playerId !== store.mpSelfId) {
          engineRef.current?.upsertRemotePlayer({
            playerId: player.playerId,
            displayName: player.displayName,
            username: player.username,
            isGuest: player.isGuest,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            avatarConfig: player.avatar,
          });
        }
      },
      onPlayerLeft: (playerId) => {
        useClientStore.getState().removeMpRosterPlayer(playerId);
        engineRef.current?.removeRemotePlayer(playerId);
      },
      onPlayerAvatar: (playerId, avatarConfig) => {
        engineRef.current?.updateRemotePlayerAvatar(playerId, avatarConfig);
      },
      onCorrection: (msg) => {
        engineRef.current?.applyServerCorrection(msg.x, msg.y, msg.z, msg.vy, msg.grounded);
        const store = useClientStore.getState();
        if (msg.reason !== 'ok') {
          store.recordMpCorrection(msg.reason, msg.violationCount);
          store.pushMpEventLog({
            id: createUuid(),
            channel: 'correction',
            text: `صحّح الخادم الحركة: ${msg.reason}`,
            timestampMs: Date.now(),
          });
        }
      },
      onChatMessage: (msg) => {
        const store = useClientStore.getState();
        store.appendMpChat(msg.message);
        store.setMpChatNotice(null);
      },
      onChatRateLimited: (msg) => {
        const text =
          msg.reason === 'empty'
            ? 'لا يمكن إرسال رسالة فارغة.'
            : `تم تقييد الإرسال مؤقتاً. انتظر ${(msg.retryAfterMs / 1000).toFixed(1)} ثانية.`;
        useClientStore.getState().setMpChatNotice({ kind: 'error', text });
      },
      onRemoteEvent: (channel, fromId, name, payload) => {
        const store = useClientStore.getState();
        if (channel === 'reliable' && name === 'emote') {
          engineRef.current?.triggerRemoteEmote(fromId);
          store.pushMpEventLog({
            id: createUuid(),
            channel: 'reliable',
            text: `حركة (${String(payload.kind ?? 'wave')}) من ${fromId.slice(0, 8)}`,
            timestampMs: Date.now(),
          });
        } else if (channel === 'unreliable' && name === 'ping') {
          const x = typeof payload.x === 'number' ? payload.x : 0;
          const y = typeof payload.y === 'number' ? payload.y : 0.5;
          const z = typeof payload.z === 'number' ? payload.z : 0;
          engineRef.current?.spawnPingMarker(x, y, z, '#5eead4');
          store.pushMpEventLog({
            id: createUuid(),
            channel: 'unreliable',
            text: `إشارة عند (${Math.round(x)}, ${Math.round(z)})`,
            timestampMs: Date.now(),
          });
        }
      },
      onEventDropped: (channel, reason) => {
        useClientStore.getState().pushMpEventLog({
          id: createUuid(),
          channel: 'dropped',
          text:
            reason === 'payload_too_large'
              ? `رُفض حدث (${channel}) لتجاوز 1000 بايت`
              : `رُفض حدث (${channel}) لتجاوز حد المعدل`,
          timestampMs: Date.now(),
        });
      },
    });
    mpClientRef.current = mpClient;

    let engine: WorldEngine | null = null;
    try {
      const neutralModel = createNeutralGroundModel();
      engine = new WorldEngine(mount, neutralModel, { autostart: stage5Mode });
      engine.setLocalInputCallback((sample) => {
        mpClient.sendInput(sample);
      });
      engineRef.current = engine;
      const bootParams = new URLSearchParams(window.location.search);
      if (bootParams.get('autostart') === '1' && bootParams.get('game')) {
        mpAutoJoinedRef.current = true;
      }
      void engine
        .init()
        .then(() => {
          if (stage5Mode && useClientStore.getState().appState === 'title') {
            useClientStore.getState().setAppState('playing');
          }
          if (useClientStore.getState().appState === 'playing' && !mpAutoJoinedRef.current) {
            mpAutoJoinedRef.current = true;
            connectMultiplayer();
          }
        })
        .catch((err) => {
          const msg =
            err instanceof Error
              ? err.message
              : 'تعذر تشغيل محرك اللعبة ثلاثي الأبعاد.';
          useClientStore.getState().setError(msg);
        });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to initialize 3D engine';
      useClientStore.getState().setError(msg);
    }

    // Auto-connect once user starts playing & refresh friend room map periodically
    const unsub = useClientStore.subscribe((s) => {
      if (s.appState === 'playing' && !mpAutoJoinedRef.current) {
        mpAutoJoinedRef.current = true;
        connectMultiplayer();
      }
    });
    const pollTimer = window.setInterval(refreshRoomsAndFriends, 15_000);

    return () => {
      window.clearInterval(pollTimer);
      unsub();
      window.removeEventListener('resize', checkTouchOrMobile);
      coarseMq?.removeEventListener?.('change', checkTouchOrMobile);
      mpClient.disconnect();
      mpClientRef.current = null;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [connectMultiplayer, refreshRoomsAndFriends, stage5Mode]);

  const handleStart = useCallback(() => {
    useClientStore.getState().setAppState('playing');
  }, []);

  const handleRespawn = useCallback(() => {
    engineRef.current?.resetCharacterToSpawn(true);
    mpClientRef.current?.sendRespawn();
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const handleToggleShiftLock = useCallback(() => {
    engineRef.current?.toggleShiftLock();
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchMove(x, y);
  }, []);

  const handleTouchJump = useCallback((pressed: boolean) => {
    engineRef.current?.setTouchJump(pressed);
  }, []);

  const handleTouchLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLookDelta(dx, dy);
  }, []);

  const handleTouchZoomDelta = useCallback((delta: number) => {
    engineRef.current?.applyCameraZoomDelta(delta);
  }, []);

  const handleApplyAvatarConfig = useCallback((config: AvatarConfig) => {
    engineRef.current?.setAvatarConfig(config);
    mpClientRef.current?.sendAvatarUpdate(config);
  }, []);

  const handleUploadClothing = useCallback(
    (slot: 'shirt' | 'pants' | 'tshirt', image: HTMLImageElement | null, fileName: string | null) => {
      engineRef.current?.setCustomClothing(slot, image);
      useClientStore.getState().setCustomClothingName(slot, fileName);
    },
    [],
  );

  const handleUploadGlb = useCallback(
    async (slot: AvatarAttachmentSlot, buffer: ArrayBuffer, fileName: string) => {
      if (!engineRef.current) {
        throw new Error('المحرك غير جاهز بعد.');
      }
      await engineRef.current.loadCustomGlbAccessory(slot, buffer);
      useClientStore.getState().setCustomGlbName(slot, fileName);
    },
    [],
  );

  const handleClearGlb = useCallback((slot: AvatarAttachmentSlot) => {
    engineRef.current?.clearCustomGlbAccessory(slot);
    useClientStore.getState().setCustomGlbName(slot, null);
  }, []);

  const handleResetAvatar = useCallback(() => {
    engineRef.current?.resetAvatarToDefault();
    mpClientRef.current?.sendAvatarUpdate(useClientStore.getState().avatar);
  }, []);

  const handleSendChat = useCallback((text: string) => {
    mpClientRef.current?.sendChat(text);
  }, []);

  const handleSendEmote = useCallback((kind: 'wave' | 'cheer') => {
    mpClientRef.current?.sendRemoteReliable('emote', { kind });
  }, []);

  const handleSendPing = useCallback(() => {
    const snap = engineRef.current?.getPlayerSnapshot();
    if (!snap) return;
    mpClientRef.current?.sendRemoteUnreliable('ping', {
      x: Math.round(snap.pos.x * 10) / 10,
      y: Math.round(snap.pos.y * 10) / 10,
      z: Math.round(snap.pos.z * 10) / 10,
    });
  }, []);

  const handleSendOversizedUnreliableTest = useCallback(() => {
    mpClientRef.current?.sendRemoteUnreliable('ping', {
      x: 0,
      y: 0,
      z: 0,
      blob: 'x'.repeat(1200),
    });
  }, []);

  const handleSendForgedTeleport = useCallback(() => {
    const snap = engineRef.current?.getPlayerSnapshot();
    if (!snap) return;
    mpClientRef.current?.sendForgedTeleportTest(snap.pos, snap.yaw);
  }, []);

  // ---- Stage 5: Economy & Marketplace Handlers ----
  const getEconomyActor = useCallback(() => {
    const state = useClientStore.getState();
    return {
      uid: state.authUid ?? getOrCreateGuestEconomyId(),
      displayName: state.userProfile?.displayName ?? state.authDisplayName ?? 'لاعب Cray Box',
    };
  }, []);

  const refreshEconomy = useCallback(async () => {
    const actor = getEconomyActor();
    try {
      const [account, catalog] = await Promise.all([
        bootstrapEconomyAccount(actor.uid, actor.displayName),
        fetchEconomyCatalog(actor.uid),
      ]);
      const store = useClientStore.getState();
      store.setEconomyAccount(account);
      store.setEconomyCatalog(catalog);
    } catch (err) {
      useClientStore.getState().setEconomyNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحميل بيانات المتجر.',
      });
    }
  }, [getEconomyActor]);

  useEffect(() => {
    void refreshEconomy();
  }, [refreshEconomy]);

  const handleBuyAsset = useCallback(
    async (assetId: string, saleKind: 'direct' | 'in_game') => {
      const actor = getEconomyActor();
      const store = useClientStore.getState();
      try {
        const res = await buyCatalogAsset({
          buyerId: actor.uid,
          buyerName: actor.displayName,
          assetId,
          saleKind,
          gameId: saleKind === 'in_game' ? store.activeGameId : null,
        });
        store.setEconomyAccount(res.account);
        const catalog = await fetchEconomyCatalog(actor.uid);
        store.setEconomyCatalog(catalog);
        store.setEconomyNotice({
          kind: 'ok',
          text: res.replayed
            ? 'تمت إعادة المعاملة بأمان دون خصم مزدوج.'
            : `تم الشراء بنجاح (-${res.tx.price} CrayBux) وحُفظ الضمان لمدة 30 يوماً.`,
        });
      } catch (err) {
        store.setEconomyNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر إتمام عملية الشراء.',
        });
      }
    },
    [getEconomyActor],
  );

  const handleBuyResale = useCallback(
    async (inventoryId: string) => {
      const actor = getEconomyActor();
      const store = useClientStore.getState();
      try {
        const res = await buyResaleItem({
          buyerId: actor.uid,
          buyerName: actor.displayName,
          inventoryId,
          gameId: store.activeGameId,
        });
        store.setEconomyAccount(res.account);
        const catalog = await fetchEconomyCatalog(actor.uid);
        store.setEconomyCatalog(catalog);
        store.setEconomyNotice({
          kind: 'ok',
          text: `تم شراء النسخة المحدودة بنجاح (-${res.tx.price} CrayBux · تقسيم 50/10/10/30).`,
        });
      } catch (err) {
        store.setEconomyNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر شراء النسخة المعروضة.',
        });
      }
    },
    [getEconomyActor],
  );

  const handleListResale = useCallback(
    async (inventoryId: string, price: number) => {
      const actor = getEconomyActor();
      const store = useClientStore.getState();
      try {
        await listItemForResale({ sellerId: actor.uid, inventoryId, price });
        await refreshEconomy();
        store.setEconomyNotice({
          kind: 'ok',
          text: `تم عرض النسخة في سوق إعادة البيع بسعر ${price} CrayBux.`,
        });
      } catch (err) {
        store.setEconomyNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر عرض العنصر لإعادة البيع.',
        });
      }
    },
    [getEconomyActor, refreshEconomy],
  );

  const handleEquipAsset = useCallback(
    async (asset: CatalogAsset) => {
      const actor = getEconomyActor();
      const store = useClientStore.getState();
      try {
        const verified = await verifyAndEquipAsset(actor.uid, asset.assetId);
        const nextAvatar = mapAssetToAvatarPatch(verified.asset, store.avatar);
        if (!nextAvatar) return;
        store.setAvatar(nextAvatar);
        handleApplyAvatarConfig(nextAvatar);
        store.setEconomyNotice({
          kind: 'ok',
          text: `تم ارتداء «${verified.asset.nameAr}» ومزامنته على شخصيتك والغرفة.`,
        });
      } catch (err) {
        store.setEconomyNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر ارتداء العنصر.',
        });
      }
    },
    [getEconomyActor, handleApplyAvatarConfig],
  );

  const handleCheckPass = useCallback(
    async (passId: string): Promise<boolean> => {
      const actor = getEconomyActor();
      try {
        const res = await checkGamePass(actor.uid, passId);
        useClientStore.getState().setEconomyNotice({
          kind: res.owned ? 'ok' : 'error',
          text: res.owned
            ? 'تحقق الخادم: حسابك يمتلك هذا التصريح فعلاً.'
            : 'تحقق الخادم: لا تمتلك هذا التصريح بعد.',
        });
        return res.owned;
      } catch {
        return false;
      }
    },
    [getEconomyActor],
  );

  const handleSelectCreator = useCallback(async (creatorId: string) => {
    try {
      const summary = await fetchCreatorRevenue(creatorId);
      useClientStore.getState().setEconomyCreatorSummary(summary);
    } catch (err) {
      useClientStore.getState().setEconomyNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحميل أرباح المبدع.',
      });
    }
  }, []);

  const handleRunEscrowRelease = useCallback(
    async (simulateDaysAhead: number) => {
      const store = useClientStore.getState();
      try {
        const res = await triggerEscrowRelease(simulateDaysAhead);
        const currentCreator = store.economyCreatorSummary?.creatorId;
        if (currentCreator) {
          const [summary] = await Promise.all([
            fetchCreatorRevenue(currentCreator),
            refreshEconomy(),
          ]);
          store.setEconomyCreatorSummary(summary);
        } else {
          await refreshEconomy();
        }
        store.setEconomyNotice({
          kind: 'ok',
          text:
            res.releasedCount > 0
              ? `تم تحرير ${res.releasedCount} قيد ضمان بإجمالي ${res.releasedAmount} CrayBux (Σ = ${res.globalZeroSum.sum}).`
              : `لا توجد قيود مستحقة جديدة (تشغيل آمن متكرر · Σ = ${res.globalZeroSum.sum}).`,
        });
      } catch (err) {
        store.setEconomyNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر تشغيل مهمة تحرير الضمان.',
        });
      }
    },
    [refreshEconomy],
  );

  // ---- Stage 6: Hub Discovery & One-Click Multi-Place Play ----
  const getAcceptedFriendUids = useCallback((): string[] => {
    const state = useClientStore.getState();
    if (!state.authUid) return [];
    return state.friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => (f.requesterId === state.authUid ? f.addresseeId : f.requesterId));
  }, []);

  const hubFilterRef = useRef<{ sortBy: GameSortMode; genre: GameGenre | 'all'; query: string }>({
    sortBy: 'players',
    genre: 'all',
    query: '',
  });

  const refreshHubFeed = useCallback(
    async (opts?: { sortBy?: GameSortMode; genre?: GameGenre | 'all'; query?: string }) => {
      if (opts) {
        hubFilterRef.current = {
          sortBy: opts.sortBy ?? hubFilterRef.current.sortBy,
          genre: opts.genre ?? hubFilterRef.current.genre,
          query: opts.query ?? hubFilterRef.current.query,
        };
      }
      const store = useClientStore.getState();
      store.setHubStatus(true, null);
      try {
        const res = await fetchHubFeed({
          sortBy: hubFilterRef.current.sortBy,
          genre: hubFilterRef.current.genre,
          query: hubFilterRef.current.query,
          friendUids: getAcceptedFriendUids(),
        });
        store.setHubFeed(res);
      } catch (err) {
        store.setHubStatus(
          false,
          err instanceof Error ? err.message : 'تعذر تحميل قائمة الألعاب.',
        );
      }
    },
    [getAcceptedFriendUids],
  );

  const handleOpenGameDetail = useCallback(
    async (gameId: string) => {
      try {
        return await fetchGameDetail(gameId, getAcceptedFriendUids());
      } catch {
        return null;
      }
    },
    [getAcceptedFriendUids],
  );

  const handlePlayGame = useCallback(
    async (gameId: string, roomId?: string) => {
      const store = useClientStore.getState();
      const engine = engineRef.current;
      try {
        const rawScene = await fetchGameSceneJson(gameId);
        if (engine) {
          const loaded = engine.loadPlaceFromJson(rawScene);
          if (!loaded.ok) {
            store.setHubStatus(false, loaded.error);
            return;
          }
        }
        store.setActiveGameId(gameId);
        store.setShowSceneDrawer(false);
        store.setShowAvatarEditor(false);
        store.setShowAccountDrawer(false);
        store.setShowMultiplayerDrawer(false);
        store.setShowStoreDrawer(false);
        mpAutoJoinedRef.current = true;
        store.setAppState('playing');
        connectMultiplayer(roomId, gameId);
        void refreshHubFeed();
      } catch (err) {
        store.setHubStatus(
          false,
          err instanceof Error ? err.message : 'تعذر تشغيل اللعبة.',
        );
      }
    },
    [connectMultiplayer, refreshHubFeed],
  );

  const handleReturnToHub = useCallback(() => {
    const store = useClientStore.getState();
    mpClientRef.current?.disconnect();
    store.resetMpSession();
    engineRef.current?.clearRemotePlayers();
    store.setShowSceneDrawer(false);
    store.setShowAvatarEditor(false);
    store.setShowAccountDrawer(false);
    store.setShowMultiplayerDrawer(false);
    store.setShowStoreDrawer(false);
    store.setAppState('title');
    hubFilterRef.current = { sortBy: 'players', genre: 'all', query: '' };
    void refreshHubFeed({ sortBy: 'players', genre: 'all', query: '' });
  }, [refreshHubFeed]);

  useEffect(() => {
    void refreshHubFeed();
    const timer = window.setInterval(() => {
      if (useClientStore.getState().appState === 'title') {
        void refreshHubFeed();
      }
    }, 10_000);

    // Support direct one-click invite URLs: ?game=<id>&room=<id>&autostart=1
    let cancelled = false;
    let deepLinkTimer: number | undefined;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const targetGame = params.get('game');
      const targetRoom = params.get('room') ?? undefined;
      if (targetGame && /^[a-zA-Z0-9_-]{3,40}$/.test(targetGame)) {
        let attempts = 0;
        const launchWhenReady = (): void => {
          if (cancelled) return;
          if (engineRef.current || attempts >= 25) {
            void handlePlayGame(targetGame, targetRoom);
            return;
          }
          attempts += 1;
          deepLinkTimer = window.setTimeout(launchWhenReady, 200);
        };
        deepLinkTimer = window.setTimeout(launchWhenReady, 150);
      }
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (deepLinkTimer !== undefined) {
        window.clearTimeout(deepLinkTimer);
      }
    };
  }, [refreshHubFeed, handlePlayGame]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#102033]">
      <AuthSync onApplyAvatar={handleApplyAvatarConfig} />
      {/* Isolated WebGL canvas mount outside React HUD reconciliation */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {stage5Mode && errorMessage ? (
        <div
          dir="rtl"
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102033]/95 p-6 text-white"
        >
          <div className="w-full max-w-md rounded-xl border border-[#FF4D4D]/40 bg-[#15283f] p-6 text-center shadow-2xl">
            <h1 className="text-lg font-bold text-[#fecaca]">تعذر تشغيل عالم اللعبة</h1>
            <p className="mt-2 break-words text-sm text-white/85">{errorMessage}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] rounded-lg bg-[#FF3B5C] px-5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                إعادة المحاولة
              </button>
              {onLeaveGame && (
                <button
                  type="button"
                  onClick={() => {
                    useClientStore.getState().setError(null);
                    onLeaveGame();
                  }}
                  className="min-h-[44px] rounded-lg border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  العودة للرئيسية
                </button>
              )}
            </div>
          </div>
        </div>
      ) : stage5Mode ? (
        <InGameHudOverlay
          onRespawn={handleRespawn}
          onResetCamera={handleResetCamera}
          onToggleShiftLock={handleToggleShiftLock}
          onLeaveGame={() => {
            mpClientRef.current?.disconnect();
            useClientStore.getState().resetMpSession();
            engineRef.current?.clearRemotePlayers();
            if (onLeaveGame) {
              onLeaveGame();
            } else {
              handleReturnToHub();
            }
          }}
          onSendChat={handleSendChat}
          onSendEmote={handleSendEmote}
          onTouchMove={handleTouchMove}
          onTouchJump={handleTouchJump}
          onTouchLookDelta={handleTouchLookDelta}
          onZoomDelta={handleTouchZoomDelta}
        />
      ) : (
        <Suspense fallback={null}>
          <GameHud
            onStart={handleStart}
            onRespawn={handleRespawn}
            onResetCamera={handleResetCamera}
            onToggleShiftLock={handleToggleShiftLock}
            onTouchMove={handleTouchMove}
            onTouchJump={handleTouchJump}
            onTouchLookDelta={handleTouchLookDelta}
            onApplyAvatarConfig={handleApplyAvatarConfig}
            onUploadClothing={handleUploadClothing}
            onUploadGlb={handleUploadGlb}
            onClearGlb={handleClearGlb}
            onResetAvatar={handleResetAvatar}
            onJoinRoom={(roomId) => connectMultiplayer(roomId)}
            onRefreshRooms={refreshRoomsAndFriends}
            onSendChat={handleSendChat}
            onSendEmote={handleSendEmote}
            onSendPing={handleSendPing}
            onSendOversizedUnreliableTest={handleSendOversizedUnreliableTest}
            onSendForgedTeleport={handleSendForgedTeleport}
            onRefreshEconomy={() => void refreshEconomy()}
            onBuyAsset={handleBuyAsset}
            onBuyResale={handleBuyResale}
            onListResale={handleListResale}
            onEquipAsset={handleEquipAsset}
            onCheckPass={handleCheckPass}
            onSelectCreator={handleSelectCreator}
            onRunEscrowRelease={handleRunEscrowRelease}
            onPlayGame={handlePlayGame}
            onOpenGameDetail={handleOpenGameDetail}
            onRefreshHubFeed={(opts) => void refreshHubFeed(opts)}
            onReturnToHub={handleReturnToHub}
          />
        </Suspense>
      )}
    </main>
  );
}
