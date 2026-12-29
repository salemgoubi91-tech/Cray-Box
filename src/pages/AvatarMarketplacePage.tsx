import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Package,
  Save,
  ShoppingBag,
  Trash2,
  User,
} from 'lucide-react';
import { ACCESSORY_PRESETS } from '../client/avatar/accessories';
import {
  PANTS_PRESETS,
  SHIRT_PRESETS,
  TSHIRT_PRESETS,
} from '../client/avatar/clothingTemplates';
import {
  AvatarAnimationState,
  AvatarAttachmentSlot,
} from '../client/avatar/schema';
import { AvatarViewport3D } from '../components/avatar/AvatarViewport3D';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Modal,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { usePlatformCatalogStore } from '../state/platformCatalogStore';
import {
  MARKET_CATALOG,
  MarketItem,
  MarketItemCategory,
  useStage4Store,
} from '../state/stage4Store';

type ViewMode = 'editor' | 'market' | 'inventory';
type EditorTab = 'headFace' | 'clothing' | 'accessories' | 'emotes';

const SKIN_TONES = ['#F7DCC4', '#F4C89A', '#DFAA78', '#C68652', '#9A633A', '#6D4329'];

export function AvatarMarketplacePage({
  initialMode = 'editor',
}: {
  initialMode?: ViewMode;
}) {
  const { locale, t } = useI18n();

  const coins = usePlatformCatalogStore((s) => s.coins);
  const hasPlus = usePlatformCatalogStore((s) => s.hasPlus);
  const purchaseStoreItem = usePlatformCatalogStore((s) => s.purchaseStoreItem);

  const avatarConfig = useStage4Store((s) => s.avatarConfig);
  const savedOutfits = useStage4Store((s) => s.savedOutfits);
  const ownedMarketIds = useStage4Store((s) => s.ownedMarketIds);
  const patchAvatarConfig = useStage4Store((s) => s.patchAvatarConfig);
  const saveCurrentOutfit = useStage4Store((s) => s.saveCurrentOutfit);
  const loadOutfit = useStage4Store((s) => s.loadOutfit);
  const deleteOutfit = useStage4Store((s) => s.deleteOutfit);
  const markMarketItemOwned = useStage4Store((s) => s.markMarketItemOwned);

  const [viewMode, setViewMode] = useState<ViewMode>(initialMode);
  const [editorTab, setEditorTab] = useState<EditorTab>('headFace');
  const [emote, setEmote] = useState<AvatarAnimationState>('idle');
  const [outfitName, setOutfitName] = useState('');
  const [outfitNotice, setOutfitNotice] = useState<string | null>(null);

  const [marketFilter, setMarketFilter] = useState<'all' | MarketItemCategory>('all');
  const [confirmItem, setConfirmItem] = useState<MarketItem | null>(null);
  const [purchaseToast, setPurchaseToast] = useState<string | null>(null);

  const filteredMarket = useMemo(
    () =>
      MARKET_CATALOG.filter((item) =>
        marketFilter === 'all' ? true : item.category === marketFilter,
      ),
    [marketFilter],
  );

  const inventoryItems = useMemo(
    () => MARKET_CATALOG.filter((item) => ownedMarketIds.includes(item.id)),
    [ownedMarketIds],
  );

  const applyMarketItem = (item: MarketItem) => {
    const patch = item.applyPatch;
    if (!patch) {
      setEmote('run');
      return;
    }
    patchAvatarConfig((prev) => {
      if (patch.slot && patch.presetId) {
        prev.accessories[patch.slot] = patch.presetId;
      }
      if (patch.shirtId) prev.shirtId = patch.shirtId;
      if (patch.pantsId) prev.pantsId = patch.pantsId;
      if (patch.tshirtId) prev.tshirtId = patch.tshirtId;
      if (patch.skinHex) {
        prev.bodyColors.head = patch.skinHex;
        prev.bodyColors.leftArm = patch.skinHex;
        prev.bodyColors.rightArm = patch.skinHex;
      }
      return prev;
    });
  };

  const handleConfirmPurchase = () => {
    if (!confirmItem) return;
    const ok = purchaseStoreItem(confirmItem.id, confirmItem.priceCoins);
    if (ok) {
      markMarketItemOwned(confirmItem.id);
      applyMarketItem(confirmItem);
      setPurchaseToast(t('market.purchasedSuccess'));
      window.setTimeout(() => setPurchaseToast(null), 2200);
      setConfirmItem(null);
    }
  };

  const handleSaveOutfit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = saveCurrentOutfit(outfitName);
    if (ok) {
      setOutfitName('');
      setOutfitNotice(null);
    } else {
      setOutfitNotice(t('avatar.outfitsFull'));
    }
  };

  const setSkinColor = (hex: string) => {
    patchAvatarConfig((prev) => {
      prev.bodyColors.head = hex;
      prev.bodyColors.leftArm = hex;
      prev.bodyColors.rightArm = hex;
      return prev;
    });
  };

  const confirmBasePrice = confirmItem?.priceCoins ?? 0;
  const confirmDiscount = hasPlus ? Math.round(confirmBasePrice * 0.1) : 0;
  const confirmNet = confirmBasePrice - confirmDiscount;
  const confirmBalanceAfter = coins - confirmNet;

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 text-start">
        <div>
          <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">{t('avatar.title')}</h1>
          <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
            {t('avatar.subtitle')}
          </p>
        </div>

        <div
          className="inline-flex items-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1"
          role="tablist"
        >
          {(
            [
              { id: 'editor', label: t('avatar.modeEditor'), icon: <User size={15} aria-hidden="true" /> },
              { id: 'market', label: t('avatar.modeMarket'), icon: <ShoppingBag size={15} aria-hidden="true" /> },
              { id: 'inventory', label: t('avatar.modeInventory'), icon: <Package size={15} aria-hidden="true" /> },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={viewMode === m.id}
              onClick={() => setViewMode(m.id)}
              className={`cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 cb-body-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === m.id
                  ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                  : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {purchaseToast && (
        <div className="rounded-[8px] border border-[var(--cb-success)]/30 bg-[var(--cb-success-soft)] px-4 py-2.5 cb-body-sm text-[var(--cb-success)] text-start">
          {purchaseToast}
        </div>
      )}

      {/* Split Layout: Persistent 3D Preview + Active Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 3D Viewport Column */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <AvatarViewport3D config={avatarConfig} emote={emote} />

          {/* Rig Type Toggle: Classic (R6) / Expressive (R15) */}
          <Card className="p-3.5 flex flex-col gap-2.5 text-start">
            <span className="cb-label-md text-[var(--cb-text-muted)]">{t('avatar.rigLabel')}</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'R6' as const, label: t('avatar.rigClassic') },
                  { id: 'R15' as const, label: t('avatar.rigExpressive') },
                ] as const
              ).map((rig) => {
                const active = avatarConfig.rigType === rig.id;
                return (
                  <button
                    key={rig.id}
                    type="button"
                    onClick={() =>
                      patchAvatarConfig((prev) => {
                        prev.rigType = rig.id;
                        return prev;
                      })
                    }
                    className={`cb-focus-ring min-h-[42px] rounded-[8px] border px-3 cb-label-md font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                        : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)]'
                    }`}
                  >
                    {rig.label}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Saved Outfits (up to 25) */}
          <Card>
            <CardHeader
              title={`${t('avatar.outfitsTitle')} (${savedOutfits.length}/25)`}
              className="py-3"
            />
            <CardContent className="flex flex-col gap-3 text-start">
              <form onSubmit={handleSaveOutfit} className="flex items-center gap-2">
                <div className="flex-1">
                  <Input
                    placeholder={t('avatar.outfitNamePlaceholder')}
                    value={outfitName}
                    onChange={(e) => setOutfitName(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savedOutfits.length >= 25}
                  disabledReason={t('avatar.outfitsFull')}
                  startIcon={<Save size={15} aria-hidden="true" />}
                >
                  {t('avatar.saveOutfit')}
                </Button>
              </form>
              {outfitNotice && (
                <p className="cb-caption text-[var(--cb-warning)]">{outfitNotice}</p>
              )}

              {savedOutfits.length === 0 ? (
                <p className="cb-caption text-[var(--cb-text-muted)]">
                  {t('avatar.outfitsEmpty')}
                </p>
              ) : (
                <div className="max-h-[180px] overflow-y-auto flex flex-col gap-2">
                  {savedOutfits.map((outfit) => (
                    <div
                      key={outfit.id}
                      className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-3 py-2"
                    >
                      <span className="cb-body-sm font-medium text-[var(--cb-text-primary)] truncate">
                        {outfit.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button variant="outline" onClick={() => loadOutfit(outfit.id)}>
                          {t('avatar.loadOutfit')}
                        </Button>
                        <button
                          type="button"
                          onClick={() => deleteOutfit(outfit.id)}
                          aria-label={t('avatar.deleteOutfit')}
                          className="cb-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[var(--cb-text-muted)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-error)] cursor-pointer"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Workspace Column: Editor | Marketplace | Inventory */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {viewMode === 'editor' && (
            <Card>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 border-b border-[var(--cb-border)] bg-[var(--cb-subtle)]/60 p-1.5"
                role="tablist"
              >
                {(
                  [
                    { id: 'headFace', label: t('avatar.tabHeadFace') },
                    { id: 'clothing', label: t('avatar.tabClothing') },
                    { id: 'accessories', label: t('avatar.tabAccessories') },
                    { id: 'emotes', label: t('avatar.tabEmotes') },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={editorTab === tab.id}
                    onClick={() => setEditorTab(tab.id)}
                    className={`cb-focus-ring min-h-[40px] rounded-[6px] px-2 cb-label-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      editorTab === tab.id
                        ? 'bg-[var(--cb-surface)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                        : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <CardContent className="flex flex-col gap-5 text-start">
                {editorTab === 'headFace' && (
                  <>
                    {/* Skin Tone Picker */}
                    <div className="flex flex-col gap-2">
                      <span className="cb-body-sm font-medium text-[var(--cb-text-primary)]">
                        {t('avatar.skinToneLabel')}
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {SKIN_TONES.map((hex) => {
                          const selected =
                            avatarConfig.bodyColors.head.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setSkinColor(hex)}
                              aria-label={hex}
                              className={`cb-focus-ring h-11 w-11 rounded-[8px] border-2 cursor-pointer transition-transform ${
                                selected
                                  ? 'border-[var(--cb-accent-cyan)] scale-105'
                                  : 'border-[var(--cb-border)]'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          aria-label={t('avatar.skinToneLabel')}
                          value={avatarConfig.bodyColors.head}
                          onChange={(e) => setSkinColor(e.target.value)}
                          className="h-11 w-12 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Proportions Sliders: Height, Width, Head, Proportion */}
                    <div className="flex flex-col gap-3.5 border-t border-[var(--cb-border)] pt-4">
                      <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                        {t('avatar.scalesTitle')}
                      </h4>
                      {(
                        [
                          {
                            key: 'height' as const,
                            label: t('avatar.scaleHeight'),
                            min: 0.8,
                            max: 1.25,
                            step: 0.01,
                          },
                          {
                            key: 'width' as const,
                            label: t('avatar.scaleWidth'),
                            min: 0.75,
                            max: 1.2,
                            step: 0.01,
                          },
                          {
                            key: 'head' as const,
                            label: t('avatar.scaleHead'),
                            min: 0.8,
                            max: 1.3,
                            step: 0.01,
                          },
                          {
                            key: 'proportion' as const,
                            label: t('avatar.scaleProportion'),
                            min: 0,
                            max: 1,
                            step: 0.02,
                          },
                        ] as const
                      ).map((slider) => (
                        <div key={slider.key} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between cb-body-sm">
                            <span className="text-[var(--cb-text-secondary)]">{slider.label}</span>
                            <span className="font-semibold text-[var(--cb-text-primary)] tabular-nums">
                              {avatarConfig.scales[slider.key].toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={slider.min}
                            max={slider.max}
                            step={slider.step}
                            value={avatarConfig.scales[slider.key]}
                            onChange={(e) => {
                              const value = Number(e.target.value);
                              patchAvatarConfig((prev) => {
                                prev.scales[slider.key] = value;
                                return prev;
                              });
                            }}
                            className="w-full accent-[var(--cb-accent-coral)] cursor-pointer"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Hair & Hat quick selector */}
                    <div className="border-t border-[var(--cb-border)] pt-4 flex flex-col gap-3">
                      {(['Hat', 'Hair'] as AvatarAttachmentSlot[]).map((slot) => (
                        <div key={slot} className="flex flex-col gap-2">
                          <span className="cb-label-md text-[var(--cb-text-muted)]">{slot}</span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                patchAvatarConfig((prev) => {
                                  prev.accessories[slot] = null;
                                  return prev;
                                })
                              }
                              className={`cb-focus-ring min-h-[38px] rounded-[8px] border px-3 cb-label-md font-medium cursor-pointer ${
                                avatarConfig.accessories[slot] === null
                                  ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                  : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                              }`}
                            >
                              {t('avatar.noneOption')}
                            </button>
                            {ACCESSORY_PRESETS[slot].map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() =>
                                  patchAvatarConfig((prev) => {
                                    prev.accessories[slot] = preset.id;
                                    return prev;
                                  })
                                }
                                className={`cb-focus-ring min-h-[38px] rounded-[8px] border px-3 cb-label-md font-medium cursor-pointer ${
                                  avatarConfig.accessories[slot] === preset.id
                                    ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                    : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                                }`}
                              >
                                {preset.labelAr}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {editorTab === 'clothing' && (
                  <div className="flex flex-col gap-5">
                    <div>
                      <h4 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2">
                        {t('avatar.shirtLabel')}
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {SHIRT_PRESETS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              patchAvatarConfig((prev) => {
                                prev.shirtId = item.id;
                                return prev;
                              })
                            }
                            className={`cb-focus-ring min-h-[40px] rounded-[8px] border px-3 cb-body-sm font-medium cursor-pointer ${
                              avatarConfig.shirtId === item.id
                                ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                            }`}
                          >
                            {item.labelAr}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[var(--cb-border)] pt-4">
                      <h4 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2">
                        {t('avatar.pantsLabel')}
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {PANTS_PRESETS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              patchAvatarConfig((prev) => {
                                prev.pantsId = item.id;
                                return prev;
                              })
                            }
                            className={`cb-focus-ring min-h-[40px] rounded-[8px] border px-3 cb-body-sm font-medium cursor-pointer ${
                              avatarConfig.pantsId === item.id
                                ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                            }`}
                          >
                            {item.labelAr}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[var(--cb-border)] pt-4">
                      <h4 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2">
                        {t('avatar.tshirtLabel')}
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {TSHIRT_PRESETS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              patchAvatarConfig((prev) => {
                                prev.tshirtId = item.id;
                                return prev;
                              })
                            }
                            className={`cb-focus-ring min-h-[40px] rounded-[8px] border px-3 cb-body-sm font-medium cursor-pointer ${
                              avatarConfig.tshirtId === item.id
                                ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                            }`}
                          >
                            {item.labelAr}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {editorTab === 'accessories' && (
                  <div className="flex flex-col gap-4">
                    {(['Back', 'Waist', 'Grip'] as AvatarAttachmentSlot[]).map((slot) => (
                      <div key={slot} className="flex flex-col gap-2">
                        <span className="cb-heading-sm text-[var(--cb-text-primary)]">{slot}</span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              patchAvatarConfig((prev) => {
                                prev.accessories[slot] = null;
                                return prev;
                              })
                            }
                            className={`cb-focus-ring min-h-[40px] rounded-[8px] border px-3 cb-body-sm font-medium cursor-pointer ${
                              avatarConfig.accessories[slot] === null
                                ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                            }`}
                          >
                            {t('avatar.noneOption')}
                          </button>
                          {ACCESSORY_PRESETS[slot].map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                patchAvatarConfig((prev) => {
                                  prev.accessories[slot] = preset.id;
                                  return prev;
                                })
                              }
                              className={`cb-focus-ring min-h-[40px] rounded-[8px] border px-3 cb-body-sm font-medium cursor-pointer ${
                                avatarConfig.accessories[slot] === preset.id
                                  ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                                  : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)]'
                              }`}
                            >
                              {preset.labelAr}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {editorTab === 'emotes' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(
                      [
                        { id: 'idle' as const, label: t('avatar.emoteIdle') },
                        { id: 'walk' as const, label: t('avatar.emoteWalk') },
                        { id: 'run' as const, label: t('avatar.emoteRun') },
                        { id: 'jump' as const, label: t('avatar.emoteJump') },
                      ] as const
                    ).map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => setEmote(em.id)}
                        className={`cb-focus-ring min-h-[48px] rounded-[8px] border px-3 cb-body-sm font-semibold cursor-pointer ${
                          emote === em.id
                            ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                            : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)]'
                        }`}
                      >
                        {em.label}
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {viewMode === 'market' && (
            <div className="flex flex-col gap-4">
              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: t('avatar.filterAll') },
                    { id: 'headFace', label: t('avatar.tabHeadFace') },
                    { id: 'clothing', label: t('avatar.tabClothing') },
                    { id: 'accessories', label: t('avatar.tabAccessories') },
                    { id: 'emotes', label: t('avatar.tabEmotes') },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setMarketFilter(cat.id)}
                    className={`cb-focus-ring min-h-[38px] rounded-[8px] border px-3 cb-label-md font-semibold cursor-pointer ${
                      marketFilter === cat.id
                        ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                        : 'border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-secondary)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredMarket.map((item) => {
                  const owned = ownedMarketIds.includes(item.id);
                  const netPrice = hasPlus
                    ? Math.round(item.priceCoins * 0.9)
                    : item.priceCoins;
                  return (
                    <Card key={item.id} className="p-4 flex flex-col justify-between gap-4 text-start">
                      <div className="flex items-start gap-3">
                        <div
                          className="h-14 w-14 rounded-[10px] border border-[var(--cb-border)] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${item.accentHex}1A` }}
                        >
                          <div
                            className="h-7 w-7 rounded-[6px]"
                            style={{ backgroundColor: item.accentHex }}
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                            {locale === 'ar' ? item.nameAr : item.nameEn}
                          </h3>
                          <p className="cb-caption text-[var(--cb-text-secondary)] truncate">
                            {locale === 'ar' ? item.creatorAr : item.creatorEn}
                          </p>
                          <p className="cb-body-sm font-semibold text-[var(--cb-text-primary)] tabular-nums mt-1 inline-flex items-center gap-1">
                            <Coins size={14} className="text-[var(--cb-warning)]" aria-hidden="true" />
                            <span>{netPrice}</span>
                            {hasPlus && (
                              <span className="cb-caption line-through text-[var(--cb-text-muted)] ms-1">
                                {item.priceCoins}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[var(--cb-border)] pt-3">
                        {owned ? (
                          <>
                            <Badge
                              variant="success"
                              icon={<CheckCircle2 size={13} aria-hidden="true" />}
                            >
                              {t('avatar.ownedBadge')}
                            </Badge>
                            <Button variant="outline" onClick={() => applyMarketItem(item)}>
                              {t('avatar.equip')}
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="primary"
                            fullWidth
                            onClick={() => setConfirmItem(item)}
                          >
                            {t('avatar.buy')}
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'inventory' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {inventoryItems.map((item) => (
                <Card key={item.id} className="p-4 flex items-center justify-between gap-3 text-start">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-12 w-12 rounded-[8px] border border-[var(--cb-border)] flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${item.accentHex}1A` }}
                    >
                      <div
                        className="h-6 w-6 rounded-[5px]"
                        style={{ backgroundColor: item.accentHex }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                        {locale === 'ar' ? item.nameAr : item.nameEn}
                      </div>
                      <div className="cb-caption text-[var(--cb-text-secondary)] truncate">
                        {locale === 'ar' ? item.creatorAr : item.creatorEn}
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => applyMarketItem(item)}>
                    {t('avatar.equip')}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Purchase Confirmation Modal showing Base Price, Discount & Net Price */}
      <Modal
        open={confirmItem !== null}
        onClose={() => setConfirmItem(null)}
        title={t('market.confirmTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmItem(null)}>
              {t('controls.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={confirmBalanceAfter < 0}
              disabledReason={t('market.insufficient')}
              onClick={handleConfirmPurchase}
            >
              {t('market.confirmBuy')}
            </Button>
          </>
        }
      >
        {confirmItem && (
          <div className="flex flex-col gap-4 text-start">
            <div className="flex items-center gap-3">
              <div
                className="h-12 w-12 rounded-[8px] border border-[var(--cb-border)] flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${confirmItem.accentHex}1A` }}
              >
                <div
                  className="h-6 w-6 rounded-[5px]"
                  style={{ backgroundColor: confirmItem.accentHex }}
                />
              </div>
              <div>
                <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
                  {locale === 'ar' ? confirmItem.nameAr : confirmItem.nameEn}
                </h4>
                <p className="cb-caption text-[var(--cb-text-secondary)]">
                  {locale === 'ar' ? confirmItem.creatorAr : confirmItem.creatorEn}
                </p>
              </div>
            </div>

            <div className="rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] divide-y divide-[var(--cb-border)]">
              <div className="flex items-center justify-between px-3.5 py-2.5 cb-body-sm">
                <span className="text-[var(--cb-text-secondary)]">{t('market.basePrice')}</span>
                <span className="tabular-nums text-[var(--cb-text-primary)]">
                  {confirmBasePrice} Coins
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 cb-body-sm">
                <span className="text-[var(--cb-text-secondary)]">{t('market.plusDiscount')}</span>
                <span className="tabular-nums text-[var(--cb-link)]">
                  -{confirmDiscount} Coins
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 cb-body-sm font-semibold">
                <span className="text-[var(--cb-text-primary)]">{t('market.netPrice')}</span>
                <span className="tabular-nums text-[var(--cb-text-primary)]">
                  {confirmNet} Coins
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 cb-body-sm">
                <span className="text-[var(--cb-text-secondary)]">{t('market.balanceAfter')}</span>
                <span
                  className={`tabular-nums font-medium ${
                    confirmBalanceAfter < 0
                      ? 'text-[var(--cb-error)]'
                      : 'text-[var(--cb-success)]'
                  }`}
                >
                  {confirmBalanceAfter.toLocaleString()} Coins
                </span>
              </div>
            </div>

            {confirmBalanceAfter < 0 && (
              <p className="cb-caption text-[var(--cb-error)]">{t('market.insufficient')}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
