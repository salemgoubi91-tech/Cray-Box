import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Hand,
  LogIn,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ROOM_ID_PATTERN, UNRELIABLE_MAX_BYTES } from '../../shared/mpProtocol';
import { useClientStore } from '../store';

type MpTab = 'room' | 'chat' | 'events';

interface MultiplayerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onJoinRoom: (roomId?: string) => void;
  onRefreshRooms: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (kind: 'wave' | 'cheer') => void;
  onSendPing: () => void;
  onSendOversizedUnreliableTest: () => void;
  onSendForgedTeleport: () => void;
}

const STATUS_META = {
  disconnected: { label: 'غير متصل', color: 'bg-[#64748b]' },
  connecting: { label: 'جاري الاتصال…', color: 'bg-[#f59e0b]' },
  reconnecting: { label: 'إعادة الاتصال…', color: 'bg-[#f59e0b]' },
  connected: { label: 'متصل بالخادم', color: 'bg-[#22c55e]' },
  error: { label: 'خطأ في الاتصال', color: 'bg-[#ef5b4a]' },
} as const;

const VIOLATION_LABELS: Record<string, string> = {
  ok: 'سليم',
  teleport: 'قفز غير مشروع (Teleport)',
  speed: 'سرعة زائدة (Speed)',
  gravity: 'طيران/جاذبية (Gravity)',
  noclip: 'اختراق جدار (Noclip)',
  oob: 'خارج حدود العالم',
  invalid_coords: 'إحداثيات غير صالحة',
};

export function MultiplayerDrawer({
  isOpen,
  onClose,
  onJoinRoom,
  onRefreshRooms,
  onSendChat,
  onSendEmote,
  onSendPing,
  onSendOversizedUnreliableTest,
  onSendForgedTeleport,
}: MultiplayerDrawerProps) {
  const [tab, setTab] = useState<MpTab>('room');
  const [roomInput, setRoomInput] = useState('');
  const [chatText, setChatText] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const mpStatus = useClientStore((s) => s.mpStatus);
  const mpError = useClientStore((s) => s.mpError);
  const mpRoomId = useClientStore((s) => s.mpRoomId);
  const mpSelfId = useClientStore((s) => s.mpSelfId);
  const mpRoster = useClientStore((s) => s.mpRoster);
  const mpActiveRooms = useClientStore((s) => s.mpActiveRooms);
  const activeGameId = useClientStore((s) => s.activeGameId);
  const mpFriendRooms = useClientStore((s) => s.mpFriendRooms);
  const mpChatMessages = useClientStore((s) => s.mpChatMessages);
  const mpChatNotice = useClientStore((s) => s.mpChatNotice);
  const mpCorrectionCount = useClientStore((s) => s.mpCorrectionCount);
  const mpLastCorrectionReason = useClientStore((s) => s.mpLastCorrectionReason);
  const mpEventLog = useClientStore((s) => s.mpEventLog);
  const mpUnreadChat = useClientStore((s) => s.mpUnreadChat);
  const friendships = useClientStore((s) => s.friendships);
  const authUid = useClientStore((s) => s.authUid);
  const peerProfiles = useClientStore((s) => s.peerProfiles);

  useEffect(() => {
    if (isOpen) {
      onRefreshRooms();
    }
  }, [isOpen, onRefreshRooms]);

  useEffect(() => {
    if (isOpen && tab === 'chat') {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, tab, mpChatMessages.length]);

  if (!isOpen) return null;

  const statusMeta = STATUS_META[mpStatus];
  const acceptedFriendUids = authUid
    ? friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => (f.requesterId === authUid ? f.addresseeId : f.requesterId))
    : [];
  const joinableFriends = acceptedFriendUids
    .map((uid) => ({ uid, room: mpFriendRooms[uid], profile: peerProfiles[uid] }))
    .filter((item) => item.room !== undefined);

  const handleCopyInvite = async (): Promise<void> => {
    if (!mpRoomId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('game', activeGameId);
    url.searchParams.set('room', mpRoomId);
    url.searchParams.set('autostart', '1');
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handleRoomSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const cleaned = roomInput.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!ROOM_ID_PATTERN.test(cleaned)) return;
    onJoinRoom(cleaned);
    setRoomInput('');
  };

  const handleChatSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatText('');
  };

  return (
    <aside
      role="dialog"
      aria-label="اللعب الجماعي والغرفة"
      data-testid="multiplayer-drawer"
      className="pointer-events-auto fixed bottom-0 right-0 z-30 flex max-h-[68vh] w-full flex-col border-t border-white/15 bg-[#0f1f33] text-[#f4f7fb] shadow-2xl md:bottom-0 md:top-0 md:max-h-none md:w-[360px] md:border-l md:border-t-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold leading-tight">اللعب الجماعي</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#a6bdd4]">
            <span className={`h-2 w-2 rounded-full ${statusMeta.color}`} />
            <span>{statusMeta.label}</span>
            {mpRoomId && (
              <>
                <span aria-hidden="true">·</span>
                <span dir="ltr" data-testid="mp-room-id" className="font-mono text-[#fcd34d]">
                  {mpRoomId}
                </span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          data-testid="close-mp-drawer"
          aria-label="إغلاق لوحة اللعب الجماعي"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#cbd5e1] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mpError && (
        <div role="alert" className="mx-3 mt-2 rounded-lg border border-[#ef5b4a]/40 bg-[#4c1d1b] px-3 py-1.5 text-[11px] text-[#fecaca]">
          {mpError}
        </div>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-white/12 bg-[#0c192a] text-[11px] font-semibold">
        {(
          [
            { id: 'room', label: `الغرفة (${mpRoster.length})`, Icon: Users },
            {
              id: 'chat',
              label: mpUnreadChat > 0 ? `الدردشة (${mpUnreadChat})` : 'الدردشة',
              Icon: MessageSquare,
            },
            { id: 'events', label: 'الأحداث والحماية', Icon: Radio },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`mp-tab-${id}`}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 border-b-2 py-2.5 transition-colors ${
                active
                  ? 'border-[#f59e0b] bg-[#152a45] text-[#f59e0b]'
                  : 'border-transparent text-[#9cb2c9] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {tab === 'room' && (
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs">
            {/* Current Room Card */}
            <div className="rounded-lg border border-white/12 bg-[#0b1726] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-[#9cb2c9]">معرّف الغرفة الحالية</p>
                  <p dir="ltr" className="truncate font-mono text-sm font-bold text-[#fcd34d]">
                    {mpRoomId ?? '—'}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={!mpRoomId}
                    onClick={() => void handleCopyInvite()}
                    className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-[#e2ecf7] hover:bg-white/10 disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedInvite ? 'تم النسخ' : 'رابط'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    aria-label="تحديث الغرف"
                    className="flex items-center justify-center rounded-md border border-white/15 bg-white/5 p-1.5 text-[#cbd5e1] hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {mpStatus !== 'connected' && (
                <button
                  type="button"
                  onClick={() => onJoinRoom(mpRoomId ?? undefined)}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#f59e0b] px-3 py-2 text-xs font-bold text-[#102033] hover:bg-[#fbbf24]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>الاتصال بالغرفة الآن</span>
                </button>
              )}
            </div>

            {/* Players in Room */}
            <section>
              <h3 className="mb-1.5 font-bold text-[#e2ecf7]">اللاعبون المتصلون ({mpRoster.length})</h3>
              {mpRoster.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 p-3 text-center text-[11px] text-[#9cb2c9]">
                  جاري انتظار دخول اللاعبين…
                </p>
              ) : (
                <div className="space-y-1.5" data-testid="mp-roster">
                  {mpRoster.map((p) => (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0b1726] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {p.displayName}
                          {p.playerId === mpSelfId ? ' (أنت)' : ''}
                        </p>
                        <p dir="ltr" className="truncate font-mono text-[10px] text-[#9cb2c9]">
                          @{p.username}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-white/8 px-2 py-0.5 text-[10px] text-[#cbd5e1]">
                        {p.isGuest ? 'زائر' : 'مسجّل'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Join Friend Section */}
            <section>
              <h3 className="mb-1.5 font-bold text-[#e2ecf7]">انضم إلى صديق</h3>
              {joinableFriends.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 p-2.5 text-center text-[11px] text-[#9cb2c9]">
                  لا يوجد أصدقاء متصلون بغرف حالياً، أو شارك رابط الغرفة أعلاه.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {joinableFriends.map(({ uid, room, profile }) => (
                    <div
                      key={uid}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#26a69a]/35 bg-[#0d2a2d] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {profile?.displayName ?? room?.displayName ?? 'صديق'}
                        </p>
                        <p dir="ltr" className="truncate font-mono text-[10px] text-[#99f6e4]">
                          {room?.roomId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (room) onJoinRoom(room.roomId);
                        }}
                        className="shrink-0 rounded-md bg-[#26a69a] px-2.5 py-1 text-[11px] font-bold text-[#082f2c]"
                      >
                        انضمام
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Switch / Join Room by Code */}
            <form onSubmit={handleRoomSubmit} className="space-y-1.5">
              <label className="block font-bold text-[#e2ecf7]">دخول غرفة برمز محدد</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="courtyard-1"
                  className="flex-1 rounded-lg border border-white/15 bg-[#0a1624] px-3 py-1.5 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#f59e0b] px-3 py-1.5 text-[11px] font-bold text-[#102033] hover:bg-[#fbbf24]"
                >
                  دخول
                </button>
              </div>
            </form>

            {/* Active Rooms List */}
            {mpActiveRooms.length > 0 && (
              <section>
                <h3 className="mb-1.5 font-bold text-[#e2ecf7]">الغرف النشطة</h3>
                <div className="space-y-1.5">
                  {mpActiveRooms.map((r) => (
                    <div
                      key={`${r.gameId}:${r.version}:${r.roomId}`}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0b1726] px-3 py-2"
                    >
                      <div>
                        <p dir="ltr" className="font-mono font-semibold text-[#fcd34d]">
                          {r.roomId}
                        </p>
                        <p className="text-[10px] text-[#9cb2c9]">
                          {r.playerCount}/{r.capacity} لاعب · {r.version}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={r.roomId === mpRoomId}
                        onClick={() => onJoinRoom(r.roomId)}
                        className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-[#e2ecf7] hover:bg-white/10 disabled:opacity-45"
                      >
                        {r.roomId === mpRoomId ? 'هنا' : 'انضمام'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div
              data-testid="mp-chat-list"
              className="flex-1 space-y-2 overflow-y-auto px-4 py-3 text-xs"
            >
              {mpChatMessages.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 p-3 text-center text-[11px] text-[#9cb2c9]">
                  لا توجد رسائل بعد. أرسل تحية للغرفة!
                </p>
              ) : (
                mpChatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg border px-2.5 py-1.5 ${
                      msg.senderId === mpSelfId
                        ? 'border-[#f59e0b]/35 bg-[#1b2e47]'
                        : 'border-white/10 bg-[#0b1726]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-[#fcd34d]">{msg.displayName}</span>
                      {msg.filtered && (
                        <span className="rounded bg-[#4c1d1b] px-1.5 py-0.5 text-[9px] text-[#fca5a5]">
                          مُفلترة
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 break-words text-[11px] text-[#f1f5f9]">{msg.text}</p>
                  </div>
                ))
              )}
              <div ref={chatBottomRef} />
            </div>

            {mpChatNotice && (
              <div
                role="alert"
                data-testid="mp-chat-notice"
                className={`mx-3 mb-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                  mpChatNotice.kind === 'error'
                    ? 'border-[#ef5b4a]/40 bg-[#4c1d1b] text-[#fecaca]'
                    : 'border-[#26a69a]/40 bg-[#0d3330] text-[#99f6e4]'
                }`}
              >
                {mpChatNotice.text}
              </div>
            )}

            <form
              onSubmit={handleChatSubmit}
              className="flex items-center gap-1.5 border-t border-white/12 bg-[#0c192a] p-3"
            >
              <input
                type="text"
                data-testid="mp-chat-input"
                maxLength={180}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="اكتب رسالة مفلترة للغرفة…"
                className="flex-1 rounded-lg border border-white/15 bg-[#0a1624] px-3 py-2 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
              />
              <button
                type="submit"
                data-testid="mp-chat-send"
                disabled={mpStatus !== 'connected'}
                aria-label="إرسال الرسالة"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f59e0b] text-[#102033] hover:bg-[#fbbf24] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}

        {tab === 'events' && (
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs">
            {/* Reliable & Unreliable RemoteEvents */}
            <section className="rounded-lg border border-white/12 bg-[#0b1726] p-3">
              <h3 className="font-bold text-[#e2ecf7]">أحداث RemoteEvent الموثوقة وغير الموثوقة</h3>
              <p className="mt-1 text-[10px] text-[#9cb2c9]">
                الموثوقة ≤500 حدث/ثانية · غير الموثوقة ≤{UNRELIABLE_MAX_BYTES} بايت.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={mpStatus !== 'connected'}
                  onClick={() => onSendEmote('wave')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2 text-[11px] font-semibold hover:bg-white/10 disabled:opacity-50"
                >
                  <Hand className="h-3.5 w-3.5 text-[#fcd34d]" />
                  <span>تلويح (موثوق)</span>
                </button>
                <button
                  type="button"
                  disabled={mpStatus !== 'connected'}
                  onClick={() => onSendEmote('cheer')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2 text-[11px] font-semibold hover:bg-white/10 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#5eead4]" />
                  <span>تحية (موثوق)</span>
                </button>
                <button
                  type="button"
                  disabled={mpStatus !== 'connected'}
                  onClick={onSendPing}
                  className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-[#26a69a]/40 bg-[#0d3330] py-2 text-[11px] font-semibold text-[#99f6e4] hover:bg-[#134e4a] disabled:opacity-50"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>إشارة مكان ثلاثية الأبعاد (غير موثوق)</span>
                </button>
              </div>
            </section>

            {/* Server Anti-Cheat Validation Controls */}
            <section className="rounded-lg border border-[#f59e0b]/35 bg-[#15253a] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[#fcd34d]">
                <ShieldAlert className="h-4 w-4" />
                <span>فحص حماية الخادم</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-md bg-[#0b1726] p-2 text-[11px]">
                <div>
                  <span className="block text-[10px] text-[#9cb2c9]">تصحيحات الخادم</span>
                  <span
                    data-testid="mp-correction-count"
                    className="font-mono text-sm font-bold text-[#5eead4] tabular-nums"
                  >
                    {mpCorrectionCount}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#9cb2c9]">آخر رفض</span>
                  <span data-testid="mp-last-reason" className="text-[11px] font-semibold text-[#fca5a5]">
                    {mpLastCorrectionReason ? VIOLATION_LABELS[mpLastCorrectionReason] ?? mpLastCorrectionReason : '—'}
                  </span>
                </div>
              </div>
              <div className="mt-2.5 space-y-1.5">
                <button
                  type="button"
                  disabled={mpStatus !== 'connected'}
                  data-testid="mp-forged-tp-btn"
                  onClick={onSendForgedTeleport}
                  className="w-full rounded-lg bg-[#ef5b4a] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#f06e5f] disabled:opacity-50"
                >
                  اختبار تصحيح Teleport (+25م مزوّر)
                </button>
                <button
                  type="button"
                  disabled={mpStatus !== 'connected'}
                  onClick={onSendOversizedUnreliableTest}
                  className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-[#cbd5e1] hover:bg-white/10 disabled:opacity-50"
                >
                  اختبار رفض حدث غير موثوق (&gt;1000 بايت)
                </button>
              </div>
            </section>

            {/* Recent Event Log */}
            <section>
              <h3 className="mb-1.5 font-bold text-[#e2ecf7]">آخر الأحداث</h3>
              {mpEventLog.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 p-2.5 text-center text-[11px] text-[#9cb2c9]">
                  لم تُسجّل أحداث بعد.
                </p>
              ) : (
                <div className="space-y-1">
                  {mpEventLog.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-md border border-white/10 bg-[#0b1726] px-2.5 py-1.5 text-[10px] text-[#cbd5e1]"
                    >
                      <span
                        className={`ml-1.5 font-mono font-bold ${
                          ev.channel === 'correction' || ev.channel === 'dropped'
                            ? 'text-[#fca5a5]'
                            : ev.channel === 'unreliable'
                              ? 'text-[#5eead4]'
                              : 'text-[#fcd34d]'
                        }`}
                      >
                        [{ev.channel}]
                      </span>
                      <span>{ev.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
