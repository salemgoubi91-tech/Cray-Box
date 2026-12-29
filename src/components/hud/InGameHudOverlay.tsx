import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  Camera,
  Check,
  Compass,
  Flag,
  Flashlight,
  Hand,
  Heart,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  MoreHorizontal,
  Paintbrush,
  Pickaxe,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Smartphone,
  Smile,
  UserPlus,
  Users,
  Wrench,
  X,
  Ban,
} from 'lucide-react';
import { useClientStore } from '../../client/store';
import { useI18n } from '../../i18n/I18nProvider';
import { useOnboardingStore } from '../../state/onboardingStore';
import { filterPartyMessage, useStage4Store } from '../../state/stage4Store';
import { Badge, BrandLogo, Button } from '../ui';
import { MobileTouchHud } from './MobileTouchHud';

export interface InGameHudOverlayProps {
  onRespawn: () => void;
  onResetCamera: () => void;
  onToggleShiftLock: () => void;
  onLeaveGame: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (kind: 'wave' | 'cheer') => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchJump: (pressed: boolean) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  onZoomDelta?: (delta: number) => void;
}

const HOTBAR_SLOTS = [
  { id: '1', keyCode: 'Digit1', labelKey: 'hud.slots.s1', icon: Wrench },
  { id: '2', keyCode: 'Digit2', labelKey: 'hud.slots.s2', icon: Pickaxe },
  { id: '3', keyCode: 'Digit3', labelKey: 'hud.slots.s3', icon: Paintbrush },
  { id: '4', keyCode: 'Digit4', labelKey: 'hud.slots.s4', icon: Layers },
  { id: '5', keyCode: 'Digit5', labelKey: 'hud.slots.s5', icon: Compass },
  { id: '6', keyCode: 'Digit6', labelKey: 'hud.slots.s6', icon: Flashlight },
  { id: '7', keyCode: 'Digit7', labelKey: 'hud.slots.s7', icon: Camera },
  { id: '8', keyCode: 'Digit8', labelKey: 'hud.slots.s8', icon: Hand },
  { id: '9', keyCode: 'Digit9', labelKey: 'hud.slots.s9', icon: MapIcon },
  { id: '0', keyCode: 'Digit0', labelKey: 'hud.slots.s0', icon: Backpack },
] as const;

const EMOTES = [
  { id: 'wave', mpKind: 'wave' as const, labelKey: 'hud.emotes.wave' },
  { id: 'cheer', mpKind: 'cheer' as const, labelKey: 'hud.emotes.cheer' },
  { id: 'laugh', mpKind: null, labelKey: 'hud.emotes.laugh' },
  { id: 'clap', mpKind: null, labelKey: 'hud.emotes.clap' },
  { id: 'point', mpKind: null, labelKey: 'hud.emotes.point' },
  { id: 'sit', mpKind: null, labelKey: 'hud.emotes.sit' },
  { id: 'dance', mpKind: null, labelKey: 'hud.emotes.dance' },
  { id: 'salute', mpKind: null, labelKey: 'hud.emotes.salute' },
] as const;

type ReportReasonKey = 'harassment' | 'scam' | 'inappropriate' | 'cheating';

interface LocalChatItem {
  id: string;
  sender: string;
  text: string;
  filtered?: boolean;
}

export function InGameHudOverlay({
  onRespawn,
  onResetCamera,
  onToggleShiftLock,
  onLeaveGame,
  onSendChat,
  onSendEmote,
  onTouchMove,
  onTouchJump,
  onTouchLookDelta,
  onZoomDelta,
}: InGameHudOverlayProps) {
  const { locale, t } = useI18n();

  const appState = useClientStore((s) => s.appState);
  const setAppState = useClientStore((s) => s.setAppState);
  const shiftLock = useClientStore((s) => s.shiftLock);
  const isTouchDevice = useClientStore((s) => s.isTouchDevice);
  const mpStatus = useClientStore((s) => s.mpStatus);
  const mpSelfId = useClientStore((s) => s.mpSelfId);
  const mpRoster = useClientStore((s) => s.mpRoster);
  const mpChatMessages = useClientStore((s) => s.mpChatMessages);

  const account = useOnboardingStore((s) => s.account);
  const ageBracket = account?.ageBracket ?? '13-17';
  const username = account?.username || (locale === 'ar' ? 'زائر' : 'guest');

  const friends = useStage4Store((s) => s.friends);
  const partyMemberIds = useStage4Store((s) => s.partyMemberIds);

  const partyMembers = useMemo(
    () => friends.filter((f) => partyMemberIds.includes(f.id)),
    [friends, partyMemberIds],
  );
  const partyCount = 1 + partyMembers.length;

  const canUseVoice = ageBracket === '13-17' || ageBracket === '18+';
  const chatDisabled = ageBracket === '5-8';
  const chatStrict = ageBracket === '9-12';

  // Top bar & collapsible panel state
  const [chatOpen, setChatOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [previewMobileHud, setPreviewMobileHud] = useState(false);

  // Hotbar & Emote Wheel
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Health Bar (shown ONLY when damaged < 100%, regenerates smoothly)
  const [health, setHealth] = useState(100);
  const lastDamageAtRef = useRef<number>(0);

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<LocalChatItem[]>([]);

  // System Menu state (opens automatically on Escape via appState === 'paused')
  const menuOpen = appState === 'paused';
  const [menuTab, setMenuTab] = useState<'players' | 'settings'>('players');
  const [addedPlayerIds, setAddedPlayerIds] = useState<string[]>([]);
  const [blockedPlayerIds, setBlockedPlayerIds] = useState<string[]>([]);

  // Settings inside System Menu
  const [movementMode, setMovementMode] = useState<'keyboard' | 'touch'>(
    isTouchDevice ? 'touch' : 'keyboard',
  );
  const [sensitivity, setSensitivity] = useState(6);
  const [audioVolume, setAudioVolume] = useState(80);
  const [graphicsQuality, setGraphicsQuality] = useState<'low' | 'balanced' | 'high'>('balanced');
  const [reducedMotion, setReducedMotion] = useState(false);

  // Abuse report modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReportReasonKey>('harassment');
  const [reportNote, setReportNote] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Keyboard shortcuts: 1-9/0 hotbar, B emote wheel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (reportOpen) {
        if (e.code === 'Escape') setReportOpen(false);
        return;
      }
      if (menuOpen) return;

      const slotIdx = HOTBAR_SLOTS.findIndex((s) => s.keyCode === e.code);
      if (slotIdx !== -1) {
        setActiveSlotIdx(slotIdx);
        return;
      }
      if (e.code === 'KeyB' && !e.repeat) {
        e.preventDefault();
        setEmoteWheelOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, reportOpen]);

  // Smooth health regeneration after taking damage
  useEffect(() => {
    if (health >= 100) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastDamageAtRef.current < 2200) return;
      setHealth((prev) => Math.min(100, prev + 5));
    }, 600);
    return () => window.clearInterval(timer);
  }, [health]);

  const triggerTestDamage = () => {
    lastDamageAtRef.current = Date.now();
    setHealth((prev) => Math.max(10, prev - 25));
    setMoreOpen(false);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatDisabled) return;
    const res = filterPartyMessage(chatInput, chatStrict);
    if (!res.allowed) {
      setChatError(t('hud.chatMessageBlocked'));
      return;
    }
    setChatError(null);
    if (mpStatus === 'connected') {
      onSendChat(res.sanitized);
    } else {
      setLocalMessages((prev) => [
        ...prev,
        {
          id: `loc-${Date.now()}`,
          sender: username,
          text: res.sanitized,
          filtered: res.wasFiltered,
        },
      ]);
    }
    setChatInput('');
  };

  const handlePlayEmote = (emote: (typeof EMOTES)[number]) => {
    if (emote.mpKind) {
      onSendEmote(emote.mpKind);
    }
    setEmoteWheelOpen(false);
    showToast(`${t('hud.emotePlayed')} ${t(emote.labelKey)}`);
  };

  const handleOpenReport = (targetName?: string) => {
    setReportTarget(targetName ?? null);
    setReportReason('harassment');
    setReportNote('');
    setReportSent(false);
    setMoreOpen(false);
    setReportOpen(true);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    setReportSent(true);
    window.setTimeout(() => {
      setReportOpen(false);
      showToast(t('hud.reportSubmitted'));
    }, 650);
  };

  const combinedMessages = useMemo(() => {
    const remote = mpChatMessages.map((m) => ({
      id: m.id,
      sender: m.displayName || m.username,
      text: m.text,
      filtered: m.filtered,
    }));
    return [...remote, ...localMessages].slice(-30);
  }, [mpChatMessages, localMessages]);

  // Roster shown in System Menu -> Players tab
  const playersList = useMemo(() => {
    if (mpRoster.length > 0) {
      return mpRoster.map((p) => ({
        id: p.playerId,
        name: p.displayName || p.username,
        isSelf: p.playerId === mpSelfId,
      }));
    }
    return [
      { id: 'self', name: username, isSelf: true },
      ...partyMembers.map((f) => ({
        id: f.id,
        name: locale === 'ar' ? f.displayNameAr : f.displayNameEn,
        isSelf: false,
      })),
    ];
  }, [mpRoster, mpSelfId, username, partyMembers, locale]);

  const showMobileHud = isTouchDevice || previewMobileHud || movementMode === 'touch';

  const activeSlot = HOTBAR_SLOTS[activeSlotIdx];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* 1. Unified 44px Top Bar at logical start (safe-area aware) */}
      <header className="pointer-events-auto fixed top-[max(12px,env(safe-area-inset-top,0px))] start-[max(12px,env(safe-area-inset-left,0px))] rtl:start-[max(12px,env(safe-area-inset-right,0px))] z-20 flex h-[44px] max-w-[calc(100vw-24px-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px))] items-center gap-1 rounded-[10px] border border-white/15 bg-[#13141A]/78 px-1.5 text-white shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={() => setAppState(menuOpen ? 'playing' : 'paused')}
          aria-label={t('hud.menu')}
          className="cb-focus-ring inline-flex h-[36px] min-w-[36px] items-center gap-1.5 rounded-[7px] px-2 hover:bg-white/12 cursor-pointer"
        >
          <BrandLogo size="sm" showWordmark={false} />
          <Menu size={16} aria-hidden="true" />
        </button>

        <div className="h-5 w-px bg-white/15" aria-hidden="true" />

        {/* Chat toggle */}
        <button
          type="button"
          onClick={() => {
            setChatOpen((v) => !v);
            setPartyOpen(false);
            setMoreOpen(false);
          }}
          aria-pressed={chatOpen}
          className={`cb-focus-ring inline-flex h-[36px] items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium cursor-pointer transition-colors ${
            chatOpen ? 'bg-[#00A8E8]/25 text-[#7DD3FC]' : 'text-white/90 hover:bg-white/12'
          }`}
        >
          <MessageSquare size={15} aria-hidden="true" />
          <span className="hidden sm:inline">{t('hud.chat')}</span>
        </button>

        {/* Voice toggle (13+ only) */}
        <button
          type="button"
          disabled={!canUseVoice}
          title={!canUseVoice ? t('hud.voiceDisabledUnder13') : undefined}
          onClick={() => {
            if (!canUseVoice) return;
            setVoiceEnabled((v) => !v);
          }}
          className={`cb-focus-ring inline-flex h-[36px] items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium transition-colors ${
            !canUseVoice
              ? 'cursor-not-allowed text-white/40'
              : voiceEnabled
                ? 'cursor-pointer bg-[#19A974]/25 text-[#86EFAC]'
                : 'cursor-pointer text-white/90 hover:bg-white/12'
          }`}
        >
          {voiceEnabled && canUseVoice ? (
            <Mic size={15} aria-hidden="true" />
          ) : (
            <MicOff size={15} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{t('hud.voice')}</span>
        </button>

        {/* Party quick drawer */}
        <button
          type="button"
          onClick={() => {
            setPartyOpen((v) => !v);
            setChatOpen(false);
            setMoreOpen(false);
          }}
          aria-pressed={partyOpen}
          className={`cb-focus-ring inline-flex h-[36px] items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium cursor-pointer transition-colors ${
            partyOpen ? 'bg-[#00A8E8]/25 text-[#7DD3FC]' : 'text-white/90 hover:bg-white/12'
          }`}
        >
          <Users size={15} aria-hidden="true" />
          <span className="hidden md:inline">{t('hud.party')}</span>
          <span className="tabular-nums text-[12px] text-white/75">{partyCount}</span>
        </button>

        {/* Always-visible Report Abuse button */}
        <button
          type="button"
          onClick={() => handleOpenReport()}
          className="cb-focus-ring inline-flex h-[36px] items-center gap-1.5 rounded-[7px] border border-[#FF4D4D]/40 bg-[#FF4D4D]/15 px-2.5 text-[12px] font-semibold text-[#FCA5A5] hover:bg-[#FF4D4D]/25 cursor-pointer"
        >
          <Flag size={14} aria-hidden="true" />
          <span className="hidden sm:inline">{t('hud.reportAbuse')}</span>
        </button>

        {/* Overflow menu for optional enabled features */}
        <div className="relative">
          <button
            type="button"
            aria-label={t('hud.more')}
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className={`cb-focus-ring inline-flex h-[36px] w-[36px] items-center justify-center rounded-[7px] cursor-pointer ${
              moreOpen ? 'bg-white/20 text-white' : 'text-white/85 hover:bg-white/12'
            }`}
          >
            <MoreHorizontal size={16} aria-hidden="true" />
          </button>

          {moreOpen && (
            <div className="absolute top-[46px] end-0 z-30 flex w-56 flex-col gap-1 rounded-[10px] border border-white/15 bg-[#13141A]/95 p-1.5 text-white shadow-lg backdrop-blur-md text-start">
              <button
                type="button"
                onClick={() => {
                  setEmoteWheelOpen((v) => !v);
                  setMoreOpen(false);
                }}
                className="flex min-h-[40px] items-center gap-2.5 rounded-[7px] px-3 text-[13px] hover:bg-white/12 cursor-pointer"
              >
                <Smile size={15} aria-hidden="true" />
                <span>{t('hud.emoteWheel')} (B)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewMobileHud((v) => !v);
                  setMoreOpen(false);
                }}
                className="flex min-h-[40px] items-center gap-2.5 rounded-[7px] px-3 text-[13px] hover:bg-white/12 cursor-pointer"
              >
                <Smartphone size={15} aria-hidden="true" />
                <span>
                  {previewMobileHud ? t('hud.mobileHudHide') : t('hud.mobileHudToggle')}
                </span>
              </button>
              <button
                type="button"
                onClick={triggerTestDamage}
                className="flex min-h-[40px] items-center gap-2.5 rounded-[7px] px-3 text-[13px] hover:bg-white/12 cursor-pointer"
              >
                <Heart size={15} aria-hidden="true" />
                <span>{t('hud.testDamage')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  setMoreOpen(false);
                }}
                className="flex min-h-[40px] items-center gap-2.5 rounded-[7px] px-3 text-[13px] hover:bg-white/12 cursor-pointer"
              >
                <Camera size={15} aria-hidden="true" />
                <span>{locale === 'ar' ? 'إعادة الكاميرا' : 'Reset Camera'}</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Collapsible Chat Panel */}
      {chatOpen && (
        <aside className="pointer-events-auto fixed top-[64px] start-3 z-30 flex h-[300px] w-[min(340px,calc(100vw-24px))] flex-col rounded-[10px] border border-white/15 bg-[#13141A]/85 text-white shadow-lg backdrop-blur-md text-start">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="text-[13px] font-semibold">{t('hud.chat')}</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label={t('controls.close')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-white/15 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          {chatDisabled ? (
            <div className="flex flex-1 items-center justify-center p-4 text-center text-[13px] text-white/75">
              {t('hud.chatBlockedUnder9')}
            </div>
          ) : (
            <>
              {chatStrict && (
                <div className="border-b border-white/10 bg-[#D97706]/20 px-3 py-1.5 text-[11px] text-[#FDE68A]">
                  {t('hud.chatFilteredNotice')}
                </div>
              )}

              <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-2 text-[13px]">
                {combinedMessages.length === 0 ? (
                  <p className="text-[12px] text-white/50">{t('hud.chatEmpty')}</p>
                ) : (
                  combinedMessages.map((msg) => (
                    <div key={msg.id} className="leading-snug">
                      <span className="font-semibold text-[#7DD3FC]">{msg.sender}: </span>
                      <span className="text-white/90">{msg.text}</span>
                    </div>
                  ))
                )}
              </div>

              {chatError && (
                <div className="px-3 pb-1 text-[11px] text-[#FCA5A5]">{chatError}</div>
              )}

              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-1.5 border-t border-white/10 p-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t('hud.chatPlaceholder')}
                  className="min-w-0 flex-1 rounded-[7px] border border-white/15 bg-white/10 px-2.5 py-2 text-[14px] text-white placeholder:text-white/45 focus:border-[#00A8E8] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={t('hud.chatSend')}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[7px] bg-[#00A8E8] text-white hover:opacity-90 cursor-pointer"
                >
                  <Send size={15} aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </aside>
      )}

      {/* Collapsible Party Quick Panel */}
      {partyOpen && (
        <aside className="pointer-events-auto fixed top-[64px] start-3 z-30 flex w-[min(300px,calc(100vw-24px))] flex-col rounded-[10px] border border-white/15 bg-[#13141A]/85 p-3 text-white shadow-lg backdrop-blur-md text-start">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div>
              <h3 className="text-[13px] font-semibold">{t('hud.party')}</h3>
              <p className="text-[11px] text-white/60 tabular-nums">
                {partyCount} / 6 · {t('hud.partyCapacity')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPartyOpen(false)}
              aria-label={t('controls.close')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-white/15 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            <li className="flex items-center justify-between rounded-[7px] bg-white/8 px-2.5 py-2">
              <span dir="ltr">@{username}</span>
              <span className="text-[11px] text-[#7DD3FC]">{t('hud.youLabel')}</span>
            </li>
            {partyMembers.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-[7px] bg-white/5 px-2.5 py-2"
              >
                <span>{locale === 'ar' ? m.displayNameAr : m.displayNameEn}</span>
                {m.trusted && (
                  <span className="text-[11px] text-[#86EFAC]">{t('social.trustedBadge')}</span>
                )}
              </li>
            ))}
          </ul>
          {partyMembers.length === 0 && (
            <p className="mt-2 text-[11px] text-white/60">{t('hud.partyEmpty')}</p>
          )}
        </aside>
      )}

      {/* Brief calm action toast */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-16 end-3 z-40 rounded-[8px] border border-white/15 bg-[#13141A]/90 px-3 py-2 text-[13px] font-medium text-white shadow-md backdrop-blur-md">
          {toastMsg}
        </div>
      )}

      {/* Mobile Touch Controls (shown automatically on touch screens or preview toggle) */}
      {showMobileHud && !menuOpen && !reportOpen && (
        <MobileTouchHud
          onMove={onTouchMove}
          onJump={onTouchJump}
          onInteract={() => {
            onSendEmote('wave');
            showToast(`${t('hud.interactTriggered')} · ${t(activeSlot.labelKey)}`);
          }}
          onLookDelta={onTouchLookDelta}
          onZoomDelta={onZoomDelta}
        />
      )}

      {/* Radial 8-slot Emote Wheel (button or B key) */}
      {emoteWheelOpen && !menuOpen && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/25 backdrop-blur-[1px]">
          <div className="relative h-[280px] w-[280px]">
            <button
              type="button"
              onClick={() => setEmoteWheelOpen(false)}
              aria-label={t('controls.close')}
              className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#13141A]/90 text-white hover:bg-[#1E202B] cursor-pointer"
            >
              <X size={20} aria-hidden="true" />
            </button>
            {EMOTES.map((emote, idx) => {
              const angle = (idx / EMOTES.length) * Math.PI * 2 - Math.PI / 2;
              const radius = 104;
              const x = 140 + Math.cos(angle) * radius;
              const y = 140 + Math.sin(angle) * radius;
              return (
                <button
                  key={emote.id}
                  type="button"
                  onClick={() => handlePlayEmote(emote)}
                  style={{ left: x, top: y }}
                  className="cb-focus-ring absolute flex h-[58px] w-[68px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[10px] border border-white/20 bg-[#13141A]/88 px-2 text-[12px] font-semibold text-white hover:border-[#00A8E8] hover:bg-[#1B2230] cursor-pointer"
                >
                  {t(emote.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom HUD: Conditional Health Bar (ONLY when damaged) + 10-slot Hotbar */}
      {!menuOpen && (
        <div className="pointer-events-none fixed bottom-[max(12px,env(safe-area-inset-bottom,0px))] inset-x-0 z-10 flex flex-col items-center gap-2 px-2 sm:px-3">
          {health < 100 && (
            <div
              role="progressbar"
              aria-label={t('hud.healthLabel')}
              aria-valuenow={health}
              aria-valuemin={0}
              aria-valuemax={100}
              className="flex w-[min(280px,80vw)] items-center gap-2 rounded-[8px] border border-white/15 bg-[#13141A]/80 px-2.5 py-1.5 backdrop-blur-sm"
            >
              <Heart size={14} className="shrink-0 text-[#FF4D4D]" aria-hidden="true" />
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#FF4D4D] transition-all duration-200"
                  style={{ width: `${health}%` }}
                />
              </div>
              <span className="tabular-nums text-[12px] font-semibold text-white">{health}</span>
            </div>
          )}

          <div className="pointer-events-auto flex max-w-full items-center gap-0.5 sm:gap-1 overflow-x-auto rounded-[10px] border border-white/15 bg-[#13141A]/78 p-1 sm:p-1.5 backdrop-blur-md">
            {HOTBAR_SLOTS.map((slot, idx) => {
              const Icon = slot.icon;
              const isSelected = idx === activeSlotIdx;
              return (
                <button
                  key={slot.id}
                  type="button"
                  title={t(slot.labelKey)}
                  aria-label={`${slot.id} - ${t(slot.labelKey)}`}
                  aria-pressed={isSelected}
                  onClick={() => setActiveSlotIdx(idx)}
                  className={`cb-focus-ring relative flex h-[38px] w-[38px] sm:h-[44px] sm:w-[44px] shrink-0 flex-col items-center justify-center rounded-[7px] border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#00A8E8] bg-[#00A8E8]/25 text-white'
                      : 'border-transparent bg-white/5 text-white/75 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <span className="absolute top-0.5 start-1 text-[9px] font-semibold leading-none text-white/60 tabular-nums">
                    {slot.id}
                  </span>
                  <Icon size={16} aria-hidden="true" />
                </button>
              );
            })}

            <div className="mx-0.5 h-6 sm:h-7 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setEmoteWheelOpen((v) => !v)}
              title={t('hud.emoteHint')}
              aria-label={t('hud.emoteWheel')}
              className="cb-focus-ring flex h-[38px] w-[38px] sm:h-[44px] sm:w-[44px] shrink-0 items-center justify-center rounded-[7px] bg-white/5 text-white/85 hover:bg-white/15 cursor-pointer"
            >
              <Smile size={17} aria-hidden="true" />
            </button>
          </div>
          <span className="sr-only">{t(activeSlot.labelKey)}</span>
        </div>
      )}

      {/* 2. System Menu Overlay (Escape / Menu) */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('hud.systemTitle')}
          className="pointer-events-auto fixed inset-0 z-[110] flex items-center justify-center bg-[#0B0C10]/65 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-primary)] shadow-xl text-start">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--cb-border)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <BrandLogo size="sm" showWordmark={false} />
                <h2 className="cb-heading-md">{t('hud.systemTitle')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setAppState('playing')}
                aria-label={t('controls.close')}
                className="cb-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {/* Primary Actions Bar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--cb-border)] bg-[var(--cb-subtle)]/50 px-5 py-3">
              <Button
                variant="primary"
                startIcon={<Play size={15} className="fill-current" aria-hidden="true" />}
                onClick={() => setAppState('playing')}
              >
                {t('hud.resume')}
              </Button>
              <Button
                variant="outline"
                startIcon={<RotateCcw size={15} aria-hidden="true" />}
                onClick={() => {
                  onRespawn();
                  setAppState('playing');
                }}
              >
                {t('hud.respawn')}
              </Button>
              <Button
                variant="ghost"
                startIcon={<LogOut size={15} aria-hidden="true" />}
                onClick={onLeaveGame}
                className="ms-auto text-[var(--cb-error)]"
              >
                {t('hud.leave')}
              </Button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-[var(--cb-border)] px-5">
              <button
                type="button"
                onClick={() => setMenuTab('players')}
                className={`min-h-[44px] border-b-2 px-4 text-[14px] font-semibold cursor-pointer transition-colors ${
                  menuTab === 'players'
                    ? 'border-[var(--cb-secondary-accent)] text-[var(--cb-text-primary)]'
                    : 'border-transparent text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                {t('hud.tabPlayers')} ({playersList.length})
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('settings')}
                className={`min-h-[44px] border-b-2 px-4 text-[14px] font-semibold cursor-pointer transition-colors ${
                  menuTab === 'settings'
                    ? 'border-[var(--cb-secondary-accent)] text-[var(--cb-text-primary)]'
                    : 'border-transparent text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                {t('hud.tabSettings')}
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {menuTab === 'players' ? (
                <div className="space-y-2.5">
                  {playersList.map((player) => {
                    const isAdded = addedPlayerIds.includes(player.id);
                    const isBlocked = blockedPlayerIds.includes(player.id);
                    return (
                      <div
                        key={player.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-4 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-[var(--cb-text-primary)]">
                            {player.name}
                          </span>
                          {player.isSelf && <Badge variant="cyan">{t('hud.youLabel')}</Badge>}
                          {isBlocked && <Badge variant="error">{t('hud.blockedPlayer')}</Badge>}
                        </div>
                        {!player.isSelf && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              disabled={isAdded}
                              startIcon={
                                isAdded ? (
                                  <Check size={14} aria-hidden="true" />
                                ) : (
                                  <UserPlus size={14} aria-hidden="true" />
                                )
                              }
                              onClick={() =>
                                setAddedPlayerIds((prev) =>
                                  prev.includes(player.id) ? prev : [...prev, player.id],
                                )
                              }
                            >
                              {isAdded ? t('hud.addedPlayer') : t('hud.addPlayer')}
                            </Button>
                            <Button
                              variant="ghost"
                              startIcon={<Ban size={14} aria-hidden="true" />}
                              onClick={() =>
                                setBlockedPlayerIds((prev) =>
                                  prev.includes(player.id)
                                    ? prev.filter((x) => x !== player.id)
                                    : [...prev, player.id],
                                )
                              }
                            >
                              {isBlocked ? t('hud.blockedPlayer') : t('hud.blockPlayer')}
                            </Button>
                            <Button
                              variant="ghost"
                              startIcon={<Flag size={14} aria-hidden="true" />}
                              onClick={() => handleOpenReport(player.name)}
                              className="text-[var(--cb-error)]"
                            >
                              {t('hud.reportAbuse')}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {playersList.length <= 1 && (
                    <p className="pt-1 cb-caption text-[var(--cb-text-muted)]">
                      {t('hud.noOtherPlayers')}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Camera mode */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3">
                    <span className="font-medium">{t('hud.settingCamera')}</span>
                    <div className="flex gap-2">
                      <Button
                        variant={!shiftLock ? 'secondary' : 'outline'}
                        onClick={() => {
                          if (shiftLock) onToggleShiftLock();
                        }}
                      >
                        {t('hud.cameraFollow')}
                      </Button>
                      <Button
                        variant={shiftLock ? 'secondary' : 'outline'}
                        onClick={() => {
                          if (!shiftLock) onToggleShiftLock();
                        }}
                      >
                        {t('hud.cameraShift')}
                      </Button>
                    </div>
                  </div>

                  {/* Movement mode */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3">
                    <span className="font-medium">{t('hud.settingMovement')}</span>
                    <div className="flex gap-2">
                      <Button
                        variant={movementMode === 'keyboard' ? 'secondary' : 'outline'}
                        onClick={() => setMovementMode('keyboard')}
                      >
                        {t('hud.moveKeyboard')}
                      </Button>
                      <Button
                        variant={movementMode === 'touch' ? 'secondary' : 'outline'}
                        onClick={() => setMovementMode('touch')}
                      >
                        {t('hud.moveTouch')}
                      </Button>
                    </div>
                  </div>

                  {/* Camera sensitivity */}
                  <label className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3">
                    <span className="font-medium">
                      {t('hud.settingSensitivity')}{' '}
                      <span className="tabular-nums text-[var(--cb-text-secondary)]">
                        ({sensitivity})
                      </span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={sensitivity}
                      onChange={(e) => setSensitivity(Number(e.target.value))}
                      className="w-44 accent-[#00A8E8]"
                    />
                  </label>

                  {/* Audio volume */}
                  <label className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3">
                    <span className="font-medium">
                      {t('hud.settingAudio')}{' '}
                      <span className="tabular-nums text-[var(--cb-text-secondary)]">
                        ({audioVolume}%)
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={audioVolume}
                      onChange={(e) => setAudioVolume(Number(e.target.value))}
                      className="w-44 accent-[#00A8E8]"
                    />
                  </label>

                  {/* Graphics quality */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3">
                    <span className="font-medium">{t('hud.settingGraphics')}</span>
                    <div className="flex gap-1.5">
                      {(['low', 'balanced', 'high'] as const).map((q) => (
                        <Button
                          key={q}
                          variant={graphicsQuality === q ? 'secondary' : 'outline'}
                          onClick={() => setGraphicsQuality(q)}
                        >
                          {t(
                            q === 'low'
                              ? 'hud.graphicsLow'
                              : q === 'balanced'
                                ? 'hud.graphicsBalanced'
                                : 'hud.graphicsHigh',
                          )}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Accessibility */}
                  <label className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--cb-border)] px-4 py-3 cursor-pointer">
                    <div>
                      <div className="font-medium">{t('hud.settingAccessibility')}</div>
                      <div className="cb-caption text-[var(--cb-text-secondary)]">
                        {t('hud.accessibilityReducedMotion')}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={reducedMotion}
                      onChange={(e) => setReducedMotion(e.target.checked)}
                      className="h-5 w-5 accent-[#00A8E8]"
                    />
                  </label>

                  {/* Explicitly Locked by Developer Setting */}
                  <div className="rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] px-4 py-3 opacity-85">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[var(--cb-text-secondary)]">
                        {t('hud.settingLockedTitle')}
                      </span>
                      <Badge variant="warning" icon={<Lock size={12} aria-hidden="true" />}>
                        {t('hud.lockedByDeveloper')}
                      </Badge>
                    </div>
                    <p className="mt-1.5 cb-caption text-[var(--cb-text-muted)]">
                      {t('hud.lockedReason')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Abuse Report Modal */}
      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('hud.reportTitle')}
          className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-5 text-[var(--cb-text-primary)] shadow-xl text-start"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cb-border)]">
              <div className="flex items-center gap-2">
                <ShieldAlert size={18} className="text-[var(--cb-error)]" aria-hidden="true" />
                <h3 className="cb-heading-sm">{t('hud.reportTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label={t('controls.close')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] hover:bg-[var(--cb-subtle)] cursor-pointer"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {reportSent ? (
              <div className="py-8 text-center">
                <Badge variant="success" icon={<Check size={14} aria-hidden="true" />}>
                  {t('hud.reportSubmitted')}
                </Badge>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {reportTarget && (
                  <p className="cb-body-sm text-[var(--cb-text-secondary)]">
                    <span className="font-semibold text-[var(--cb-text-primary)]">
                      {reportTarget}
                    </span>
                  </p>
                )}

                <div>
                  <label className="mb-1.5 block cb-label-md font-semibold">
                    {t('hud.reportReasonLabel')}
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value as ReportReasonKey)}
                    className="min-h-[44px] w-full rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-3 text-[15px] text-[var(--cb-text-primary)] focus:border-[var(--cb-secondary-accent)] focus:outline-none"
                  >
                    <option value="harassment">{t('hud.reportReasons.harassment')}</option>
                    <option value="scam">{t('hud.reportReasons.scam')}</option>
                    <option value="inappropriate">{t('hud.reportReasons.inappropriate')}</option>
                    <option value="cheating">{t('hud.reportReasons.cheating')}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block cb-label-md font-semibold">
                    {t('hud.reportNoteLabel')}
                  </label>
                  <textarea
                    rows={3}
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder={t('hud.reportNotePlaceholder')}
                    className="w-full rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3 text-[15px] text-[var(--cb-text-primary)] focus:border-[var(--cb-secondary-accent)] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button variant="ghost" onClick={() => setReportOpen(false)}>
                    {t('controls.cancel')}
                  </Button>
                  <Button variant="primary" type="submit">
                    {t('hud.reportSubmit')}
                  </Button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
