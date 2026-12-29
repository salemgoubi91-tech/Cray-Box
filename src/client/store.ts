import { create } from 'zustand';
import {
  AvatarAnimationState,
  AvatarConfig,
  DEFAULT_AVATAR_CONFIG,
} from './avatar/schema';
import type {
  FriendshipRecord,
  OutfitRecord,
  PresenceRecord,
  PresenceStatus,
  PublicUserProfile,
} from '../hub/socialSchemas';
import type { ChatMessage, MovementViolation, RoomSummary } from '../shared/mpProtocol';
import type { FriendRoomInfo, MpConnectionStatus } from './multiplayer/mpClient';
import type {
  AccountBalances,
  AccountSnapshot,
  CatalogAsset,
  CreatorRevenueSummary,
  InventoryItem,
  LedgerTx,
} from '../shared/economySchemas';
import type { FriendActiveSession, GameListing } from '../shared/hubSchemas';

export interface MpPlayerRosterItem {
  playerId: string;
  username: string;
  displayName: string;
  isGuest: boolean;
}

export interface MpEventLogItem {
  id: string;
  channel: 'reliable' | 'unreliable' | 'correction' | 'dropped';
  text: string;
  timestampMs: number;
}

export type AppRunState = 'loading' | 'title' | 'playing' | 'paused' | 'studio' | 'error';

export interface PlayerHudCoords {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
}

export interface NoticeState {
  kind: 'ok' | 'error';
  text: string;
}

export interface ClientStoreState {
  appState: AppRunState;
  errorMessage: string | null;
  placeName: string;
  nodeCount: number;
  partCount: number;
  dynamicCount: number;
  shiftLock: boolean;
  isRunning: boolean;
  muted: boolean;
  isTouchDevice: boolean;
  showTouchOverlay: boolean;
  showSceneDrawer: boolean;
  showAvatarEditor: boolean;
  showAccountDrawer: boolean;
  showMultiplayerDrawer: boolean;
  showStoreDrawer: boolean;
  sceneNotice: NoticeState | null;
  playerCoords: PlayerHudCoords;

  // Stage 2 — Modular avatar
  avatar: AvatarConfig;
  avatarPreviewAnim: AvatarAnimationState | null;
  avatarPartCount: number;
  avatarAnimState: AvatarAnimationState;
  avatarNotice: NoticeState | null;
  customClothingNames: { shirt: string | null; pants: string | null; tshirt: string | null };
  customGlbNames: Partial<Record<'Hat' | 'Hair' | 'Back' | 'Waist' | 'Grip', string>>;

  // Stage 3 — Accounts & social
  authReady: boolean;
  authUid: string | null;
  authEmail: string | null;
  authDisplayName: string | null;
  authPhotoUrl: string | null;
  authEmailVerified: boolean;
  userProfile: PublicUserProfile | null;
  privateEmail: string | null;
  profileLoading: boolean;
  cloudAvatarLoaded: boolean;
  cloudAvatarSaving: boolean;
  cloudAvatarSyncedAt: number | null;
  myPresenceStatus: PresenceStatus;
  friendships: FriendshipRecord[];
  peerProfiles: Record<string, PublicUserProfile>;
  peerPresence: Record<string, PresenceRecord>;
  outfits: OutfitRecord[];
  socialNotice: NoticeState | null;

  // Stage 4 — Authoritative multiplayer
  mpStatus: MpConnectionStatus;
  mpError: string | null;
  mpRoomId: string | null;
  mpSelfId: string | null;
  mpRoster: MpPlayerRosterItem[];
  mpActiveRooms: RoomSummary[];
  mpFriendRooms: Record<string, FriendRoomInfo>;
  mpChatMessages: ChatMessage[];
  mpChatNotice: NoticeState | null;
  mpCorrectionCount: number;
  mpLastCorrectionReason: MovementViolation | null;
  mpEventLog: MpEventLogItem[];
  mpUnreadChat: number;

  // Stage 5 — Economy & marketplace
  economyUid: string | null;
  economyBalances: AccountBalances;
  economyCatalog: CatalogAsset[];
  economyResaleListings: InventoryItem[];
  economyOwnedAssetIds: string[];
  economyInventory: InventoryItem[];
  economyGamePasses: string[];
  economyLedgerTxs: LedgerTx[];
  economyGlobalZeroSum: { ok: boolean; sum: number };
  economyCreatorSummary: CreatorRevenueSummary | null;
  economyNotice: NoticeState | null;

  // Stage 6 — Hub discovery & active game
  activeGameId: string;
  hubGames: GameListing[];
  hubTotalPlayers: number;
  hubFriendsPlaying: FriendActiveSession[];
  hubLoading: boolean;
  hubError: string | null;

  setAppState: (state: AppRunState) => void;
  setError: (message: string | null) => void;
  setPlaceStats: (name: string, nodeCount: number, partCount: number, dynamicCount: number) => void;
  setShiftLock: (active: boolean) => void;
  toggleShiftLock: () => void;
  setIsRunning: (running: boolean) => void;
  toggleRunning: () => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  setIsTouchDevice: (isTouch: boolean) => void;
  setShowTouchOverlay: (show: boolean) => void;
  setShowSceneDrawer: (show: boolean) => void;
  setShowAvatarEditor: (show: boolean) => void;
  setShowAccountDrawer: (show: boolean) => void;
  setShowMultiplayerDrawer: (show: boolean) => void;
  setShowStoreDrawer: (show: boolean) => void;
  setSceneNotice: (notice: NoticeState | null) => void;
  setPlayerCoords: (coords: PlayerHudCoords) => void;

  setAvatar: (config: AvatarConfig) => void;
  updateAvatar: (updater: (prev: AvatarConfig) => AvatarConfig) => void;
  resetAvatar: () => void;
  setAvatarPreviewAnim: (anim: AvatarAnimationState | null) => void;
  setAvatarRuntimeInfo: (partCount: number, animState: AvatarAnimationState) => void;
  setAvatarNotice: (notice: NoticeState | null) => void;
  setCustomClothingName: (slot: 'shirt' | 'pants' | 'tshirt', name: string | null) => void;
  setCustomGlbName: (slot: 'Hat' | 'Hair' | 'Back' | 'Waist' | 'Grip', name: string | null) => void;

  // Stage 3 setters
  setAuthSnapshot: (snap: {
    authReady: boolean;
    authUid: string | null;
    authEmail: string | null;
    authDisplayName: string | null;
    authPhotoUrl: string | null;
    authEmailVerified: boolean;
  }) => void;
  setProfileLoading: (loading: boolean) => void;
  setUserProfile: (profile: PublicUserProfile | null) => void;
  setPrivateEmail: (email: string | null) => void;
  setCloudAvatarState: (patch: {
    loaded?: boolean;
    saving?: boolean;
    syncedAt?: number | null;
  }) => void;
  setMyPresenceStatus: (status: PresenceStatus) => void;
  setFriendships: (items: FriendshipRecord[]) => void;
  mergePeerData: (
    profiles: Record<string, PublicUserProfile>,
    presence: Record<string, PresenceRecord>,
  ) => void;
  setOutfits: (outfits: OutfitRecord[]) => void;
  setSocialNotice: (notice: NoticeState | null) => void;
  clearSocialSession: () => void;

  // Stage 4 setters
  setMpStatus: (status: MpConnectionStatus, error?: string | null) => void;
  setMpRoomInfo: (roomId: string | null, selfId: string | null) => void;
  setMpRoster: (roster: MpPlayerRosterItem[]) => void;
  upsertMpRosterPlayer: (player: MpPlayerRosterItem) => void;
  removeMpRosterPlayer: (playerId: string) => void;
  setMpActiveRooms: (rooms: RoomSummary[]) => void;
  setMpFriendRooms: (map: Record<string, FriendRoomInfo>) => void;
  setMpChatHistory: (msgs: ChatMessage[]) => void;
  appendMpChat: (msg: ChatMessage) => void;
  setMpChatNotice: (notice: NoticeState | null) => void;
  recordMpCorrection: (reason: MovementViolation, count: number) => void;
  pushMpEventLog: (item: MpEventLogItem) => void;
  resetMpSession: () => void;

  // Stage 5 setters
  setEconomyAccount: (snapshot: AccountSnapshot) => void;
  setEconomyCatalog: (payload: {
    assets: CatalogAsset[];
    resaleListings: InventoryItem[];
    ownedAssetIds: string[];
    activeGamePasses: string[];
  }) => void;
  setEconomyCreatorSummary: (summary: CreatorRevenueSummary | null) => void;
  setEconomyNotice: (notice: NoticeState | null) => void;

  // Stage 6 setters
  setActiveGameId: (gameId: string) => void;
  setHubFeed: (payload: {
    games: GameListing[];
    totalActivePlayers: number;
    friendsPlaying: FriendActiveSession[];
  }) => void;
  setHubStatus: (loading: boolean, error?: string | null) => void;
}

export const useClientStore = create<ClientStoreState>((set) => ({
  appState: 'loading',
  errorMessage: null,
  placeName: 'Sunlit Courtyard',
  nodeCount: 0,
  partCount: 0,
  dynamicCount: 0,
  shiftLock: false,
  isRunning: false,
  muted: false,
  isTouchDevice: false,
  showTouchOverlay: false,
  showSceneDrawer: false,
  showAvatarEditor: false,
  showAccountDrawer: false,
  showMultiplayerDrawer: false,
  showStoreDrawer: false,
  sceneNotice: null,
  playerCoords: { x: 0, y: 0, z: 10, grounded: true },

  avatar: structuredClone(DEFAULT_AVATAR_CONFIG),
  avatarPreviewAnim: null,
  avatarPartCount: 15,
  avatarAnimState: 'idle',
  avatarNotice: null,
  customClothingNames: { shirt: null, pants: null, tshirt: null },
  customGlbNames: {},

  authReady: false,
  authUid: null,
  authEmail: null,
  authDisplayName: null,
  authPhotoUrl: null,
  authEmailVerified: false,
  userProfile: null,
  privateEmail: null,
  profileLoading: false,
  cloudAvatarLoaded: false,
  cloudAvatarSaving: false,
  cloudAvatarSyncedAt: null,
  myPresenceStatus: 'online',
  friendships: [],
  peerProfiles: {},
  peerPresence: {},
  outfits: [],
  socialNotice: null,

  mpStatus: 'disconnected',
  mpError: null,
  mpRoomId: null,
  mpSelfId: null,
  mpRoster: [],
  mpActiveRooms: [],
  mpFriendRooms: {},
  mpChatMessages: [],
  mpChatNotice: null,
  mpCorrectionCount: 0,
  mpLastCorrectionReason: null,
  mpEventLog: [],
  mpUnreadChat: 0,

  economyUid: null,
  economyBalances: { spendable: 0, escrowPending: 0, earned: 0, platformFee: 0 },
  economyCatalog: [],
  economyResaleListings: [],
  economyOwnedAssetIds: [],
  economyInventory: [],
  economyGamePasses: [],
  economyLedgerTxs: [],
  economyGlobalZeroSum: { ok: true, sum: 0 },
  economyCreatorSummary: null,
  economyNotice: null,

  activeGameId: 'sunlit-courtyard',
  hubGames: [],
  hubTotalPlayers: 0,
  hubFriendsPlaying: [],
  hubLoading: false,
  hubError: null,

  setAppState: (appState) => set({ appState }),
  setError: (errorMessage) => set({ errorMessage, appState: errorMessage ? 'error' : 'loading' }),
  setPlaceStats: (placeName, nodeCount, partCount, dynamicCount) =>
    set({ placeName, nodeCount, partCount, dynamicCount }),
  setShiftLock: (shiftLock) => set({ shiftLock }),
  toggleShiftLock: () => set((s) => ({ shiftLock: !s.shiftLock })),
  setIsRunning: (isRunning) => set({ isRunning }),
  toggleRunning: () => set((s) => ({ isRunning: !s.isRunning })),
  setMuted: (muted) => set({ muted }),
  toggleMuted: () => set((s) => ({ muted: !s.muted })),
  setIsTouchDevice: (isTouchDevice) =>
    set((s) => ({
      isTouchDevice,
      showTouchOverlay: isTouchDevice ? true : s.showTouchOverlay,
    })),
  setShowTouchOverlay: (showTouchOverlay) => set({ showTouchOverlay }),
  setShowSceneDrawer: (showSceneDrawer) =>
    set((s) => ({
      showSceneDrawer,
      showAvatarEditor: showSceneDrawer ? false : s.showAvatarEditor,
      showAccountDrawer: showSceneDrawer ? false : s.showAccountDrawer,
      showMultiplayerDrawer: showSceneDrawer ? false : s.showMultiplayerDrawer,
      showStoreDrawer: showSceneDrawer ? false : s.showStoreDrawer,
    })),
  setShowAvatarEditor: (showAvatarEditor) =>
    set((s) => ({
      showAvatarEditor,
      showSceneDrawer: showAvatarEditor ? false : s.showSceneDrawer,
      showAccountDrawer: showAvatarEditor ? false : s.showAccountDrawer,
      showMultiplayerDrawer: showAvatarEditor ? false : s.showMultiplayerDrawer,
      showStoreDrawer: showAvatarEditor ? false : s.showStoreDrawer,
      avatarPreviewAnim: showAvatarEditor ? s.avatarPreviewAnim : null,
      avatarNotice: showAvatarEditor ? s.avatarNotice : null,
    })),
  setShowAccountDrawer: (showAccountDrawer) =>
    set((s) => ({
      showAccountDrawer,
      showSceneDrawer: showAccountDrawer ? false : s.showSceneDrawer,
      showAvatarEditor: showAccountDrawer ? false : s.showAvatarEditor,
      showMultiplayerDrawer: showAccountDrawer ? false : s.showMultiplayerDrawer,
      showStoreDrawer: showAccountDrawer ? false : s.showStoreDrawer,
      socialNotice: showAccountDrawer ? s.socialNotice : null,
    })),
  setShowMultiplayerDrawer: (showMultiplayerDrawer) =>
    set((s) => ({
      showMultiplayerDrawer,
      showSceneDrawer: showMultiplayerDrawer ? false : s.showSceneDrawer,
      showAvatarEditor: showMultiplayerDrawer ? false : s.showAvatarEditor,
      showAccountDrawer: showMultiplayerDrawer ? false : s.showAccountDrawer,
      showStoreDrawer: showMultiplayerDrawer ? false : s.showStoreDrawer,
      mpUnreadChat: showMultiplayerDrawer ? 0 : s.mpUnreadChat,
      mpChatNotice: showMultiplayerDrawer ? s.mpChatNotice : null,
    })),
  setShowStoreDrawer: (showStoreDrawer) =>
    set((s) => ({
      showStoreDrawer,
      showSceneDrawer: showStoreDrawer ? false : s.showSceneDrawer,
      showAvatarEditor: showStoreDrawer ? false : s.showAvatarEditor,
      showAccountDrawer: showStoreDrawer ? false : s.showAccountDrawer,
      showMultiplayerDrawer: showStoreDrawer ? false : s.showMultiplayerDrawer,
      economyNotice: showStoreDrawer ? s.economyNotice : null,
    })),
  setSceneNotice: (sceneNotice) => set({ sceneNotice }),
  setPlayerCoords: (playerCoords) =>
    set((s) =>
      s.playerCoords.x === playerCoords.x &&
      s.playerCoords.y === playerCoords.y &&
      s.playerCoords.z === playerCoords.z &&
      s.playerCoords.grounded === playerCoords.grounded
        ? s
        : { playerCoords },
    ),

  setAvatar: (avatar) => set({ avatar: structuredClone(avatar) }),
  updateAvatar: (updater) =>
    set((s) => ({ avatar: structuredClone(updater(s.avatar)) })),
  resetAvatar: () =>
    set({
      avatar: structuredClone(DEFAULT_AVATAR_CONFIG),
      avatarPreviewAnim: null,
      customClothingNames: { shirt: null, pants: null, tshirt: null },
      customGlbNames: {},
      avatarNotice: { kind: 'ok', text: 'تمت إعادة ضبط الأفاتار إلى الشكل الافتراضي.' },
    }),
  setAvatarPreviewAnim: (avatarPreviewAnim) => set({ avatarPreviewAnim }),
  setAvatarRuntimeInfo: (avatarPartCount, avatarAnimState) =>
    set((s) =>
      s.avatarPartCount === avatarPartCount && s.avatarAnimState === avatarAnimState
        ? s
        : { avatarPartCount, avatarAnimState },
    ),
  setAvatarNotice: (avatarNotice) => set({ avatarNotice }),
  setCustomClothingName: (slot, name) =>
    set((s) => ({
      customClothingNames: { ...s.customClothingNames, [slot]: name },
    })),
  setCustomGlbName: (slot, name) =>
    set((s) => {
      const next = { ...s.customGlbNames };
      if (name) next[slot] = name;
      else delete next[slot];
      return { customGlbNames: next };
    }),

  setAuthSnapshot: (snap) => set(snap),
  setProfileLoading: (profileLoading) => set({ profileLoading }),
  setUserProfile: (userProfile) => set({ userProfile }),
  setPrivateEmail: (privateEmail) => set({ privateEmail }),
  setCloudAvatarState: (patch) =>
    set((s) => ({
      cloudAvatarLoaded: patch.loaded ?? s.cloudAvatarLoaded,
      cloudAvatarSaving: patch.saving ?? s.cloudAvatarSaving,
      cloudAvatarSyncedAt: patch.syncedAt !== undefined ? patch.syncedAt : s.cloudAvatarSyncedAt,
    })),
  setMyPresenceStatus: (myPresenceStatus) => set({ myPresenceStatus }),
  setFriendships: (friendships) => set({ friendships }),
  mergePeerData: (profiles, presence) =>
    set((s) => ({
      peerProfiles: { ...s.peerProfiles, ...profiles },
      peerPresence: { ...s.peerPresence, ...presence },
    })),
  setOutfits: (outfits) => set({ outfits }),
  setSocialNotice: (socialNotice) => set({ socialNotice }),
  clearSocialSession: () =>
    set({
      userProfile: null,
      privateEmail: null,
      profileLoading: false,
      cloudAvatarLoaded: false,
      cloudAvatarSaving: false,
      cloudAvatarSyncedAt: null,
      friendships: [],
      peerProfiles: {},
      peerPresence: {},
      outfits: [],
      socialNotice: null,
    }),

  setMpStatus: (mpStatus, mpError = null) => set({ mpStatus, mpError }),
  setMpRoomInfo: (mpRoomId, mpSelfId) => set({ mpRoomId, mpSelfId }),
  setMpRoster: (mpRoster) => set({ mpRoster }),
  upsertMpRosterPlayer: (player) =>
    set((s) => {
      const idx = s.mpRoster.findIndex((p) => p.playerId === player.playerId);
      if (idx >= 0) {
        const next = [...s.mpRoster];
        next[idx] = player;
        return { mpRoster: next };
      }
      return { mpRoster: [...s.mpRoster, player] };
    }),
  removeMpRosterPlayer: (playerId) =>
    set((s) => ({ mpRoster: s.mpRoster.filter((p) => p.playerId !== playerId) })),
  setMpActiveRooms: (mpActiveRooms) => set({ mpActiveRooms }),
  setMpFriendRooms: (mpFriendRooms) => set({ mpFriendRooms }),
  setMpChatHistory: (mpChatMessages) => set({ mpChatMessages }),
  appendMpChat: (msg) =>
    set((s) => ({
      mpChatMessages: [...s.mpChatMessages.slice(-49), msg],
      mpUnreadChat: s.showMultiplayerDrawer ? 0 : s.mpUnreadChat + 1,
    })),
  setMpChatNotice: (mpChatNotice) => set({ mpChatNotice }),
  recordMpCorrection: (mpLastCorrectionReason, mpCorrectionCount) =>
    set({ mpLastCorrectionReason, mpCorrectionCount }),
  pushMpEventLog: (item) =>
    set((s) => ({ mpEventLog: [item, ...s.mpEventLog].slice(0, 14) })),
  resetMpSession: () =>
    set({
      mpRoomId: null,
      mpSelfId: null,
      mpRoster: [],
      mpChatMessages: [],
      mpChatNotice: null,
      mpCorrectionCount: 0,
      mpLastCorrectionReason: null,
      mpUnreadChat: 0,
    }),

  setEconomyAccount: (snapshot) =>
    set({
      economyUid: snapshot.uid,
      economyBalances: snapshot.balances,
      economyInventory: snapshot.inventory,
      economyGamePasses: snapshot.gamePasses,
      economyLedgerTxs: snapshot.recentTxs,
      economyGlobalZeroSum: snapshot.globalZeroSum,
    }),
  setEconomyCatalog: (payload) =>
    set({
      economyCatalog: payload.assets,
      economyResaleListings: payload.resaleListings,
      economyOwnedAssetIds: payload.ownedAssetIds,
      economyGamePasses: payload.activeGamePasses,
    }),
  setEconomyCreatorSummary: (economyCreatorSummary) => set({ economyCreatorSummary }),
  setEconomyNotice: (economyNotice) => set({ economyNotice }),

  setActiveGameId: (activeGameId) => set({ activeGameId }),
  setHubFeed: (payload) =>
    set({
      hubGames: payload.games,
      hubTotalPlayers: payload.totalActivePlayers,
      hubFriendsPlaying: payload.friendsPlaying,
      hubLoading: false,
      hubError: null,
    }),
  setHubStatus: (hubLoading, hubError = null) => set({ hubLoading, hubError }),
}));
