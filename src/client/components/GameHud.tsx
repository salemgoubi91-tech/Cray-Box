import React from 'react';
import {
  Crosshair,
  FileCode2,
  Footprints,
  Gamepad2,
  Home,
  Pause,
  Radio,
  RotateCcw,
  ShoppingBag,
  UserCog,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AccountSocialDrawer } from '../../hub/AccountSocialDrawer';
import { HubShell } from '../../hub/HubShell';
import { MarketplaceDrawer } from '../../hub/MarketplaceDrawer';
import type { CatalogAsset } from '../../shared/economySchemas';

const StudioShell = React.lazy(() =>
  import('../../studio/StudioShell').then((m) => ({ default: m.StudioShell })),
);
import type { GameDetailResponse, GameGenre, GameSortMode } from '../../shared/hubSchemas';
import { AvatarAttachmentSlot, AvatarConfig } from '../avatar/schema';
import { useClientStore } from '../store';
import { AvatarEditorDrawer } from './AvatarEditorDrawer';
import { MultiplayerDrawer } from './MultiplayerDrawer';
import { TouchControls } from './TouchControls';
import { SceneJsonModal } from './SceneJsonModal';

interface GameHudProps {
  onStart: () => void;
  onRespawn: () => void;
  onResetCamera: () => void;
  onToggleShiftLock: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchJump: (pressed: boolean) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  getPlaceJson: () => string;
  loadPlaceJson: (raw: string) => { ok: true; nodeCount: number } | { ok: false; error: string };
  onApplyAvatarConfig: (config: AvatarConfig) => void;
  onUploadClothing: (
    slot: 'shirt' | 'pants' | 'tshirt',
    image: HTMLImageElement | null,
    fileName: string | null,
  ) => void;
  onUploadGlb: (
    slot: AvatarAttachmentSlot,
    buffer: ArrayBuffer,
    fileName: string,
  ) => Promise<void>;
  onClearGlb: (slot: AvatarAttachmentSlot) => void;
  onResetAvatar: () => void;
  onJoinRoom: (roomId?: string) => void;
  onRefreshRooms: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (kind: 'wave' | 'cheer') => void;
  onSendPing: () => void;
  onSendOversizedUnreliableTest: () => void;
  onSendForgedTeleport: () => void;
  onRefreshEconomy: () => void;
  onBuyAsset: (assetId: string, saleKind: 'direct' | 'in_game') => Promise<void>;
  onBuyResale: (inventoryId: string) => Promise<void>;
  onListResale: (inventoryId: string, price: number) => Promise<void>;
  onEquipAsset: (asset: CatalogAsset) => Promise<void>;
  onCheckPass: (passId: string) => Promise<boolean>;
  onSelectCreator: (creatorId: string) => Promise<void>;
  onRunEscrowRelease: (simulateDaysAhead: number) => Promise<void>;
  onPlayGame: (gameId: string, roomId?: string) => Promise<void>;
  onOpenGameDetail: (gameId: string) => Promise<GameDetailResponse | null>;
  onRefreshHubFeed: (opts?: { sortBy?: GameSortMode; genre?: GameGenre | 'all'; query?: string }) => void;
  onReturnToHub: () => void;
  onOpenStudio: () => void;
}

function CrayBoxEmblem() {
  return (
    <svg
      width="42"
      height="42"
      viewBox="0 0 42 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M21 3L37 12V30L21 39L5 30V12L21 3Z" fill="#102033" stroke="#F59E0B" strokeWidth="2.5" />
      <path d="M21 3L37 12L21 21L5 12L21 3Z" fill="#F59E0B" />
      <path d="M21 21L37 12V30L21 39V21Z" fill="#2F78D6" />
      <path d="M21 21L5 12V30L21 39V21Z" fill="#DF5A47" />
      <circle cx="21" cy="12" r="3" fill="#FFF4D1" />
    </svg>
  );
}

export function GameHud({
  onStart,
  onRespawn,
  onResetCamera,
  onToggleShiftLock,
  onTouchMove,
  onTouchJump,
  onTouchLookDelta,
  getPlaceJson,
  loadPlaceJson,
  onApplyAvatarConfig,
  onUploadClothing,
  onUploadGlb,
  onClearGlb,
  onResetAvatar,
  onJoinRoom,
  onRefreshRooms,
  onSendChat,
  onSendEmote,
  onSendPing,
  onSendOversizedUnreliableTest,
  onSendForgedTeleport,
  onRefreshEconomy,
  onBuyAsset,
  onBuyResale,
  onListResale,
  onEquipAsset,
  onCheckPass,
  onSelectCreator,
  onRunEscrowRelease,
  onPlayGame,
  onOpenGameDetail,
  onRefreshHubFeed,
  onReturnToHub,
  onOpenStudio,
}: GameHudProps) {
  const appState = useClientStore((s) => s.appState);
  const errorMessage = useClientStore((s) => s.errorMessage);
  const placeName = useClientStore((s) => s.placeName);
  const nodeCount = useClientStore((s) => s.nodeCount);
  const partCount = useClientStore((s) => s.partCount);
  const shiftLock = useClientStore((s) => s.shiftLock);
  const isRunning = useClientStore((s) => s.isRunning);
  const muted = useClientStore((s) => s.muted);
  const showTouchOverlay = useClientStore((s) => s.showTouchOverlay);
  const showSceneDrawer = useClientStore((s) => s.showSceneDrawer);
  const showAvatarEditor = useClientStore((s) => s.showAvatarEditor);
  const showAccountDrawer = useClientStore((s) => s.showAccountDrawer);
  const showMultiplayerDrawer = useClientStore((s) => s.showMultiplayerDrawer);
  const showStoreDrawer = useClientStore((s) => s.showStoreDrawer);
  const economySpendable = useClientStore((s) => s.economyBalances.spendable);
  const mpRosterCount = useClientStore((s) => s.mpRoster.length);
  const mpUnreadChat = useClientStore((s) => s.mpUnreadChat);
  const mpStatus = useClientStore((s) => s.mpStatus);
  const userProfile = useClientStore((s) => s.userProfile);
  const avatarAnimState = useClientStore((s) => s.avatarAnimState);
  const avatarRigType = useClientStore((s) => s.avatar.rigType);
  const playerCoords = useClientStore((s) => s.playerCoords);
  const setAppState = useClientStore((s) => s.setAppState);
  const toggleRunning = useClientStore((s) => s.toggleRunning);
  const toggleMuted = useClientStore((s) => s.toggleMuted);
  const setShowTouchOverlay = useClientStore((s) => s.setShowTouchOverlay);
  const setShowSceneDrawer = useClientStore((s) => s.setShowSceneDrawer);
  const setShowAvatarEditor = useClientStore((s) => s.setShowAvatarEditor);
  const setShowAccountDrawer = useClientStore((s) => s.setShowAccountDrawer);
  const setShowMultiplayerDrawer = useClientStore((s) => s.setShowMultiplayerDrawer);
  const setShowStoreDrawer = useClientStore((s) => s.setShowStoreDrawer);

  if (appState === 'loading') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#102033] text-[#f4f7fb]">
        <CrayBoxEmblem />
        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">Cray Box</h1>
        <p className="mt-2 text-sm text-[#a6bdd4]">جاري تجهيز العالم ومحرك الفيزياء…</p>
      </div>
    );
  }

  if (appState === 'error') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#102033] p-6 text-[#f4f7fb]">
        <div className="w-full max-w-md rounded-xl border border-[#ef5b4a]/40 bg-[#15283f] p-6 text-center shadow-xl">
          <h1 className="text-xl font-bold text-[#fecaca]">تعذر تشغيل المشهد ثلاثي الأبعاد</h1>
          <p className="mt-2 text-sm text-[#cbd5e1]">{errorMessage ?? 'حدث خطأ غير متوقع.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-bold text-[#102033] hover:bg-[#fbbf24]"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {appState === 'studio' ? (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 flex items-center justify-center bg-[#102033] text-sm font-semibold text-[#f4f7fb]">
              جاري تحميل الاستوديو…
            </div>
          }
        >
          <StudioShell
            onExitToHub={onReturnToHub}
            onPlayPublishedGame={(gameId) => {
              void onPlayGame(gameId);
            }}
          />
        </React.Suspense>
      ) : appState === 'title' ? (
        <HubShell
          onPlayGame={onPlayGame}
          onOpenGameDetail={onOpenGameDetail}
          onRefreshFeed={onRefreshHubFeed}
          onOpenAvatar={() => setShowAvatarEditor(true)}
          onOpenStore={() => setShowStoreDrawer(true)}
          onOpenAccount={() => setShowAccountDrawer(true)}
          onOpenStudio={onOpenStudio}
        />
      ) : (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-2 p-2.5 sm:p-4">
        {/* Right side (RTL start): Compact place name, coords, rig & live animation state */}
        <div className="min-w-0 rounded-lg border border-white/12 bg-[#102033]/85 px-2.5 py-1.5 text-[#f4f7fb] shadow-md sm:px-3 sm:py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold leading-tight whitespace-nowrap sm:gap-2 sm:text-xs">
            <span className="max-w-[100px] truncate sm:max-w-none">{placeName}</span>
            <span aria-hidden="true" className="hidden text-white/35 sm:inline">·</span>
            <span className="hidden font-normal text-[#cbd5e1] sm:inline">{nodeCount} عقدة</span>
            <span aria-hidden="true" className="text-white/35">·</span>
            <span dir="ltr" className="font-mono text-[10px] text-[#fcd34d] sm:text-[11px]">
              {avatarRigType}
            </span>
          </div>
          <div
            dir="ltr"
            data-testid="player-coords"
            className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#a6bdd4] whitespace-nowrap sm:mt-1 sm:gap-2 sm:text-[11px]"
          >
            <span>{playerCoords.x.toFixed(0)},{playerCoords.y.toFixed(1)},{playerCoords.z.toFixed(0)}</span>
            <span
              data-testid="player-grounded"
              className={playerCoords.grounded ? 'text-[#5eead4]' : 'text-[#fcd34d]'}
            >
              {playerCoords.grounded ? 'GND' : 'AIR'}
            </span>
            <span
              data-testid="avatar-anim-badge"
              className="hidden uppercase text-[#93c5fd] sm:inline"
            >
              {avatarAnimState}
            </span>
          </div>
        </div>

        {/* Left side (RTL end): Compact utility buttons — fits cleanly on 390px */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-hub-btn"
            aria-label="العودة إلى مركز الألعاب"
            title="مركز الألعاب (Hub)"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToHub();
            }}
            className="hidden h-10 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#102033]/85 px-2.5 text-xs font-semibold text-[#f4f7fb] shadow-md transition-colors whitespace-nowrap shrink-0 hover:bg-[#1a314c] sm:flex"
          >
            <Home className="h-4 w-4 text-[#93c5fd]" />
            <span>الرئيسية</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="store-drawer-btn"
            aria-label="فتح المتجر والاقتصاد"
            aria-pressed={showStoreDrawer}
            title={`المتجر (${economySpendable} CB)`}
            onClick={(e) => {
              e.currentTarget.blur();
              setShowStoreDrawer(!showStoreDrawer);
            }}
            className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:h-10 sm:w-auto sm:px-2.5 ${
              showStoreDrawer
                ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <ShoppingBag className={`h-4 w-4 ${!showStoreDrawer ? 'text-[#fcd34d]' : ''}`} />
            <span dir="ltr" className="hidden items-center gap-1 font-mono sm:inline-flex">
              <span>{economySpendable}</span>
              <span>CB</span>
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="mp-drawer-btn"
            aria-label="فتح اللعب الجماعي والدردشة"
            aria-pressed={showMultiplayerDrawer}
            title="الغرفة واللعب الجماعي"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowMultiplayerDrawer(!showMultiplayerDrawer);
            }}
            className={`relative flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:h-10 sm:w-auto sm:px-2.5 ${
              showMultiplayerDrawer
                ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <Radio
              className={`h-4 w-4 ${
                !showMultiplayerDrawer && mpStatus === 'connected' ? 'text-[#5eead4]' : ''
              }`}
            />
            <span className="hidden sm:inline">
              الغرفة{mpRosterCount > 0 ? ` (${mpRosterCount})` : ''}
            </span>
            {mpUnreadChat > 0 && !showMultiplayerDrawer && (
              <span className="absolute -left-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ef5b4a] px-1 text-[9px] font-bold text-white">
                {mpUnreadChat}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="account-drawer-btn"
            aria-label="فتح الحساب والأصدقاء"
            aria-pressed={showAccountDrawer}
            title={userProfile ? `@${userProfile.username}` : 'الحساب والأصدقاء'}
            onClick={(e) => {
              e.currentTarget.blur();
              setShowAccountDrawer(!showAccountDrawer);
            }}
            className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:h-10 sm:w-auto sm:px-2.5 ${
              showAccountDrawer
                ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">
              {userProfile ? `@${userProfile.username}` : 'الحساب'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="avatar-editor-btn"
            aria-label="فتح محرر الأفاتار"
            aria-pressed={showAvatarEditor}
            title="محرر الأفاتار"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowAvatarEditor(!showAvatarEditor);
            }}
            className={`flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:h-10 sm:w-auto sm:px-2.5 ${
              showAvatarEditor
                ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <UserCog className="h-4 w-4" />
            <span className="hidden sm:inline">الأفاتار</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="run-toggle-btn"
            aria-label={isRunning ? 'التبديل إلى المشي (Q)' : 'التبديل إلى الركض (Q)'}
            aria-pressed={isRunning}
            title={isRunning ? 'ركض (Q)' : 'مشي (Q)'}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleRunning();
            }}
            className={`hidden h-10 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:flex ${
              isRunning
                ? 'border-[#26a69a] bg-[#26a69a] text-[#082f2c]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            {isRunning ? <Zap className="h-4 w-4" /> : <Footprints className="h-4 w-4" />}
            <span>{isRunning ? 'ركض' : 'مشي'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="shift-lock-btn"
            aria-label="تبديل قفل الكاميرا (Shift)"
            aria-pressed={shiftLock}
            title="قفل الكاميرا (Shift)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleShiftLock();
            }}
            className={`hidden h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold shadow-md transition-colors whitespace-nowrap shrink-0 sm:flex ${
              shiftLock
                ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <Crosshair className="h-4 w-4" />
            <span>Shift-Lock</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="إعادة الظهور في نقطة البداية"
            title="إعادة الظهور (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              onRespawn();
            }}
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#102033]/85 text-[#f4f7fb] shadow-md transition-colors hover:bg-[#1a314c] sm:flex"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="إظهار أو إخفاء أزرار اللمس"
            aria-pressed={showTouchOverlay}
            title="أزرار اللمس"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowTouchOverlay(!showTouchOverlay);
            }}
            className={`hidden h-10 w-10 items-center justify-center rounded-lg border shadow-md transition-colors sm:flex ${
              showTouchOverlay
                ? 'border-[#26a69a] bg-[#26a69a] text-[#082f2c]'
                : 'border-white/15 bg-[#102033]/85 text-[#f4f7fb] hover:bg-[#1a314c]'
            }`}
          >
            <Gamepad2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="فتح بيانات المشهد JSON"
            title="بيانات المشهد (place.json)"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowSceneDrawer(true);
            }}
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#102033]/85 text-[#f4f7fb] shadow-md transition-colors hover:bg-[#1a314c] sm:flex"
          >
            <FileCode2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            title="كتم/تشغيل الصوت (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleMuted();
            }}
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#102033]/85 text-[#f4f7fb] shadow-md transition-colors hover:bg-[#1a314c] sm:flex"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="إيقاف مؤقت"
            title="إيقاف مؤقت (Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              setAppState(appState === 'paused' ? 'playing' : 'paused');
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#102033]/85 text-[#f4f7fb] shadow-md transition-colors hover:bg-[#1a314c] sm:h-10 sm:w-10"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Shift-Lock center crosshair reticle */}
      {appState === 'playing' &&
        shiftLock &&
        !showAvatarEditor &&
        !showAccountDrawer &&
        !showMultiplayerDrawer &&
        !showStoreDrawer && (
        <div
          aria-hidden="true"
          data-testid="shift-lock-reticle"
          className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="2.2" fill="#f59e0b" stroke="#102033" strokeWidth="1" />
            <line x1="12" y1="2" x2="12" y2="7" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <line x1="12" y1="17" x2="12" y2="22" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <line x1="2" y1="12" x2="7" y2="12" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
            <line x1="17" y1="12" x2="22" y2="12" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      )}

      {/* Touch Controls (auto on mobile/touch or toggled) */}
      {appState === 'playing' &&
        showTouchOverlay &&
        !showSceneDrawer &&
        !showAvatarEditor &&
        !showAccountDrawer &&
        !showMultiplayerDrawer &&
        !showStoreDrawer && (
          <TouchControls
            onMove={onTouchMove}
            onJump={onTouchJump}
            onLookDelta={onTouchLookDelta}
          />
        )}

      {/* Quiet bottom inline control hint on desktop */}
      {appState === 'playing' &&
        !showTouchOverlay &&
        !showAvatarEditor &&
        !showAccountDrawer &&
        !showMultiplayerDrawer &&
        !showStoreDrawer && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 hidden -translate-x-1/2 rounded-lg bg-[#102033]/72 px-3.5 py-1 text-[11px] text-[#e2ecf7] whitespace-nowrap md:block">
          WASD حركة · Q ركض · Space قفز · سحب لتدوير الكاميرا · Shift قفل الكاميرا · R إعادة الظهور
        </div>
      )}

      {/* Pause Modal */}
      {appState === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="قائمة الإيقاف المؤقت"
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#09131f]/70 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#102033] p-6 text-center text-[#f4f7fb] shadow-2xl">
            <h2 className="font-display text-2xl font-bold">إيقاف مؤقت</h2>
            <p className="mt-1 text-xs text-[#9cb2c9]">
              {placeName} · {partCount} مجسم · {nodeCount} عقدة
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setAppState('playing')}
                className="w-full rounded-lg bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-[#102033] transition-colors hover:bg-[#fbbf24]"
              >
                متابعة اللعب
              </button>
              <button
                type="button"
                onClick={() => {
                  onRespawn();
                  setAppState('playing');
                }}
                className="w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#f4f7fb] transition-colors hover:bg-white/10"
              >
                إعادة الظهور عند البداية
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  setAppState('playing');
                }}
                className="w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#f4f7fb] transition-colors hover:bg-white/10"
              >
                إعادة ضبط الكاميرا
              </button>
              <div className="grid grid-cols-2 gap-2 sm:hidden">
                <button
                  type="button"
                  onClick={() => {
                    onToggleShiftLock();
                    setAppState('playing');
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-semibold text-[#f4f7fb] hover:bg-white/10"
                >
                  {shiftLock ? 'إلغاء القفل' : 'قفل الكاميرا'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTouchOverlay(!showTouchOverlay)}
                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-semibold text-[#f4f7fb] hover:bg-white/10"
                >
                  {showTouchOverlay ? 'إخفاء اللمس' : 'أزرار اللمس'}
                </button>
                <button
                  type="button"
                  onClick={toggleMuted}
                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-semibold text-[#f4f7fb] hover:bg-white/10"
                >
                  {muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppState('playing');
                    setShowSceneDrawer(true);
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-semibold text-[#f4f7fb] hover:bg-white/10"
                >
                  place.json
                </button>
                <button
                  type="button"
                  onClick={toggleRunning}
                  className="col-span-2 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-semibold text-[#f4f7fb] hover:bg-white/10"
                >
                  {isRunning ? 'الوضع الحالي: ركض (اضغط للمشي)' : 'الوضع الحالي: مشي (اضغط للركض)'}
                </button>
              </div>
              <button
                type="button"
                data-testid="pause-hub-btn"
                onClick={onReturnToHub}
                className="w-full rounded-lg px-4 py-2 text-xs font-medium text-[#9cb2c9] transition-colors hover:text-white"
              >
                العودة إلى مركز الألعاب (Hub)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
      )}

      {/* Shared Drawers available from BOTH Hub Home & inside 3D games */}
      <MarketplaceDrawer
        isOpen={showStoreDrawer}
        onClose={() => setShowStoreDrawer(false)}
        onRefreshEconomy={onRefreshEconomy}
        onBuyAsset={onBuyAsset}
        onBuyResale={onBuyResale}
        onListResale={onListResale}
        onEquipAsset={onEquipAsset}
        onCheckPass={onCheckPass}
        onSelectCreator={onSelectCreator}
        onRunEscrowRelease={onRunEscrowRelease}
      />

      {/* Stage 4 — Authoritative Multiplayer Room, Chat & RemoteEvents */}
      <MultiplayerDrawer
        isOpen={showMultiplayerDrawer}
        onClose={() => setShowMultiplayerDrawer(false)}
        onJoinRoom={onJoinRoom}
        onRefreshRooms={onRefreshRooms}
        onSendChat={onSendChat}
        onSendEmote={onSendEmote}
        onSendPing={onSendPing}
        onSendOversizedUnreliableTest={onSendOversizedUnreliableTest}
        onSendForgedTeleport={onSendForgedTeleport}
      />

      {/* Stage 3 — Account, Profiles, Cloud Avatar, Friends & Security Probe */}
      <AccountSocialDrawer
        isOpen={showAccountDrawer}
        onClose={() => setShowAccountDrawer(false)}
        onApplyAvatar={onApplyAvatarConfig}
        onJoinFriendRoom={(roomId, gameId) => {
          void onPlayGame(gameId ?? 'sunlit-courtyard', roomId);
        }}
      />

      {/* Stage 2 — Modular Avatar Editor Drawer */}
      <AvatarEditorDrawer
        isOpen={showAvatarEditor}
        onClose={() => setShowAvatarEditor(false)}
        onApplyConfig={onApplyAvatarConfig}
        onUploadClothing={onUploadClothing}
        onUploadGlb={onUploadGlb}
        onClearGlb={onClearGlb}
        onResetAvatar={onResetAvatar}
      />

      {/* Scene JSON Round-Trip Modal */}
      <SceneJsonModal
        isOpen={showSceneDrawer}
        onClose={() => setShowSceneDrawer(false)}
        getPlaceJson={getPlaceJson}
        loadPlaceJson={loadPlaceJson}
      />
    </>
  );
}
