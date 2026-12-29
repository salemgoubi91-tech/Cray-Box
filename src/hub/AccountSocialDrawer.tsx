import React, { useState } from 'react';
import {
  Ban,
  Check,
  CloudUpload,
  Download,
  LogIn,
  LogOut,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AvatarConfig } from '../client/avatar/schema';
import { useClientStore } from '../client/store';
import { auth } from './firebase';
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  normalizeUsername,
  OUTFIT_NAME_MAX,
  PresenceRecord,
  PresenceStatus,
  PublicUserProfile,
  UsernameSchema,
} from './socialSchemas';
import {
  acceptFriendRequest,
  blockUser,
  deleteOutfitById,
  fetchPeersInfo,
  getMyPrivateEmail,
  isUsernameAvailable,
  listMyOutfits,
  loadAvatarFromCloud,
  lookupUserByUsername,
  registerUserProfile,
  removeFriendship,
  runLiveSecurityProbe,
  saveAvatarToCloud,
  saveOutfit,
  SecurityProbeResult,
  sendFriendRequest,
  signInWithGooglePopup,
  signOutAccount,
  updateMyProfile,
  updatePresence,
} from './socialService';

type SocialTab = 'profile' | 'avatar' | 'friends' | 'security';

interface AccountSocialDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyAvatar: (config: AvatarConfig) => void;
  onJoinFriendRoom?: (roomId: string, gameId?: string) => void;
}

const PRESENCE_META: Record<PresenceStatus, { label: string; color: string }> = {
  online: { label: 'متصل', color: 'bg-[#22c55e]' },
  away: { label: 'بعيد', color: 'bg-[#f59e0b]' },
  offline: { label: 'غير متصل', color: 'bg-[#64748b]' },
};

const ROLE_LABELS: Record<string, string> = {
  player: 'لاعب (player)',
  creator: 'مبدع (creator)',
  moderator: 'مشرف (moderator)',
  admin: 'مدير (admin)',
};

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) return 'تم إغلاق نافذة تسجيل الدخول قبل الإكمال.';
  if (msg.includes('popup-blocked')) return 'حظر المتصفح نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.';
  if (msg.includes('USERNAME_TAKEN')) return 'اسم المستخدم محجوز بالفعل، اختر اسماً آخر.';
  if (msg.includes('PROFILE_ALREADY_EXISTS')) return 'هذا الحساب مسجل بالفعل.';
  if (msg.includes('network-request-failed')) return 'تعذر الاتصال بالشبكة، تحقق من الإنترنت ثم حاول مجدداً.';
  return msg.slice(0, 140);
}

export function AccountSocialDrawer({
  isOpen,
  onClose,
  onApplyAvatar,
  onJoinFriendRoom,
}: AccountSocialDrawerProps) {
  const [tab, setTab] = useState<SocialTab>('profile');
  const [busy, setBusy] = useState(false);

  // Registration form
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [usernameCheckMsg, setUsernameCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile edit form
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [profileInitializedFor, setProfileInitializedFor] = useState<string | null>(null);

  // Friend search
  const [searchUsername, setSearchUsername] = useState('');
  const [searchResult, setSearchResult] = useState<{
    profile: PublicUserProfile;
    presence: PresenceRecord | null;
  } | null>(null);
  const [searchEmpty, setSearchEmpty] = useState(false);

  // Outfit creation
  const [outfitName, setOutfitName] = useState('');

  // Live rules probe results
  const [probeResults, setProbeResults] = useState<SecurityProbeResult[] | null>(null);

  const authReady = useClientStore((s) => s.authReady);
  const authUid = useClientStore((s) => s.authUid);
  const authDisplayName = useClientStore((s) => s.authDisplayName);
  const authEmail = useClientStore((s) => s.authEmail);
  const userProfile = useClientStore((s) => s.userProfile);
  const privateEmail = useClientStore((s) => s.privateEmail);
  const profileLoading = useClientStore((s) => s.profileLoading);
  const avatar = useClientStore((s) => s.avatar);
  const cloudAvatarSaving = useClientStore((s) => s.cloudAvatarSaving);
  const cloudAvatarSyncedAt = useClientStore((s) => s.cloudAvatarSyncedAt);
  const myPresenceStatus = useClientStore((s) => s.myPresenceStatus);
  const placeName = useClientStore((s) => s.placeName);
  const friendships = useClientStore((s) => s.friendships);
  const peerProfiles = useClientStore((s) => s.peerProfiles);
  const peerPresence = useClientStore((s) => s.peerPresence);
  const mpFriendRooms = useClientStore((s) => s.mpFriendRooms);
  const outfits = useClientStore((s) => s.outfits);
  const socialNotice = useClientStore((s) => s.socialNotice);
  const setSocialNotice = useClientStore((s) => s.setSocialNotice);
  const setUserProfile = useClientStore((s) => s.setUserProfile);
  const setPrivateEmail = useClientStore((s) => s.setPrivateEmail);
  const setAvatar = useClientStore((s) => s.setAvatar);
  const setCloudAvatarState = useClientStore((s) => s.setCloudAvatarState);
  const setMyPresenceStatus = useClientStore((s) => s.setMyPresenceStatus);
  const setOutfits = useClientStore((s) => s.setOutfits);
  const mergePeerData = useClientStore((s) => s.mergePeerData);

  if (!isOpen) return null;

  // Sync local profile form once per loaded user profile
  if (userProfile && profileInitializedFor !== userProfile.uid) {
    setProfileInitializedFor(userProfile.uid);
    setEditDisplayName(userProfile.displayName);
    setEditBio(userProfile.bio);
  }
  if (!userProfile && profileInitializedFor !== null) {
    setProfileInitializedFor(null);
  }

  const handleSignIn = async (): Promise<void> => {
    setBusy(true);
    setSocialNotice(null);
    try {
      const user = await signInWithGooglePopup();
      if (!regDisplayName && user.displayName) {
        setRegDisplayName(user.displayName.slice(0, DISPLAY_NAME_MAX));
      }
      setSocialNotice({ kind: 'ok', text: 'تم تسجيل الدخول بنجاح.' });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    setBusy(true);
    setSocialNotice(null);
    try {
      await signOutAccount(authUid, placeName);
      setSearchResult(null);
      setProbeResults(null);
      setSocialNotice({ kind: 'ok', text: 'تم تسجيل الخروج.' });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckUsername = async (): Promise<void> => {
    setUsernameCheckMsg(null);
    const norm = normalizeUsername(regUsername);
    const parsed = UsernameSchema.safeParse(norm);
    if (!parsed.success) {
      setUsernameCheckMsg({
        ok: false,
        text: 'استخدم 3-20 حرفاً إنجليزياً صغيراً أو أرقاماً أو _ فقط.',
      });
      return;
    }
    setBusy(true);
    try {
      const available = await isUsernameAvailable(norm);
      setUsernameCheckMsg({
        ok: available,
        text: available ? `@${norm} متاح للحجز.` : `@${norm} محجوز بالفعل.`,
      });
    } catch (err) {
      setUsernameCheckMsg({ ok: false, text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;
    setBusy(true);
    setSocialNotice(null);
    try {
      const created = await registerUserProfile(
        user,
        regUsername,
        regDisplayName || authDisplayName || 'لاعب',
        placeName,
      );
      setUserProfile(created);
      const email = await getMyPrivateEmail(user.uid).catch(() => user.email);
      setPrivateEmail(email);
      setEditDisplayName(created.displayName);
      setEditBio(created.bio);
      setSocialNotice({ kind: 'ok', text: `أهلاً بك يا @${created.username}! تم إنشاء حسابك.` });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!authUid || !userProfile) return;
    setBusy(true);
    setSocialNotice(null);
    try {
      await updateMyProfile(authUid, { displayName: editDisplayName, bio: editBio });
      setUserProfile({
        ...userProfile,
        displayName: editDisplayName.trim(),
        bio: editBio.trim(),
        updatedAtMs: Date.now(),
      });
      setSocialNotice({ kind: 'ok', text: 'تم حفظ بيانات الملف الشخصي.' });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handlePresenceChange = async (status: PresenceStatus): Promise<void> => {
    if (!authUid) return;
    setMyPresenceStatus(status);
    try {
      await updatePresence(authUid, status, placeName);
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    }
  };

  const handleSaveAvatarCloud = async (): Promise<void> => {
    if (!authUid) return;
    setCloudAvatarState({ saving: true });
    setSocialNotice(null);
    try {
      const saved = await saveAvatarToCloud(authUid, avatar);
      setCloudAvatarState({ saving: false, syncedAt: Date.now() });
      const hadLocalCustom =
        avatar.shirtId === 'custom' ||
        avatar.pantsId === 'custom' ||
        avatar.tshirtId === 'custom' ||
        Object.values(avatar.accessories).some((v) => v === 'custom');
      setSocialNotice({
        kind: 'ok',
        text: hadLocalCustom
          ? 'تم حفظ الأفاتار في السحابة (الملفات المرفوعة محلياً تبقى لهذه الجلسة فقط).'
          : `تم حفظ الأفاتار (${saved.rigType}) في حسابك بنجاح.`,
      });
    } catch (err) {
      setCloudAvatarState({ saving: false });
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    }
  };

  const handleLoadAvatarCloud = async (): Promise<void> => {
    if (!authUid) return;
    setBusy(true);
    setSocialNotice(null);
    try {
      const cloud = await loadAvatarFromCloud(authUid);
      if (!cloud) {
        setSocialNotice({ kind: 'error', text: 'لا يوجد أفاتار محفوظ في السحابة بعد.' });
        return;
      }
      setAvatar(cloud);
      onApplyAvatar(cloud);
      setCloudAvatarState({ loaded: true, syncedAt: Date.now() });
      setSocialNotice({ kind: 'ok', text: `تمت استعادة الأفاتار المحفوظ (${cloud.rigType}).` });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOutfit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!authUid) return;
    setBusy(true);
    setSocialNotice(null);
    try {
      await saveOutfit(authUid, outfitName, `هيكل ${avatar.rigType}`, avatar);
      const next = await listMyOutfits(authUid);
      setOutfits(next);
      setOutfitName('');
      setSocialNotice({ kind: 'ok', text: 'تم حفظ الطقم بنجاح.' });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOutfit = async (id: string): Promise<void> => {
    if (!authUid) return;
    setBusy(true);
    try {
      await deleteOutfitById(id);
      setOutfits(outfits.filter((o) => o.id !== id));
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSearchFriend = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSearchResult(null);
    setSearchEmpty(false);
    setSocialNotice(null);
    const norm = normalizeUsername(searchUsername);
    const parsed = UsernameSchema.safeParse(norm);
    if (!parsed.success) {
      setSocialNotice({
        kind: 'error',
        text: 'أدخل اسم مستخدم صحيح (3-20 حرفاً إنجليزياً صغيراً أو أرقاماً أو _).',
      });
      return;
    }
    setBusy(true);
    try {
      const found = await lookupUserByUsername(norm);
      if (!found) {
        setSearchEmpty(true);
        return;
      }
      setSearchResult(found);
      mergePeerData(
        { [found.profile.uid]: found.profile },
        found.presence ? { [found.profile.uid]: found.presence } : {},
      );
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshPresence = async (): Promise<void> => {
    if (!authUid) return;
    const peerIds = friendships.map((f) =>
      f.requesterId === authUid ? f.addresseeId : f.requesterId,
    );
    if (peerIds.length === 0) return;
    setBusy(true);
    try {
      const data = await fetchPeersInfo(peerIds);
      mergePeerData(data.profiles, data.presence);
    } finally {
      setBusy(false);
    }
  };

  const handleRunProbe = async (): Promise<void> => {
    if (!authUid) return;
    setBusy(true);
    setSocialNotice(null);
    try {
      const results = await runLiveSecurityProbe(authUid);
      setProbeResults(results);
      const allBlocked = results.every((r) => r.rejected);
      setSocialNotice({
        kind: allBlocked ? 'ok' : 'error',
        text: allBlocked
          ? 'نجحت جميع فحوصات الحماية: رفض Firestore كل محاولات الكتابة المحظورة.'
          : 'تحذير: بعض الفحوصات لم تُرفض كما هو متوقع.',
      });
    } catch (err) {
      setSocialNotice({ kind: 'error', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const incomingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.addresseeId === authUid,
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === authUid,
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');
  const blockedPairs = friendships.filter((f) => f.status === 'blocked');

  return (
    <aside
      role="dialog"
      aria-label="الحساب والأصدقاء"
      data-testid="account-social-drawer"
      className="pointer-events-auto fixed bottom-0 right-0 z-30 flex max-h-[68vh] w-full flex-col border-t border-white/15 bg-[#0f1f33] text-[#f4f7fb] shadow-2xl md:bottom-0 md:top-0 md:max-h-none md:w-[360px] md:border-l md:border-t-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold leading-tight">الحساب والأصدقاء</h2>
          <p className="mt-0.5 text-[11px] text-[#a6bdd4]">
            {userProfile
              ? `@${userProfile.username} · ${PRESENCE_META[myPresenceStatus].label}`
              : authUid
                ? 'إكمال إنشاء الملف الشخصي'
                : 'سجّل الدخول لحفظ الأفاتار وإضافة الأصدقاء'}
          </p>
        </div>
        <button
          type="button"
          data-testid="close-account-drawer"
          aria-label="إغلاق لوحة الحساب"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#cbd5e1] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Feedback notice */}
      {socialNotice && (
        <div
          role={socialNotice.kind === 'error' ? 'alert' : 'status'}
          className={`mx-3 mt-2.5 rounded-lg border px-3 py-1.5 text-[11px] ${
            socialNotice.kind === 'error'
              ? 'border-[#ef5b4a]/40 bg-[#4c1d1b] text-[#fecaca]'
              : 'border-[#26a69a]/40 bg-[#0d3330] text-[#99f6e4]'
          }`}
        >
          {socialNotice.text}
        </div>
      )}

      {/* State 1: Loading auth */}
      {!authReady || profileLoading ? (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-[#a6bdd4]">
          جاري التحقق من حالة الحساب…
        </div>
      ) : !authUid ? (
        /* State 2: Signed out */
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#f59e0b]/40 bg-[#182e4a] text-[#f59e0b]">
            <Users className="h-7 w-7" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold">انضم إلى Cray Box</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#a6bdd4]">
              احفظ شكل الأفاتار والأطقم في السحابة، احجز اسم مستخدم فريداً، وأضف أصدقاءك مع متابعة
              حالة اتصالهم.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            data-testid="google-signin-btn"
            onClick={() => {
              void handleSignIn();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-[#102033] hover:bg-[#fbbf24] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            <span>{busy ? 'جاري تسجيل الدخول…' : 'تسجيل الدخول بحساب Google'}</span>
          </button>
          <p className="text-[10px] text-[#7f9bb8]">
            يتم عزل بريدك الإلكتروني في مسار خاص بك فقط، وحماية الأدوار والأرصدة على الخادم.
          </p>
        </div>
      ) : !userProfile ? (
        /* State 3: First-time unique username claim */
        <form onSubmit={(e) => void handleRegisterProfile(e)} className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          <div className="rounded-lg border border-[#f59e0b]/35 bg-[#1a2f4a] p-3">
            <p className="font-bold text-[#fcd34d]">أهلاً بك! اختر اسم المستخدم الفريد</p>
            <p className="mt-1 text-[11px] text-[#cbd5e1]">
              الحساب: <span dir="ltr" className="font-mono">{authEmail ?? 'Google'}</span>
            </p>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#e2ecf7]">
              اسم المستخدم (فريد ولا يمكن تغييره)
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                dir="ltr"
                required
                value={regUsername}
                onChange={(e) => {
                  setRegUsername(e.target.value);
                  setUsernameCheckMsg(null);
                }}
                placeholder="cray_player01"
                className="flex-1 rounded-lg border border-white/15 bg-[#0a1624] px-3 py-2 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCheckUsername()}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[11px] font-semibold text-[#fcd34d] hover:bg-white/10"
              >
                فحص
              </button>
            </div>
            {usernameCheckMsg && (
              <p
                className={`mt-1 text-[10px] ${
                  usernameCheckMsg.ok ? 'text-[#5eead4]' : 'text-[#fca5a5]'
                }`}
              >
                {usernameCheckMsg.text}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#e2ecf7]">الاسم الظاهر</label>
            <input
              type="text"
              required
              maxLength={DISPLAY_NAME_MAX}
              value={regDisplayName}
              onChange={(e) => setRegDisplayName(e.target.value)}
              placeholder={authDisplayName ?? 'اسمك في اللعبة'}
              className="w-full rounded-lg border border-white/15 bg-[#0a1624] px-3 py-2 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-[#102033] hover:bg-[#fbbf24] disabled:opacity-60"
          >
            {busy ? 'جاري الإنشاء…' : 'إنشاء الملف الشخصي'}
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs text-[#cbd5e1] hover:bg-white/10"
          >
            تسجيل الخروج
          </button>
        </form>
      ) : (
        /* State 4: Authenticated tabbed hub */
        <>
          <div className="grid grid-cols-4 border-b border-white/12 bg-[#0c192a] text-[11px] font-semibold">
            {(
              [
                { id: 'profile', label: 'حسابي', Icon: UserCheck },
                { id: 'avatar', label: 'الأفاتار', Icon: CloudUpload },
                { id: 'friends', label: 'الأصدقاء', Icon: Users },
                { id: 'security', label: 'الحماية', Icon: ShieldCheck },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`social-tab-${id}`}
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

          <div className="flex-1 overflow-y-auto px-4 py-3 text-xs">
            {tab === 'profile' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-white/12 bg-[#0b1726] p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-white">{userProfile.displayName}</p>
                      <p dir="ltr" className="font-mono text-[11px] text-[#fcd34d]">
                        @{userProfile.username}
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5 rounded-md bg-white/8 px-2 py-1 text-[10px]">
                      <span className={`h-2 w-2 rounded-full ${PRESENCE_META[myPresenceStatus].color}`} />
                      <span>{PRESENCE_META[myPresenceStatus].label}</span>
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 text-[11px]">
                    <div>
                      <span className="block text-[10px] text-[#9cb2c9]">الدور (محمي)</span>
                      <span className="font-semibold text-[#e2ecf7]">
                        {ROLE_LABELS[userProfile.role] ?? userProfile.role}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#9cb2c9]">رصيد CrayBux (محمي)</span>
                      <span dir="ltr" className="font-mono font-bold text-[#5eead4] tabular-nums">
                        {userProfile.balances.spendable}
                      </span>
                    </div>
                  </div>
                  {privateEmail && (
                    <p className="mt-2 border-t border-white/10 pt-2 text-[10px] text-[#9cb2c9]">
                      البريد الخاص (معزول عن الآخرين):{' '}
                      <span dir="ltr" className="font-mono text-[#cbd5e1]">
                        {privateEmail}
                      </span>
                    </p>
                  )}
                </div>

                {/* Presence Toggle */}
                <div>
                  <p className="mb-1.5 font-bold text-[#e2ecf7]">حالة الاتصال</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['online', 'away'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handlePresenceChange(st)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold ${
                          myPresenceStatus === st
                            ? 'border-[#26a69a] bg-[#26a69a]/20 text-[#99f6e4]'
                            : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${PRESENCE_META[st].color}`} />
                        <span>{PRESENCE_META[st].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Edit Display Name & Bio */}
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-2.5">
                  <div>
                    <label className="mb-1 block font-semibold text-[#e2ecf7]">الاسم الظاهر</label>
                    <input
                      type="text"
                      required
                      maxLength={DISPLAY_NAME_MAX}
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#0a1624] px-3 py-2 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#e2ecf7]">
                      النبذة ({editBio.length}/{BIO_MAX})
                    </label>
                    <textarea
                      rows={3}
                      maxLength={BIO_MAX}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#0a1624] px-3 py-2 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#f59e0b] px-4 py-2 text-xs font-bold text-[#102033] hover:bg-[#fbbf24] disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>حفظ التغييرات</span>
                  </button>
                </form>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#ef5b4a]/35 bg-[#4c1d1b]/45 px-4 py-2 text-xs font-semibold text-[#fecaca] hover:bg-[#4c1d1b]/75"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            )}

            {tab === 'avatar' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-white/12 bg-[#0b1726] p-3">
                  <p className="font-bold text-[#e2ecf7]">مزامنة الأفاتار السحابي</p>
                  <p className="mt-1 text-[11px] text-[#a6bdd4]">
                    الهيكل الحالي: <span dir="ltr" className="font-mono text-[#fcd34d]">{avatar.rigType}</span>
                    {cloudAvatarSyncedAt ? ' · متزامن مع حسابك' : ' · لم يُحفظ في السحابة بعد'}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={cloudAvatarSaving || busy}
                      data-testid="cloud-save-avatar-btn"
                      onClick={() => void handleSaveAvatarCloud()}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-[#f59e0b] px-3 py-2 text-[11px] font-bold text-[#102033] hover:bg-[#fbbf24] disabled:opacity-60"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>{cloudAvatarSaving ? 'جاري الحفظ…' : 'حفظ الأفاتار'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLoadAvatarCloud()}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[11px] font-semibold text-[#e2ecf7] hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>استعادة المحفوظ</span>
                    </button>
                  </div>
                </div>

                <form onSubmit={(e) => void handleSaveOutfit(e)} className="space-y-2">
                  <p className="font-bold text-[#e2ecf7]">حفظ طقم جديد (Outfit)</p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      maxLength={OUTFIT_NAME_MAX}
                      value={outfitName}
                      onChange={(e) => setOutfitName(e.target.value)}
                      placeholder="مثال: فارس النجوم"
                      className="flex-1 rounded-lg border border-white/15 bg-[#0a1624] px-3 py-1.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg border border-[#26a69a]/50 bg-[#26a69a]/20 px-3 py-1.5 text-[11px] font-bold text-[#99f6e4] hover:bg-[#26a69a]/35"
                    >
                      حفظ
                    </button>
                  </div>
                </form>

                <div>
                  <p className="mb-1.5 font-bold text-[#e2ecf7]">الأطقم المحفوظة ({outfits.length})</p>
                  {outfits.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-white/15 p-3 text-center text-[11px] text-[#9cb2c9]">
                      لا توجد أطقم محفوظة بعد.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {outfits.map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#0b1726] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{o.name}</p>
                            <p className="text-[10px] text-[#9cb2c9]">{o.avatarConfig.rigType}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAvatar(o.avatarConfig);
                                onApplyAvatar(o.avatarConfig);
                                setSocialNotice({ kind: 'ok', text: `تم ارتداء الطقم "${o.name}".` });
                              }}
                              className="rounded-md bg-[#f59e0b]/20 px-2 py-1 text-[10px] font-bold text-[#fcd34d] hover:bg-[#f59e0b]/35"
                            >
                              ارتداء
                            </button>
                            <button
                              type="button"
                              aria-label="حذف الطقم"
                              onClick={() => void handleDeleteOutfit(o.id)}
                              className="rounded-md border border-[#ef5b4a]/35 p-1 text-[#fca5a5] hover:bg-[#4c1d1b]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'friends' && (
              <div className="space-y-4">
                <form onSubmit={(e) => void handleSearchFriend(e)} className="space-y-1.5">
                  <p className="font-bold text-[#e2ecf7]">إضافة صديق باسم المستخدم</p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={searchUsername}
                      onChange={(e) => setSearchUsername(e.target.value)}
                      placeholder="@username"
                      className="flex-1 rounded-lg border border-white/15 bg-[#0a1624] px-3 py-1.5 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex items-center gap-1 rounded-lg bg-[#f59e0b] px-3 py-1.5 text-[11px] font-bold text-[#102033] hover:bg-[#fbbf24]"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>بحث</span>
                    </button>
                  </div>
                </form>

                {searchEmpty && (
                  <p className="rounded-lg border border-white/10 bg-white/5 p-2.5 text-center text-[11px] text-[#cbd5e1]">
                    لم يُعثر على لاعب بهذا الاسم.
                  </p>
                )}

                {searchResult && (
                  <div className="rounded-lg border border-[#f59e0b]/40 bg-[#162942] p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-white">{searchResult.profile.displayName}</p>
                        <p dir="ltr" className="font-mono text-[10px] text-[#fcd34d]">
                          @{searchResult.profile.username}
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-[10px]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            PRESENCE_META[searchResult.presence?.status ?? 'offline'].color
                          }`}
                        />
                        <span>{PRESENCE_META[searchResult.presence?.status ?? 'offline'].label}</span>
                      </span>
                    </div>
                    {searchResult.profile.uid !== authUid && (
                      <div className="mt-2.5 flex gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void sendFriendRequest(authUid, searchResult.profile.uid)
                              .then(() => {
                                setSocialNotice({ kind: 'ok', text: 'تم إرسال طلب الصداقة.' });
                                setSearchResult(null);
                              })
                              .catch((err) => setSocialNotice({ kind: 'error', text: formatAuthError(err) }));
                          }}
                          className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#26a69a] px-2.5 py-1.5 text-[11px] font-bold text-[#082f2c]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>إضافة صديق</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void blockUser(authUid, searchResult.profile.uid)
                              .then(() => {
                                setSocialNotice({ kind: 'ok', text: 'تم حظر المستخدم.' });
                                setSearchResult(null);
                              })
                              .catch((err) => setSocialNotice({ kind: 'error', text: formatAuthError(err) }));
                          }}
                          className="flex items-center justify-center gap-1 rounded-md border border-[#ef5b4a]/40 bg-[#4c1d1b]/60 px-2.5 py-1.5 text-[11px] text-[#fecaca]"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>حظر</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Incoming requests */}
                {incomingRequests.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 font-bold text-[#fcd34d]">
                      طلبات واردة ({incomingRequests.length})
                    </h3>
                    <div className="space-y-1.5">
                      {incomingRequests.map((req) => {
                        const peer = peerProfiles[req.requesterId];
                        return (
                          <div
                            key={req.pairId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#0b1726] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{peer?.displayName ?? 'لاعب'}</p>
                              <p dir="ltr" className="truncate font-mono text-[10px] text-[#9cb2c9]">
                                @{peer?.username ?? req.requesterId.slice(0, 8)}
                              </p>
                            </div>
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                aria-label="قبول الطلب"
                                onClick={() =>
                                  void acceptFriendRequest(req.pairId).catch((err) =>
                                    setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                  )
                                }
                                className="rounded-md bg-[#22c55e] p-1.5 text-[#052e16]"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="رفض الطلب"
                                onClick={() =>
                                  void removeFriendship(req.pairId).catch((err) =>
                                    setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                  )
                                }
                                className="rounded-md border border-white/15 bg-white/5 p-1.5 text-[#cbd5e1]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Accepted friends */}
                <section>
                  <div className="mb-1.5 flex items-center justify-between">
                    <h3 className="font-bold text-[#e2ecf7]">الأصدقاء ({acceptedFriends.length})</h3>
                    {acceptedFriends.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshPresence()}
                        className="text-[10px] text-[#93c5fd] hover:underline"
                      >
                        تحديث الحالة
                      </button>
                    )}
                  </div>
                  {acceptedFriends.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-white/15 p-3 text-center text-[11px] text-[#9cb2c9]">
                      لا يوجد أصدقاء بعد. ابحث باسم مستخدم صديقك بالأعلى لإضافته.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {acceptedFriends.map((f) => {
                        const peerUid = f.requesterId === authUid ? f.addresseeId : f.requesterId;
                        const peer = peerProfiles[peerUid];
                        const pres = peerPresence[peerUid];
                        const st: PresenceStatus = pres?.status ?? 'offline';
                        return (
                          <div
                            key={f.pairId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#0b1726] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`h-2 w-2 shrink-0 rounded-full ${PRESENCE_META[st].color}`} />
                                <p className="truncate font-semibold text-white">
                                  {peer?.displayName ?? 'لاعب'}
                                </p>
                              </div>
                              <p className="mt-0.5 truncate text-[10px] text-[#9cb2c9]">
                                {PRESENCE_META[st].label}
                                {pres?.currentPlaceName && st !== 'offline'
                                  ? ` · ${pres.currentPlaceName}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {mpFriendRooms[peerUid] && onJoinFriendRoom && (
                                <button
                                  type="button"
                                  data-testid={`join-friend-${peerUid}`}
                                  onClick={() => {
                                    const target = mpFriendRooms[peerUid];
                                    if (target) {
                                      onJoinFriendRoom(target.roomId, target.gameId);
                                    }
                                  }}
                                  className="rounded-md bg-[#26a69a] px-2 py-1 text-[10px] font-bold text-[#082f2c] hover:bg-[#2dd4bf]"
                                >
                                  انضمام
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label="حظر الصديق"
                                onClick={() =>
                                  void blockUser(authUid, peerUid).catch((err) =>
                                    setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                  )
                                }
                                className="rounded-md border border-[#ef5b4a]/35 p-1 text-[#fca5a5] hover:bg-[#4c1d1b]"
                              >
                                <Ban className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="إزالة الصديق"
                                onClick={() =>
                                  void removeFriendship(f.pairId).catch((err) =>
                                    setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                  )
                                }
                                className="rounded-md border border-white/15 p-1 text-[#cbd5e1] hover:bg-white/10"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Outgoing requests */}
                {outgoingRequests.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 font-bold text-[#9cb2c9]">
                      طلبات مرسلة ({outgoingRequests.length})
                    </h3>
                    <div className="space-y-1.5">
                      {outgoingRequests.map((req) => {
                        const peer = peerProfiles[req.addresseeId];
                        return (
                          <div
                            key={req.pairId}
                            className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-1.5"
                          >
                            <span dir="ltr" className="font-mono text-[11px] text-[#cbd5e1]">
                              @{peer?.username ?? req.addresseeId.slice(0, 8)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void removeFriendship(req.pairId).catch((err) =>
                                  setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                )
                              }
                              className="text-[10px] text-[#fca5a5] hover:underline"
                            >
                              إلغاء
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Blocked users */}
                {blockedPairs.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 font-bold text-[#fca5a5]">
                      محظورون ({blockedPairs.length})
                    </h3>
                    <div className="space-y-1.5">
                      {blockedPairs.map((b) => {
                        const peerUid = b.requesterId === authUid ? b.addresseeId : b.requesterId;
                        const peer = peerProfiles[peerUid];
                        const iBlocked = b.blockedBy === authUid;
                        return (
                          <div
                            key={b.pairId}
                            className="flex items-center justify-between rounded-lg border border-[#ef5b4a]/30 bg-[#4c1d1b]/30 px-3 py-1.5"
                          >
                            <span dir="ltr" className="font-mono text-[11px] text-[#fecaca]">
                              @{peer?.username ?? peerUid.slice(0, 8)}
                            </span>
                            {iBlocked ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void removeFriendship(b.pairId).catch((err) =>
                                    setSocialNotice({ kind: 'error', text: formatAuthError(err) }),
                                  )
                                }
                                className="text-[10px] text-[#fcd34d] hover:underline"
                              >
                                إلغاء الحظر
                              </button>
                            ) : (
                              <span className="text-[10px] text-[#fca5a5]">محظور من الطرف الآخر</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}

            {tab === 'security' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-white/12 bg-[#0b1726] p-3">
                  <p className="font-bold text-[#e2ecf7]">اختبار قواعد الحماية الحية (Firestore Rules)</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#a6bdd4]">
                    ينفذ هذا الفحص محاولات كتابة وقراءة محظورة مباشرةً ضد قاعدة البيانات للتأكد من
                    رفضها فعلياً عبر <span dir="ltr" className="font-mono">PERMISSION_DENIED</span>.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="run-security-probe-btn"
                    onClick={() => void handleRunProbe()}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#26a69a] px-3 py-2 text-xs font-bold text-[#082f2c] hover:bg-[#2dd4bf] disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{busy ? 'جاري الفحص…' : 'تشغيل فحص الحماية الآن'}</span>
                  </button>
                </div>

                {probeResults && (
                  <div className="space-y-1.5">
                    {probeResults.map((r) => (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                          r.rejected
                            ? 'border-[#26a69a]/40 bg-[#0d3330] text-[#99f6e4]'
                            : 'border-[#ef5b4a]/40 bg-[#4c1d1b] text-[#fecaca]'
                        }`}
                      >
                        <span>{r.labelAr}</span>
                        <span dir="ltr" className="shrink-0 font-mono text-[10px] font-bold">
                          {r.rejected ? 'DENIED ✓' : 'OPEN ✕'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
