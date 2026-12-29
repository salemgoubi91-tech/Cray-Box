import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Copy,
  Eye,
  Flame,
  Gamepad2,
  Hammer,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  buildGameInviteUrl,
  type FriendActiveSession,
  type GameDetailResponse,
  type GameGenre,
  type GameListing,
  type GameSortMode,
} from '../shared/hubSchemas';
import { useClientStore } from '../client/store';
import { GameThumbArtwork } from './GameThumbArtwork';

interface HubShellProps {
  onPlayGame: (gameId: string, roomId?: string) => Promise<void>;
  onOpenGameDetail: (gameId: string) => Promise<GameDetailResponse | null>;
  onRefreshFeed: (opts?: { sortBy?: GameSortMode; genre?: GameGenre | 'all'; query?: string }) => void;
  onOpenAvatar: () => void;
  onOpenStore: () => void;
  onOpenAccount: () => void;
  onOpenStudio: () => void;
}

const GENRE_FILTERS: Array<{ id: GameGenre | 'all'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'hangout', label: 'تجمع اجتماعي' },
  { id: 'obby', label: 'باركور وأوبي' },
  { id: 'showcase', label: 'استكشاف وعرض' },
  { id: 'arena', label: 'حلبة تفاعلية' },
];

const SORT_OPTIONS: Array<{ id: GameSortMode; label: string; icon: typeof Users }> = [
  { id: 'players', label: 'الأكثر لاعبين', icon: Users },
  { id: 'visits', label: 'الأكثر زيارات', icon: Eye },
  { id: 'trending', label: 'الأبرز الآن', icon: Flame },
];

function CrayBoxHubLogo() {
  return (
    <svg width="34" height="34" viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <path d="M21 3L37 12V30L21 39L5 30V12L21 3Z" fill="#102033" stroke="#F59E0B" strokeWidth="2.5" />
      <path d="M21 3L37 12L21 21L5 12L21 3Z" fill="#F59E0B" />
      <path d="M21 21L37 12V30L21 39V21Z" fill="#2F78D6" />
      <path d="M21 21L5 12V30L21 39V21Z" fill="#DF5A47" />
      <circle cx="21" cy="12" r="3" fill="#FFF4D1" />
    </svg>
  );
}

export function HubShell({
  onPlayGame,
  onOpenGameDetail,
  onRefreshFeed,
  onOpenAvatar,
  onOpenStore,
  onOpenAccount,
  onOpenStudio,
}: HubShellProps) {
  const [sortBy, setSortBy] = useState<GameSortMode>('players');
  const [genre, setGenre] = useState<GameGenre | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<GameDetailResponse | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const hubGames = useClientStore((s) => s.hubGames);
  const hubTotalPlayers = useClientStore((s) => s.hubTotalPlayers);
  const hubFriendsPlaying = useClientStore((s) => s.hubFriendsPlaying);
  const hubLoading = useClientStore((s) => s.hubLoading);
  const hubError = useClientStore((s) => s.hubError);
  const economySpendable = useClientStore((s) => s.economyBalances.spendable);
  const economyCatalog = useClientStore((s) => s.economyCatalog);
  const economyGamePasses = useClientStore((s) => s.economyGamePasses);
  const userProfile = useClientStore((s) => s.userProfile);

  const catalogById = useMemo(() => {
    const map = new Map<string, { nameAr: string; price: number }>();
    for (const a of economyCatalog) {
      map.set(a.assetId, { nameAr: a.nameAr, price: a.price });
    }
    return map;
  }, [economyCatalog]);

  const handleSortChange = (next: GameSortMode) => {
    setSortBy(next);
    onRefreshFeed({ sortBy: next, genre, query });
  };

  const handleGenreChange = (next: GameGenre | 'all') => {
    setGenre(next);
    onRefreshFeed({ sortBy, genre: next, query });
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    onRefreshFeed({ sortBy, genre, query: val });
  };

  const openGamePage = async (game: GameListing) => {
    const detail = await onOpenGameDetail(game.id);
    if (detail) {
      setSelectedDetail(detail);
    } else {
      setSelectedDetail({ game, rooms: [], friendsInGame: [] });
    }
  };

  const triggerPlay = async (gameId: string, roomId?: string) => {
    setLaunchingId(gameId);
    try {
      await onPlayGame(gameId, roomId);
    } finally {
      setLaunchingId(null);
    }
  };

  const copyInviteLink = async (gameId: string, roomId?: string) => {
    const link = buildGameInviteUrl(window.location.origin, gameId, roomId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(roomId ?? gameId);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable in some headless contexts — ignore cleanly
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="hub-shell"
      className="pointer-events-auto fixed inset-0 z-20 flex flex-col overflow-hidden bg-[#0c1a2b] text-[#f4f7fb]"
    >
      {/* Top Navigation Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-[#0f2238] px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="flex items-center gap-2.5">
          <CrayBoxHubLogo />
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold leading-none tracking-tight sm:text-xl">
              Cray Box
            </h1>
            <p className="mt-0.5 hidden text-[11px] text-[#9cb2c9] sm:block">
              مركز الألعاب والعوالم التفاعلية
            </p>
          </div>
        </div>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="hub-nav-studio"
            onClick={onOpenStudio}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#34d399]/35 bg-[#0e2e2a] px-2.5 text-xs font-semibold text-[#6ee7b7] transition-colors hover:bg-[#134039]"
          >
            <Hammer className="h-4 w-4" />
            <span className="hidden sm:inline">الاستوديو</span>
          </button>

          <button
            type="button"
            data-testid="hub-nav-store"
            onClick={onOpenStore}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#152c46] px-2.5 text-xs font-semibold text-[#f4f7fb] transition-colors hover:bg-[#1d3959]"
          >
            <ShoppingBag className="h-4 w-4 text-[#fcd34d]" />
            <span className="hidden sm:inline">المتجر</span>
            <span
              dir="ltr"
              className="hidden items-center gap-1 font-mono text-[11px] text-[#fcd34d] md:inline-flex"
            >
              <span>{economySpendable}</span>
              <span>CB</span>
            </span>
          </button>

          <button
            type="button"
            data-testid="hub-nav-avatar"
            onClick={onOpenAvatar}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#152c46] px-2.5 text-xs font-semibold text-[#f4f7fb] transition-colors hover:bg-[#1d3959]"
          >
            <UserCog className="h-4 w-4 text-[#93c5fd]" />
            <span className="hidden sm:inline">الأفاتار</span>
          </button>

          <button
            type="button"
            data-testid="hub-nav-account"
            onClick={onOpenAccount}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#152c46] px-2.5 text-xs font-semibold text-[#f4f7fb] transition-colors hover:bg-[#1d3959]"
          >
            <Users className="h-4 w-4 text-[#5eead4]" />
            <span className="hidden sm:inline">
              {userProfile ? `@${userProfile.username}` : 'الحساب والأصدقاء'}
            </span>
          </button>
        </nav>
      </header>

      {/* Main Scrollable Hub Content */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          {/* Compact Discovery Hero Banner */}
          <section className="flex flex-col justify-between gap-4 rounded-2xl border border-white/12 bg-[#132942] p-4 sm:flex-row sm:items-center sm:p-6">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#fcd34d]">
                <Gamepad2 className="h-4 w-4" />
                <span>المرحلة 6 · مركز الاكتشاف</span>
              </div>
              <h2 className="mt-1.5 font-display text-xl font-bold leading-snug sm:text-2xl">
                اختر عالمك وانطلق مع أصدقائك بنقرة واحدة
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b9cde2] sm:text-sm">
                كل لعبة هنا تعمل على نفس المحرك ثلاثي الأبعاد المعتمد على البيانات، مع أفاتارك ومقتنياتك وحالة أصدقائك في الوقت الفعلي.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="rounded-xl border border-white/10 bg-[#0d1f33] px-3.5 py-2.5 text-center">
                <div className="text-[10px] text-[#9cb2c9]">لاعبون الآن</div>
                <div
                  data-testid="hub-total-players"
                  className="mt-0.5 font-mono text-lg font-bold text-[#5eead4]"
                >
                  {hubTotalPlayers}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0d1f33] px-3.5 py-2.5 text-center">
                <div className="text-[10px] text-[#9cb2c9]">الألعاب المتاحة</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#fcd34d]">
                  {hubGames.length}
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                data-testid="hub-quick-play-btn"
                onClick={() => void triggerPlay('sunlit-courtyard')}
                className="flex h-12 items-center gap-2 rounded-xl bg-[#f59e0b] px-5 text-sm font-bold text-[#102033] shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>العب الآن</span>
              </button>
            </div>
          </section>

          {/* Friends Currently Playing Strip */}
          {hubFriendsPlaying.length > 0 && (
            <section
              data-testid="hub-friends-strip"
              className="rounded-xl border border-[#26a69a]/35 bg-[#102b32] p-3"
            >
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#99f6e4]">
                <Users className="h-4 w-4" />
                <span>أصدقاء يلعبون الآن ({hubFriendsPlaying.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {hubFriendsPlaying.map((f: FriendActiveSession) => (
                  <div
                    key={f.uid}
                    className="flex items-center gap-2.5 rounded-lg border border-white/12 bg-[#0f1f33] px-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-bold">{f.displayName}</div>
                      <div className="text-[10px] text-[#9cb2c9]">في «{f.gameTitleAr}»</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void triggerPlay(f.gameId, f.roomId)}
                      className="rounded-lg bg-[#26a69a] px-2.5 py-1 text-[10px] font-bold text-[#082f2c] hover:bg-[#2dd4bf]"
                    >
                      انضم الآن
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Controls: Search, Genre Filters & Sort */}
          <section className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#102033] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9cb2c9]" />
                <input
                  type="search"
                  data-testid="hub-search-input"
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="ابحث عن لعبة أو مبدع…"
                  className="h-9 w-full rounded-lg border border-white/15 bg-[#0b1829] pr-9 pl-3 text-xs text-white placeholder:text-[#7f96af] focus:border-[#f59e0b] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {GENRE_FILTERS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={`hub-genre-${g.id}`}
                    onClick={() => handleGenreChange(g.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      genre === g.id
                        ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                        : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {SORT_OPTIONS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`hub-sort-${id}`}
                  onClick={() => handleSortChange(id)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    sortBy === id
                      ? 'border-[#5eead4] bg-[#113532] text-[#99f6e4]'
                      : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
              <button
                type="button"
                aria-label="تحديث القائمة"
                onClick={() => onRefreshFeed({ sortBy, genre, query })}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${hubLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </section>

          {hubError && (
            <div className="rounded-xl border border-[#ef5b4a]/40 bg-[#4b1d1b] px-4 py-3 text-xs text-[#fecaca]">
              {hubError}
            </div>
          )}

          {/* Discovery Grid */}
          <section
            data-testid="hub-games-grid"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {hubGames.map((game) => (
              <article
                key={game.id}
                data-testid={`game-card-${game.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#11243a] shadow-lg transition-colors hover:border-[#f59e0b]/60"
              >
                <button
                  type="button"
                  onClick={() => void openGamePage(game)}
                  className="relative aspect-[16/9] w-full overflow-hidden text-right"
                >
                  <GameThumbArtwork theme={game.thumbnailTheme} />
                  <span
                    className="absolute right-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-bold text-[#102033]"
                    style={{ backgroundColor: game.accentHex }}
                  >
                    {game.genreLabelAr}
                  </span>
                </button>

                <div className="flex flex-1 flex-col p-3.5">
                  <button
                    type="button"
                    onClick={() => void openGamePage(game)}
                    className="text-right"
                  >
                    <h3 className="text-sm font-bold leading-snug text-white group-hover:text-[#fcd34d]">
                      {game.titleAr}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9cb2c9]">{game.creatorName}</p>
                  </button>

                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#cbd5e1]">
                    {game.descriptionAr}
                  </p>

                  <div className="mt-auto pt-3">
                    <div className="mb-2.5 flex items-center justify-between text-[11px] text-[#a6bdd4]">
                      <span className="flex items-center gap-1 font-mono">
                        <Users className="h-3.5 w-3.5 text-[#5eead4]" />
                        {game.activePlayers} نشط
                      </span>
                      <span className="flex items-center gap-1 font-mono">
                        <Eye className="h-3.5 w-3.5 text-[#fcd34d]" />
                        {game.visitCount.toLocaleString('en-US')} زيارة
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`game-play-${game.id}`}
                        disabled={launchingId === game.id}
                        onClick={() => void triggerPlay(game.id)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#f59e0b] px-3 py-2 text-xs font-bold text-[#102033] transition-colors hover:bg-[#fbbf24] disabled:opacity-60"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>{launchingId === game.id ? 'جاري التحميل…' : 'العب'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`game-detail-${game.id}`}
                        onClick={() => void openGamePage(game)}
                        className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-[#e2ecf7] hover:bg-white/10"
                      >
                        التفاصيل
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>

          {hubGames.length === 0 && !hubLoading && (
            <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-[#9cb2c9]">
              لا توجد ألعاب مطابقة للبحث الحالي. جرّب مسح الفلتر أو البحث بكلمة أخرى.
            </div>
          )}

          {/* Bottom compact balance reminder */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-[#8fa7c2]">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#5eead4]" />
              <span>محرك موحّد: كل لعبة تُحمّل من ملف Scene DataModel الخاص بها</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Coins className="h-3.5 w-3.5 text-[#fcd34d]" />
              <span>رصيدك الافتراضي:</span>
              <span
                dir="ltr"
                className="inline-flex items-center gap-1 font-mono font-bold text-[#fcd34d]"
              >
                <span>{economySpendable}</span>
                <span>CB</span>
              </span>
            </span>
          </footer>
        </div>
      </div>

      {/* Dedicated Game Page Modal */}
      {selectedDetail && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="game-detail-modal"
          aria-label={`صفحة لعبة ${selectedDetail.game.titleAr}`}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#060f1a]/80 p-3 sm:p-6"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f1f33] shadow-2xl">
            <div className="relative h-44 w-full shrink-0 overflow-hidden sm:h-52">
              <GameThumbArtwork theme={selectedDetail.game.thumbnailTheme} />
              <button
                type="button"
                aria-label="إغلاق صفحة اللعبة"
                onClick={() => setSelectedDetail(null)}
                className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0f1f33]/90 text-white hover:bg-[#1a314c]"
              >
                <X className="h-4 w-4" />
              </button>
              <span
                className="absolute right-3 top-3 rounded-md px-2.5 py-1 text-[11px] font-bold text-[#102033]"
                style={{ backgroundColor: selectedDetail.game.accentHex }}
              >
                {selectedDetail.game.genreLabelAr}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                    {selectedDetail.game.titleAr}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9cb2c9]">
                    بواسطة {selectedDetail.game.creatorName} · الإصدار{' '}
                    <span dir="ltr" className="font-mono">
                      v{selectedDetail.game.version}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyInviteLink(selectedDetail.game.id)}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-[#e2ecf7] hover:bg-white/10"
                  >
                    {copiedId === selectedDetail.game.id ? (
                      <>
                        <Check className="h-4 w-4 text-[#6ee7b7]" />
                        <span>نُسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>دعوة</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="detail-play-btn"
                    disabled={launchingId === selectedDetail.game.id}
                    onClick={() => {
                      const gid = selectedDetail.game.id;
                      setSelectedDetail(null);
                      void triggerPlay(gid);
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl bg-[#f59e0b] px-5 text-sm font-bold text-[#102033] hover:bg-[#fbbf24]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>العب الآن</span>
                  </button>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#cbd5e1] sm:text-sm">
                {selectedDetail.game.descriptionAr}
              </p>

              {/* Stats row */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#142740] p-2.5">
                  <div className="text-[10px] text-[#9cb2c9]">لاعبون الآن</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#5eead4]">
                    {selectedDetail.game.activePlayers}
                  </div>
                </div>
                <div className="rounded-xl bg-[#142740] p-2.5">
                  <div className="text-[10px] text-[#9cb2c9]">إجمالي الزيارات</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#fcd34d]">
                    {selectedDetail.game.visitCount.toLocaleString('en-US')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#142740] p-2.5">
                  <div className="text-[10px] text-[#9cb2c9]">سعة الغرفة</div>
                  <div className="mt-0.5 font-mono text-sm font-bold">
                    {selectedDetail.game.maxPlayers}
                  </div>
                </div>
              </div>

              {/* Friends in this game */}
              {selectedDetail.friendsInGame.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#26a69a]/35 bg-[#102b32] p-3">
                  <h3 className="text-xs font-bold text-[#99f6e4]">الأصدقاء داخل هذه اللعبة</h3>
                  <div className="mt-2 flex flex-col gap-2">
                    {selectedDetail.friendsInGame.map((f) => (
                      <div
                        key={f.uid}
                        className="flex items-center justify-between rounded-lg bg-[#0f1f33] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold">{f.displayName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetail(null);
                            void triggerPlay(f.gameId, f.roomId);
                          }}
                          className="rounded-lg bg-[#26a69a] px-3 py-1 text-[11px] font-bold text-[#082f2c]"
                        >
                          انضم إلى غرفته
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Rooms */}
              <div className="mt-4 rounded-xl border border-white/10 bg-[#142740] p-3">
                <h3 className="text-xs font-bold text-[#f4f7fb]">الغرف النشطة الآن</h3>
                {selectedDetail.rooms.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-[#9cb2c9]">
                    لا توجد غرف مفتوحة حالياً — اضغط «العب الآن» لإنشاء غرفة تلقائياً.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-col gap-2">
                    {selectedDetail.rooms.map((r) => (
                      <div
                        key={r.roomId}
                        className="flex items-center justify-between rounded-lg bg-[#0f1f33] px-3 py-2 text-xs"
                      >
                        <div>
                          <span dir="ltr" className="font-mono font-bold text-[#e2ecf7]">
                            {r.roomId}
                          </span>
                          <span className="mr-2 text-[11px] text-[#9cb2c9]">
                            {r.playerCount}/{r.capacity} لاعب
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetail(null);
                            void triggerPlay(selectedDetail.game.id, r.roomId);
                          }}
                          className="rounded-lg bg-[#f59e0b] px-3 py-1 text-[11px] font-bold text-[#102033]"
                        >
                          دخول
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Game Passes */}
              {selectedDetail.game.gamePassIds.length > 0 && (
                <div className="mt-4 rounded-xl border border-white/10 bg-[#142740] p-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold">
                      <Award className="h-4 w-4 text-[#6ee7b7]" />
                      <span>تصاريح اللعب المرتبطة</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDetail(null);
                        onOpenStore();
                      }}
                      className="text-[11px] font-semibold text-[#fcd34d] hover:underline"
                    >
                      عرض في المتجر
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedDetail.game.gamePassIds.map((pid) => {
                      const info = catalogById.get(pid);
                      const owned = economyGamePasses.includes(pid);
                      return (
                        <div
                          key={pid}
                          className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0f1f33] px-3 py-1.5 text-xs"
                        >
                          <span>{info?.nameAr ?? pid}</span>
                          {owned ? (
                            <span className="rounded bg-[#113532] px-1.5 py-0.5 text-[10px] font-bold text-[#6ee7b7]">
                              مملوك
                            </span>
                          ) : info ? (
                            <span
                              dir="ltr"
                              className="inline-flex items-center gap-1 font-mono text-[10px] text-[#fcd34d]"
                            >
                              <span>{info.price}</span>
                              <span>CB</span>
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
