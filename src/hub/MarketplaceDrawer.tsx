import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Package,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  calculateRevenueSplit,
  ECONOMY_CURRENCY,
  type CatalogAsset,
  type LedgerTx,
} from '../shared/economySchemas';
import { useClientStore } from '../client/store';
import { AssetPreview3D } from './AssetPreview3D';

type StoreTab = 'catalog' | 'inventory' | 'creator' | 'ledger';
type CategoryFilter = 'all' | 'limited' | 'accessories' | 'clothing' | 'passes';

interface MarketplaceDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshEconomy: () => void;
  onBuyAsset: (assetId: string, saleKind: 'direct' | 'in_game') => Promise<void>;
  onBuyResale: (inventoryId: string) => Promise<void>;
  onListResale: (inventoryId: string, price: number) => Promise<void>;
  onEquipAsset: (asset: CatalogAsset) => Promise<void>;
  onCheckPass: (passId: string) => Promise<boolean>;
  onSelectCreator: (creatorId: string) => Promise<void>;
  onRunEscrowRelease: (simulateDaysAhead: number) => Promise<void>;
}

const CREATOR_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'creator_nadia', label: 'نادية · استوديو الأفق' },
  { id: 'creator_omar', label: 'عمر · ورشة البكسل' },
  { id: 'owner_courtyard', label: 'مالك الساحة المشمسة' },
  { id: 'creator_cray', label: 'فريق Cray Box' },
];

const KIND_LABELS_AR: Record<LedgerTx['kind'], string> = {
  starter_grant: 'منحة بداية',
  primary_purchase: 'شراء من المتجر',
  limited_resale: 'إعادة بيع محدودة',
  escrow_release: 'تحرير ضمان 30 يوم',
};

const BUCKET_LABELS_AR: Record<string, string> = {
  spendable: 'قابل للإنفاق',
  escrow_pending: 'ضمان معلق',
  earned: 'أرباح محررة',
  platform_fee: 'رسوم المنصة',
  system_issuance: 'إصدار النظام',
};

function matchesCategory(asset: CatalogAsset, filter: CategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'limited') return asset.isLimited;
  if (filter === 'passes') return asset.type === 'game_pass' || asset.type === 'dev_product';
  if (filter === 'clothing') {
    return asset.type === 'shirt' || asset.type === 'pants' || asset.type === 't_shirt';
  }
  return (
    asset.type === 'hat' ||
    asset.type === 'hair' ||
    asset.type === 'back_accessory' ||
    asset.type === 'waist_accessory' ||
    asset.type === 'grip_accessory'
  );
}

export function MarketplaceDrawer({
  isOpen,
  onClose,
  onRefreshEconomy,
  onBuyAsset,
  onBuyResale,
  onListResale,
  onEquipAsset,
  onCheckPass,
  onSelectCreator,
  onRunEscrowRelease,
}: MarketplaceDrawerProps) {
  const [tab, setTab] = useState<StoreTab>('catalog');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [saleKind, setSaleKind] = useState<'direct' | 'in_game'>('direct');
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState<string>('creator_nadia');
  const [calcPrice, setCalcPrice] = useState<number>(550);
  const [resaleDrafts, setResaleDrafts] = useState<Record<string, string>>({});
  const [passCheckResults, setPassCheckResults] = useState<Record<string, boolean | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const economyBalances = useClientStore((s) => s.economyBalances);
  const economyCatalog = useClientStore((s) => s.economyCatalog);
  const economyResaleListings = useClientStore((s) => s.economyResaleListings);
  const economyOwnedAssetIds = useClientStore((s) => s.economyOwnedAssetIds);
  const economyInventory = useClientStore((s) => s.economyInventory);
  const economyGamePasses = useClientStore((s) => s.economyGamePasses);
  const economyLedgerTxs = useClientStore((s) => s.economyLedgerTxs);
  const economyGlobalZeroSum = useClientStore((s) => s.economyGlobalZeroSum);
  const economyCreatorSummary = useClientStore((s) => s.economyCreatorSummary);
  const economyNotice = useClientStore((s) => s.economyNotice);
  const economyUid = useClientStore((s) => s.economyUid);
  const avatar = useClientStore((s) => s.avatar);

  const assetById = useMemo(() => {
    const map = new Map<string, CatalogAsset>();
    for (const a of economyCatalog) map.set(a.assetId, a);
    return map;
  }, [economyCatalog]);

  const filteredAssets = useMemo(() => {
    return economyCatalog.filter((a) => !a.isDefaultOwned && matchesCategory(a, filter));
  }, [economyCatalog, filter]);

  const previewAsset = useMemo(() => {
    if (previewAssetId && assetById.has(previewAssetId)) {
      return assetById.get(previewAssetId) ?? null;
    }
    return filteredAssets[0] ?? economyCatalog[0] ?? null;
  }, [previewAssetId, assetById, filteredAssets, economyCatalog]);

  const previewSplit = useMemo(() => {
    return calculateRevenueSplit({
      saleKind,
      price: calcPrice,
      hasGameOwner: saleKind === 'in_game',
    });
  }, [saleKind, calcPrice]);

  if (!isOpen) return null;

  const isEquipped = (asset: CatalogAsset): boolean => {
    if (!asset.equipSlot || !asset.presetId) return false;
    if (asset.equipSlot === 'shirt') return avatar.shirtId === asset.presetId;
    if (asset.equipSlot === 'pants') return avatar.pantsId === asset.presetId;
    if (asset.equipSlot === 'tshirt') return avatar.tshirtId === asset.presetId;
    return avatar.accessories[asset.equipSlot] === asset.presetId;
  };

  const runBusy = async (key: string, fn: () => Promise<void>): Promise<void> => {
    setBusyId(key);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <aside
      dir="rtl"
      data-testid="marketplace-drawer"
      aria-label="المتجر والاقتصاد"
      className="pointer-events-auto fixed bottom-0 right-0 z-30 flex max-h-[72vh] w-full flex-col border-t border-white/15 bg-[#0f1f33] text-[#f4f7fb] shadow-2xl sm:top-0 sm:max-h-screen sm:w-[390px] sm:border-l sm:border-t-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-[#f59e0b]" />
          <div>
            <h2 className="text-sm font-bold leading-none">المتجر والاقتصاد</h2>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#a6bdd4]">
              <Coins className="h-3.5 w-3.5 text-[#fcd34d]" />
              <span data-testid="wallet-balance" className="font-mono font-bold text-[#fcd34d]">
                {economyBalances.spendable}
              </span>
              <span>{ECONOMY_CURRENCY} افتراضية</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="تحديث بيانات المتجر"
            onClick={onRefreshEconomy}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="إغلاق المتجر"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-white/12 bg-[#0b1829] text-[11px] font-semibold">
        {(
          [
            { id: 'catalog', label: 'المتجر', icon: ShoppingBag },
            { id: 'inventory', label: 'حقيبتي', icon: Package },
            { id: 'creator', label: 'الأرباح', icon: TrendingUp },
            { id: 'ledger', label: 'السجل', icon: ScrollText },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`store-tab-${id}`}
            onClick={() => {
              setTab(id);
              if (id === 'creator') {
                void onSelectCreator(selectedCreatorId);
              }
            }}
            className={`flex items-center justify-center gap-1 border-b-2 px-1 py-2.5 transition-colors ${
              tab === id
                ? 'border-[#f59e0b] bg-[#142740] text-[#fcd34d]'
                : 'border-transparent text-[#9cb2c9] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Notice Banner */}
      {economyNotice && (
        <div
          data-testid="economy-notice"
          className={`mx-3 mt-2 rounded-lg border px-3 py-2 text-xs ${
            economyNotice.kind === 'error'
              ? 'border-[#ef5b4a]/40 bg-[#4b1d1b] text-[#fecaca]'
              : 'border-[#26a69a]/40 bg-[#113532] text-[#99f6e4]'
          }`}
        >
          {economyNotice.text}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'catalog' && (
          <div className="flex flex-col gap-3">
            {/* Live 3D Preview Box */}
            {previewAsset && (
              <div className="rounded-xl border border-white/12 bg-[#142740] p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-xs font-bold">{previewAsset.nameAr}</h3>
                      {previewAsset.isLimited && (
                        <span className="rounded bg-[#f59e0b]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#fcd34d]">
                          محدود
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-[#9cb2c9]">
                      {previewAsset.creatorName}
                    </p>
                  </div>
                  <div dir="ltr" className="font-mono text-xs font-bold text-[#fcd34d]">
                    {previewAsset.price} CB
                  </div>
                </div>
                <AssetPreview3D asset={previewAsset} />
                <p className="mt-2 text-[11px] leading-relaxed text-[#cbd5e1]">
                  {previewAsset.descriptionAr}
                </p>
                {previewAsset.isForSale && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSaleKind(saleKind === 'direct' ? 'in_game' : 'direct')
                      }
                      className="rounded-lg border border-white/12 bg-white/5 px-2 py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:bg-white/10"
                    >
                      {saleKind === 'direct'
                        ? 'شراء مباشر (30%→70%)'
                        : 'داخل اللعبة (30/40/30)'}
                    </button>
                    {economyOwnedAssetIds.includes(previewAsset.assetId) &&
                    previewAsset.equipSlot ? (
                      <button
                        type="button"
                        data-testid="preview-equip-btn"
                        disabled={busyId === `equip:${previewAsset.assetId}`}
                        onClick={() =>
                          void runBusy(`equip:${previewAsset.assetId}`, () =>
                            onEquipAsset(previewAsset),
                          )
                        }
                        className="rounded-lg bg-[#26a69a] px-3 py-1.5 text-xs font-bold text-[#082f2c] hover:bg-[#2dd4bf]"
                      >
                        {isEquipped(previewAsset) ? 'مُرتدى الآن' : 'ارتداء'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="preview-buy-btn"
                        disabled={
                          busyId === `buy:${previewAsset.assetId}` ||
                          (previewAsset.isLimited && (previewAsset.remainingSupply ?? 0) <= 0) ||
                          economyOwnedAssetIds.includes(previewAsset.assetId)
                        }
                        onClick={() =>
                          void runBusy(`buy:${previewAsset.assetId}`, () =>
                            onBuyAsset(previewAsset.assetId, saleKind),
                          )
                        }
                        className="rounded-lg bg-[#f59e0b] px-3 py-1.5 text-xs font-bold text-[#102033] hover:bg-[#fbbf24] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {economyOwnedAssetIds.includes(previewAsset.assetId)
                          ? 'مملوك'
                          : previewAsset.isLimited && (previewAsset.remainingSupply ?? 0) <= 0
                            ? 'نفدت الكمية'
                            : `شراء (${previewAsset.price} CB)`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Category filter */}
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'limited', label: 'محدود' },
                  { id: 'accessories', label: 'إكسسوارات' },
                  { id: 'clothing', label: 'ملابس' },
                  { id: 'passes', label: 'تصاريح' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFilter(c.id)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    filter === c.id
                      ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                      : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Catalog Items */}
            <div className="flex flex-col gap-2">
              {filteredAssets.map((asset) => {
                const owned = economyOwnedAssetIds.includes(asset.assetId);
                const equipped = isEquipped(asset);
                const soldOut = asset.isLimited && (asset.remainingSupply ?? 0) <= 0;
                return (
                  <div
                    key={asset.assetId}
                    data-testid={`catalog-item-${asset.assetId}`}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      previewAsset?.assetId === asset.assetId
                        ? 'border-[#f59e0b]/70 bg-[#17304d]'
                        : 'border-white/10 bg-[#13253b] hover:bg-[#172d47]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: asset.accentHex }}
                          />
                          <h4 className="truncate text-xs font-bold">{asset.nameAr}</h4>
                          {asset.isLimited && (
                            <span className="rounded bg-[#f59e0b]/20 px-1 text-[9px] font-bold text-[#fcd34d]">
                              {asset.remainingSupply}/{asset.totalSupply}
                            </span>
                          )}
                          {asset.type === 'game_pass' && (
                            <span className="rounded bg-[#10b981]/20 px-1 text-[9px] font-bold text-[#6ee7b7]">
                              تصريح
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] text-[#9cb2c9]">{asset.creatorName}</p>
                      </div>
                      <span dir="ltr" className="shrink-0 font-mono text-xs font-bold text-[#fcd34d]">
                        {asset.price} CB
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-testid={`preview-btn-${asset.assetId}`}
                        onClick={() => setPreviewAssetId(asset.assetId)}
                        className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-[#e2ecf7] hover:bg-white/10"
                      >
                        معاينة 3D
                      </button>
                      {owned && asset.equipSlot ? (
                        <button
                          type="button"
                          data-testid={`equip-btn-${asset.assetId}`}
                          disabled={busyId === `equip:${asset.assetId}`}
                          onClick={() =>
                            void runBusy(`equip:${asset.assetId}`, () => onEquipAsset(asset))
                          }
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                            equipped
                              ? 'border border-[#5eead4]/50 bg-[#113532] text-[#99f6e4]'
                              : 'bg-[#26a69a] text-[#082f2c] hover:bg-[#2dd4bf]'
                          }`}
                        >
                          {equipped ? 'مُرتدى' : 'ارتداء'}
                        </button>
                      ) : owned ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-[#6ee7b7]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          مملوك
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`buy-btn-${asset.assetId}`}
                          disabled={soldOut || busyId === `buy:${asset.assetId}`}
                          onClick={() =>
                            void runBusy(`buy:${asset.assetId}`, () =>
                              onBuyAsset(asset.assetId, saleKind),
                            )
                          }
                          className="rounded-lg bg-[#f59e0b] px-2.5 py-1 text-[10px] font-bold text-[#102033] hover:bg-[#fbbf24] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {soldOut ? 'نفدت' : 'شراء'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Secondary Limited Resale Listings */}
            {economyResaleListings.length > 0 && (
              <div className="mt-2 rounded-xl border border-[#f59e0b]/25 bg-[#1a293a] p-2.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#fcd34d]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>سوق إعادة البيع (محدودة)</span>
                </div>
                <div className="flex flex-col gap-2">
                  {economyResaleListings.map((listing) => {
                    const meta = assetById.get(listing.assetId);
                    const isMine = listing.ownerId === economyUid;
                    return (
                      <div
                        key={listing.inventoryId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0f1f33] p-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-bold">
                            {meta?.nameAr ?? listing.assetId}{' '}
                            <span className="font-mono text-[#fcd34d]">
                              #{listing.serialNumber}
                            </span>
                          </div>
                          <div className="truncate text-[10px] text-[#9cb2c9]">
                            البائع: {listing.ownerName} · تقسيم 50/10/10/30
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isMine || busyId === `resale:${listing.inventoryId}`}
                          onClick={() =>
                            void runBusy(`resale:${listing.inventoryId}`, () =>
                              onBuyResale(listing.inventoryId),
                            )
                          }
                          className="shrink-0 rounded-lg bg-[#f59e0b] px-2.5 py-1 text-[10px] font-bold text-[#102033] hover:bg-[#fbbf24] disabled:opacity-50"
                        >
                          {isMine ? 'نسختك' : `${listing.forSalePrice} CB`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'inventory' && (
          <div className="flex flex-col gap-3">
            {/* Game Pass Verification */}
            <div className="rounded-xl border border-white/12 bg-[#142740] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                <Award className="h-4 w-4 text-[#6ee7b7]" />
                <span>فحص تصاريح اللعب (Game Passes)</span>
              </div>
              <div className="flex flex-col gap-2">
                {economyCatalog
                  .filter((a) => a.type === 'game_pass')
                  .map((pass) => {
                    const localHas = economyGamePasses.includes(pass.assetId);
                    const verified = passCheckResults[pass.assetId];
                    return (
                      <div
                        key={pass.assetId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0f1f33] p-2"
                      >
                        <div>
                          <div className="text-xs font-bold">{pass.nameAr}</div>
                          <div className="text-[10px] text-[#9cb2c9]">
                            {verified === true
                              ? 'مؤكد من الخادم: مملوك'
                              : verified === false
                                ? 'مؤكد من الخادم: غير مملوك'
                                : localHas
                                  ? 'مملوك في الحساب'
                                  : 'لم يُشترَ بعد'}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`check-pass-${pass.assetId}`}
                          onClick={async () => {
                            const ok = await onCheckPass(pass.assetId);
                            setPassCheckResults((prev) => ({ ...prev, [pass.assetId]: ok }));
                          }}
                          className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-[#e2ecf7] hover:bg-white/10"
                        >
                          فحص الخادم
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Owned Items */}
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-bold text-[#cbd5e1]">
                المقتنيات المشتراة ({economyInventory.length})
              </h3>
              {economyInventory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-[#9cb2c9]">
                  لم تشترِ عناصر بعد. تصفح المتجر وجرب المعاينة ثلاثية الأبعاد.
                </div>
              ) : (
                economyInventory.map((inv) => {
                  const meta = assetById.get(inv.assetId);
                  if (!meta) return null;
                  const equipped = isEquipped(meta);
                  return (
                    <div
                      key={inv.inventoryId}
                      className="rounded-xl border border-white/10 bg-[#13253b] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold">
                            {meta.nameAr}
                            {inv.serialNumber !== null && (
                              <span className="mr-1.5 font-mono text-[10px] text-[#fcd34d]">
                                #{inv.serialNumber}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#9cb2c9]">
                            سعر الشراء: {inv.acquiredPrice} CB
                          </div>
                        </div>
                        {meta.equipSlot && (
                          <button
                            type="button"
                            onClick={() => void onEquipAsset(meta)}
                            className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                              equipped
                                ? 'border border-[#5eead4]/50 bg-[#113532] text-[#99f6e4]'
                                : 'bg-[#26a69a] text-[#082f2c]'
                            }`}
                          >
                            {equipped ? 'مُرتدى' : 'ارتداء'}
                          </button>
                        )}
                      </div>
                      {meta.isLimited && (
                        <div className="mt-2 flex items-center gap-1.5 border-t border-white/10 pt-2">
                          <Tag className="h-3.5 w-3.5 text-[#fcd34d]" />
                          <input
                            type="number"
                            min={10}
                            max={500000}
                            placeholder={inv.forSalePrice ? String(inv.forSalePrice) : 'سعر البيع'}
                            value={resaleDrafts[inv.inventoryId] ?? ''}
                            onChange={(e) =>
                              setResaleDrafts((prev) => ({
                                ...prev,
                                [inv.inventoryId]: e.target.value,
                              }))
                            }
                            className="w-24 rounded-lg border border-white/15 bg-[#0b1829] px-2 py-1 text-[11px] font-mono text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = Number(resaleDrafts[inv.inventoryId] || meta.price);
                              if (Number.isFinite(parsed) && parsed >= 10) {
                                void onListResale(inv.inventoryId, Math.floor(parsed));
                              }
                            }}
                            className="rounded-lg bg-[#f59e0b] px-2.5 py-1 text-[10px] font-bold text-[#102033]"
                          >
                            {inv.forSalePrice ? 'تحديث السعر' : 'عرض لإعادة البيع'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'creator' && (
          <div className="flex flex-col gap-3">
            {/* Creator selector */}
            <div className="rounded-xl border border-white/12 bg-[#142740] p-3">
              <label className="mb-1.5 block text-[11px] font-semibold text-[#cbd5e1]">
                عرض لوحة أرباح المبدع
              </label>
              <select
                value={selectedCreatorId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedCreatorId(id);
                  void onSelectCreator(id);
                }}
                className="w-full rounded-lg border border-white/15 bg-[#0b1829] px-2.5 py-2 text-xs text-white"
              >
                {CREATOR_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              {economyCreatorSummary && (
                <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-lg bg-[#0f1f33] p-2">
                    <div className="text-[10px] text-[#9cb2c9]">ضمان معلق (30 يوماً)</div>
                    <div
                      dir="ltr"
                      data-testid="creator-escrow-pending"
                      className="mt-0.5 font-mono text-sm font-bold text-[#fcd34d]"
                    >
                      {economyCreatorSummary.escrowPending} CB
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0f1f33] p-2">
                    <div className="text-[10px] text-[#9cb2c9]">أرباح محررة</div>
                    <div
                      dir="ltr"
                      data-testid="creator-earned"
                      className="mt-0.5 font-mono text-sm font-bold text-[#6ee7b7]"
                    >
                      {economyCreatorSummary.earned} CB
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0f1f33] p-2">
                    <div className="text-[10px] text-[#9cb2c9]">إجمالي المبيعات</div>
                    <div dir="ltr" className="mt-0.5 font-mono text-sm font-bold">
                      {economyCreatorSummary.grossSales} CB
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0f1f33] p-2">
                    <div className="text-[10px] text-[#9cb2c9]">رسوم المنصة</div>
                    <div dir="ltr" className="mt-0.5 font-mono text-sm font-bold text-[#93c5fd]">
                      {economyCreatorSummary.platformFees} CB
                    </div>
                  </div>
                </div>
              )}

              {/* Escrow release job trigger */}
              <div className="mt-3 flex flex-col gap-1.5">
                <button
                  type="button"
                  data-testid="escrow-release-30d-btn"
                  onClick={() => void onRunEscrowRelease(30)}
                  className="w-full rounded-lg bg-[#26a69a] px-3 py-2 text-xs font-bold text-[#082f2c] hover:bg-[#2dd4bf]"
                >
                  تحرير الضمان (محاكاة مرور 30 يوماً)
                </button>
                <p className="text-[10px] text-[#9cb2c9]">
                  المهمة متكررة الأمان (Idempotent): تشغيلها مرتين لا يكرر أي تحويل.
                </p>
              </div>
            </div>

            {/* Proposed progressive formula calculator */}
            <div className="rounded-xl border border-[#f59e0b]/25 bg-[#142740] p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#fcd34d]">حاسبة تقسيم العوائد</h3>
                <span className="text-[10px] text-[#9cb2c9]">صيغة مقترحة بانتظار الاعتماد</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSaleKind('direct')}
                  className={`flex-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                    saleKind === 'direct'
                      ? 'bg-[#f59e0b] text-[#102033]'
                      : 'bg-white/5 text-[#cbd5e1]'
                  }`}
                >
                  مباشر (30%→70%)
                </button>
                <button
                  type="button"
                  onClick={() => setSaleKind('in_game')}
                  className={`flex-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                    saleKind === 'in_game'
                      ? 'bg-[#f59e0b] text-[#102033]'
                      : 'bg-white/5 text-[#cbd5e1]'
                  }`}
                >
                  داخل اللعبة (30/40/30)
                </button>
              </div>
              <div className="mt-2">
                <div className="flex justify-between text-[10px] text-[#cbd5e1]">
                  <span>السعر: {calcPrice} CB</span>
                  <span>حصة المبدع: {previewSplit.creatorPct}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={1200}
                  step={10}
                  value={calcPrice}
                  onChange={(e) => setCalcPrice(Number(e.target.value))}
                  className="mt-1 w-full accent-[#f59e0b]"
                />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[10px]">
                <div className="rounded bg-[#0f1f33] p-1.5">
                  <div className="text-[#9cb2c9]">المبدع</div>
                  <div className="font-mono font-bold text-[#6ee7b7]">{previewSplit.creator}</div>
                </div>
                <div className="rounded bg-[#0f1f33] p-1.5">
                  <div className="text-[#9cb2c9]">اللعبة</div>
                  <div className="font-mono font-bold text-[#fcd34d]">{previewSplit.gameOwner}</div>
                </div>
                <div className="rounded bg-[#0f1f33] p-1.5">
                  <div className="text-[#9cb2c9]">المنصة</div>
                  <div className="font-mono font-bold text-[#93c5fd]">{previewSplit.platform}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'ledger' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between rounded-xl border border-white/12 bg-[#142740] px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <ShieldCheck
                  className={`h-4 w-4 ${
                    economyGlobalZeroSum.ok ? 'text-[#6ee7b7]' : 'text-[#ef5b4a]'
                  }`}
                />
                <span>توازن السجل الصفري</span>
              </div>
              <span
                dir="ltr"
                data-testid="ledger-zero-sum"
                className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${
                  economyGlobalZeroSum.ok
                    ? 'bg-[#113532] text-[#6ee7b7]'
                    : 'bg-[#4b1d1b] text-[#fecaca]'
                }`}
              >
                Σ = {economyGlobalZeroSum.sum}
              </span>
            </div>

            {economyLedgerTxs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-[#9cb2c9]">
                لا توجد قيود مسجلة بعد.
              </div>
            ) : (
              economyLedgerTxs.map((tx) => (
                <div
                  key={tx.txId}
                  className="rounded-xl border border-white/10 bg-[#13253b] p-2.5 text-[11px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#f4f7fb]">{KIND_LABELS_AR[tx.kind]}</span>
                    <span dir="ltr" className="font-mono text-[10px] text-[#9cb2c9]">
                      {tx.price} CB
                    </span>
                  </div>
                  <div className="mt-1 flex flex-col gap-1 border-t border-white/8 pt-1.5">
                    {tx.entries.map((e, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[10px]">
                        <span className="truncate text-[#cbd5e1]">
                          {e.accountId} · {BUCKET_LABELS_AR[e.bucket] ?? e.bucket}
                        </span>
                        <span
                          dir="ltr"
                          className={`font-mono font-bold ${
                            e.delta >= 0 ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                          }`}
                        >
                          {e.delta >= 0 ? `+${e.delta}` : e.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
