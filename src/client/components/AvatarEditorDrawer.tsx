import React, { useRef, useState } from 'react';
import {
  Bone,
  CloudUpload,
  Palette,
  RotateCcw,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { saveAvatarToCloud } from '../../hub/socialService';
import { ACCESSORY_PRESETS } from '../avatar/accessories';
import {
  CLASSIC_SHEET_HEIGHT,
  CLASSIC_SHEET_WIDTH,
  PANTS_PRESETS,
  SHIRT_PRESETS,
  TSHIRT_CANVAS_SIZE,
  TSHIRT_PRESETS,
} from '../avatar/clothingTemplates';
import {
  AvatarAnimationState,
  AvatarAttachmentSlot,
  AvatarConfig,
  AvatarScales,
  BodyPartColorKey,
  RigType,
  validateImageMagicBytes,
} from '../avatar/schema';
import { useClientStore } from '../store';

type EditorTab = 'rig' | 'colors' | 'clothing' | 'accessories';
type ColorTarget = 'all' | BodyPartColorKey;

interface AvatarEditorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyConfig: (config: AvatarConfig) => void;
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
}

const COLOR_TARGETS: Array<{ key: ColorTarget; label: string }> = [
  { key: 'all', label: 'الكل' },
  { key: 'head', label: 'الرأس' },
  { key: 'torso', label: 'الجذع' },
  { key: 'leftArm', label: 'الذراع اليسرى' },
  { key: 'rightArm', label: 'الذراع اليمنى' },
  { key: 'leftLeg', label: 'الساق اليسرى' },
  { key: 'rightLeg', label: 'الساق اليمنى' },
];

const COLOR_SWATCHES: string[] = [
  '#f4c89a',
  '#e0a978',
  '#b87a4b',
  '#6b442a',
  '#f8fafc',
  '#94a3b8',
  '#334155',
  '#102033',
  '#2f78d6',
  '#0ea5e9',
  '#14b8a6',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#df5a47',
  '#a855f7',
];

const SCALE_DEFS: Array<{
  key: keyof AvatarScales;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'height', label: 'الارتفاع (Height)', min: 0.8, max: 1.25, step: 0.01 },
  { key: 'width', label: 'العرض (Width)', min: 0.75, max: 1.2, step: 0.01 },
  { key: 'depth', label: 'العمق (Depth)', min: 0.75, max: 1.2, step: 0.01 },
  { key: 'head', label: 'حجم الرأس (Head)', min: 0.8, max: 1.3, step: 0.01 },
  { key: 'proportion', label: 'التناسب (Proportion)', min: 0, max: 1, step: 0.05 },
  { key: 'bodyType', label: 'نمط الجسم (Body Type)', min: 0, max: 1, step: 0.05 },
];

const ANIM_OPTIONS: Array<{ value: AvatarAnimationState | null; label: string }> = [
  { value: null, label: 'تلقائي' },
  { value: 'idle', label: 'خمول' },
  { value: 'walk', label: 'مشي' },
  { value: 'run', label: 'ركض' },
  { value: 'jump', label: 'قفز' },
];

const SLOT_LABELS: Array<{ slot: AvatarAttachmentSlot; label: string }> = [
  { slot: 'Hat', label: 'القبعة (Hat)' },
  { slot: 'Hair', label: 'الشعر (Hair)' },
  { slot: 'Back', label: 'الظهر (Back)' },
  { slot: 'Waist', label: 'الخصر (Waist)' },
  { slot: 'Grip', label: 'القبضة (Grip)' },
];

function decodeImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر فك ترميز الصورة.'));
    };
    img.src = url;
  });
}

export function AvatarEditorDrawer({
  isOpen,
  onClose,
  onApplyConfig,
  onUploadClothing,
  onUploadGlb,
  onClearGlb,
  onResetAvatar,
}: AvatarEditorDrawerProps) {
  const [tab, setTab] = useState<EditorTab>('rig');
  const [colorTarget, setColorTarget] = useState<ColorTarget>('torso');
  const [busySlot, setBusySlot] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const pendingClothingSlotRef = useRef<'shirt' | 'pants' | 'tshirt'>('shirt');
  const pendingGlbSlotRef = useRef<AvatarAttachmentSlot>('Hat');

  const avatar = useClientStore((s) => s.avatar);
  const avatarPartCount = useClientStore((s) => s.avatarPartCount);
  const avatarAnimState = useClientStore((s) => s.avatarAnimState);
  const avatarPreviewAnim = useClientStore((s) => s.avatarPreviewAnim);
  const avatarNotice = useClientStore((s) => s.avatarNotice);
  const customClothingNames = useClientStore((s) => s.customClothingNames);
  const customGlbNames = useClientStore((s) => s.customGlbNames);
  const authUid = useClientStore((s) => s.authUid);
  const userProfile = useClientStore((s) => s.userProfile);
  const cloudAvatarSaving = useClientStore((s) => s.cloudAvatarSaving);
  const setAvatar = useClientStore((s) => s.setAvatar);
  const setAvatarPreviewAnim = useClientStore((s) => s.setAvatarPreviewAnim);
  const setAvatarNotice = useClientStore((s) => s.setAvatarNotice);
  const setCloudAvatarState = useClientStore((s) => s.setCloudAvatarState);

  if (!isOpen) return null;

  const handleSaveToCloud = async (): Promise<void> => {
    if (!authUid || !userProfile) return;
    setCloudAvatarState({ saving: true });
    try {
      await saveAvatarToCloud(authUid, useClientStore.getState().avatar);
      setCloudAvatarState({ saving: false, syncedAt: Date.now() });
      setAvatarNotice({ kind: 'ok', text: 'تم حفظ الأفاتار في حسابك السحابي.' });
    } catch (err) {
      setCloudAvatarState({ saving: false });
      setAvatarNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ الأفاتار في السحابة.',
      });
    }
  };

  const patchAvatar = (updater: (prev: AvatarConfig) => AvatarConfig): void => {
    const next = structuredClone(updater(useClientStore.getState().avatar));
    setAvatar(next);
    onApplyConfig(next);
  };

  const handleRigChange = (rigType: RigType): void => {
    patchAvatar((prev) => ({ ...prev, rigType }));
    setAvatarNotice({
      kind: 'ok',
      text: rigType === 'R15' ? 'تم التبديل إلى هيكل R15 (15 جزءاً).' : 'تم التبديل إلى هيكل R6 (6 أجزاء).',
    });
  };

  const handleScaleChange = (key: keyof AvatarScales, value: number): void => {
    patchAvatar((prev) => ({
      ...prev,
      scales: { ...prev.scales, [key]: value },
    }));
  };

  const handleColorPick = (hex: string): void => {
    patchAvatar((prev) => {
      const nextColors = { ...prev.bodyColors };
      if (colorTarget === 'all') {
        nextColors.head = hex;
        nextColors.torso = hex;
        nextColors.leftArm = hex;
        nextColors.rightArm = hex;
        nextColors.leftLeg = hex;
        nextColors.rightLeg = hex;
      } else {
        nextColors[colorTarget] = hex;
      }
      return { ...prev, bodyColors: nextColors };
    });
  };

  const activeHex =
    colorTarget === 'all' ? avatar.bodyColors.torso : avatar.bodyColors[colorTarget];

  const triggerClothingUpload = (slot: 'shirt' | 'pants' | 'tshirt'): void => {
    pendingClothingSlotRef.current = slot;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleClothingFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const slot = pendingClothingSlotRef.current;
    setBusySlot(slot);
    setAvatarNotice(null);
    try {
      const buf = await file.arrayBuffer();
      const check = validateImageMagicBytes(buf);
      if (!check.ok) {
        setAvatarNotice({ kind: 'error', text: check.reason ?? 'ملف الصورة غير صالح.' });
        return;
      }
      const img = await decodeImageFile(file);
      onUploadClothing(slot, img, file.name);
      patchAvatar((prev) => {
        const next: AvatarConfig = { ...prev };
        if (slot === 'shirt') next.shirtId = 'custom';
        else if (slot === 'pants') next.pantsId = 'custom';
        else next.tshirtId = 'custom';
        return next;
      });

      const expected =
        slot === 'tshirt'
          ? `${TSHIRT_CANVAS_SIZE}×${TSHIRT_CANVAS_SIZE}`
          : `${CLASSIC_SHEET_WIDTH}×${CLASSIC_SHEET_HEIGHT}`;
      setAvatarNotice({
        kind: 'ok',
        text: `تم تطبيق ${file.name} (${img.naturalWidth}×${img.naturalHeight} → قالب ${expected}).`,
      });
    } catch (err) {
      setAvatarNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر قراءة الصورة.',
      });
    } finally {
      setBusySlot(null);
    }
  };

  const triggerGlbUpload = (slot: AvatarAttachmentSlot): void => {
    pendingGlbSlotRef.current = slot;
    if (glbInputRef.current) {
      glbInputRef.current.value = '';
      glbInputRef.current.click();
    }
  };

  const handleGlbFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const slot = pendingGlbSlotRef.current;
    setBusySlot(`glb_${slot}`);
    setAvatarNotice(null);
    try {
      const buf = await file.arrayBuffer();
      await onUploadGlb(slot, buf, file.name);
      patchAvatar((prev) => ({
        ...prev,
        accessories: { ...prev.accessories, [slot]: 'custom' },
      }));
      setAvatarNotice({
        kind: 'ok',
        text: `تم تركيب الإكسسوار ${file.name} على منفذ ${slot}.`,
      });
    } catch (err) {
      setAvatarNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'فشل تحميل ملف GLB.',
      });
    } finally {
      setBusySlot(null);
    }
  };

  const handleSelectAccessory = (slot: AvatarAttachmentSlot, id: string | null): void => {
    patchAvatar((prev) => ({
      ...prev,
      accessories: { ...prev.accessories, [slot]: id },
    }));
  };

  return (
    <aside
      role="dialog"
      aria-label="محرر الأفاتار"
      data-testid="avatar-editor-drawer"
      className="pointer-events-auto fixed bottom-0 right-0 z-30 flex max-h-[48vh] w-full flex-col border-t border-white/15 bg-[#0f1f33] text-[#f4f7fb] shadow-2xl md:bottom-0 md:top-0 md:max-h-none md:w-[340px] md:border-l md:border-t-0"
    >
      {/* Hidden real file inputs for custom classic clothing & GLB accessories */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleClothingFileChange(e);
        }}
      />
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,model/gltf-binary"
        className="hidden"
        onChange={(e) => {
          void handleGlbFileChange(e);
        }}
      />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-bold leading-tight">محرر الأفاتار</h2>
          <p
            data-testid="avatar-status-line"
            className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#a6bdd4] tabular-nums"
          >
            <span dir="ltr" className="font-mono font-semibold text-[#e2ecf7]">
              {avatar.rigType}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {avatarPartCount} {avatarPartCount === 6 ? 'أجزاء' : 'جزءاً'}
            </span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="font-mono uppercase text-[#fcd34d]">
              {avatarAnimState}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="إعادة ضبط الأفاتار"
            title="إعادة الضبط"
            onClick={onResetAvatar}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#cbd5e1] hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="close-avatar-editor"
            aria-label="إغلاق محرر الأفاتار"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#cbd5e1] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-white/12 bg-[#0c192a] text-[11px] font-semibold">
        {(
          [
            { id: 'rig', label: 'الهيكل', Icon: Bone },
            { id: 'colors', label: 'الألوان', Icon: Palette },
            { id: 'clothing', label: 'الملابس', Icon: Shirt },
            { id: 'accessories', label: 'إكسسوار', Icon: Sparkles },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`avatar-tab-${id}`}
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

      {/* Optional validation / feedback banner */}
      {avatarNotice && (
        <div
          role={avatarNotice.kind === 'error' ? 'alert' : 'status'}
          className={`mx-3 mt-2.5 rounded-lg border px-3 py-1.5 text-[11px] ${
            avatarNotice.kind === 'error'
              ? 'border-[#ef5b4a]/40 bg-[#4c1d1b] text-[#fecaca]'
              : 'border-[#26a69a]/40 bg-[#0d3330] text-[#99f6e4]'
          }`}
        >
          {avatarNotice.text}
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 text-xs">
        {tab === 'rig' && (
          <div className="space-y-4">
            {/* Rig Type Switch */}
            <div>
              <p className="mb-2 font-bold text-[#e2ecf7]">نوع الهيكل</p>
              <div className="grid grid-cols-2 gap-2">
                {(['R15', 'R6'] as const).map((rt) => {
                  const selected = avatar.rigType === rt;
                  return (
                    <button
                      key={rt}
                      type="button"
                      data-testid={`rig-btn-${rt}`}
                      aria-pressed={selected}
                      onClick={() => handleRigChange(rt)}
                      className={`rounded-lg border px-3 py-2 text-center font-bold transition-colors ${
                        selected
                          ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                          : 'border-white/15 bg-white/5 text-[#e2ecf7] hover:bg-white/10'
                      }`}
                    >
                      <span dir="ltr" className="block text-sm">
                        {rt}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-medium opacity-85">
                        {rt === 'R15' ? '15 جزءاً · 6 مقاييس' : '6 أجزاء كلاسيكي'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Animation Preview */}
            <div>
              <p className="mb-2 font-bold text-[#e2ecf7]">معاينة الحركة</p>
              <div className="grid grid-cols-5 gap-1">
                {ANIM_OPTIONS.map((opt) => {
                  const active = avatarPreviewAnim === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      data-testid={`anim-preview-${opt.value ?? 'auto'}`}
                      aria-pressed={active}
                      onClick={() => setAvatarPreviewAnim(opt.value)}
                      className={`rounded-md border px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-[#26a69a] bg-[#26a69a] text-[#082f2c]'
                          : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 R15 Scales */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="font-bold text-[#e2ecf7]">المقاييس الستة (R15)</p>
                {avatar.rigType === 'R6' && (
                  <span className="text-[10px] text-[#fcd34d]">تُطبَّق على R15 فقط</span>
                )}
              </div>
              <div className={`space-y-2.5 ${avatar.rigType === 'R6' ? 'opacity-50' : ''}`}>
                {SCALE_DEFS.map((sd) => {
                  const val = avatar.scales[sd.key];
                  return (
                    <label key={sd.key} className="block">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-[#cbd5e1]">{sd.label}</span>
                        <span
                          dir="ltr"
                          className="font-mono text-[#f59e0b] tabular-nums"
                        >
                          {val.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid={`scale-slider-${sd.key}`}
                        min={sd.min}
                        max={sd.max}
                        step={sd.step}
                        value={val}
                        disabled={avatar.rigType === 'R6'}
                        onChange={(e) => handleScaleChange(sd.key, parseFloat(e.target.value))}
                        className="h-1.5 w-full cursor-pointer accent-[#f59e0b] disabled:cursor-not-allowed"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'colors' && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 font-bold text-[#e2ecf7]">الجزء المستهدف</p>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_TARGETS.map((ct) => {
                  const active = colorTarget === ct.key;
                  const dotHex =
                    ct.key === 'all' ? avatar.bodyColors.torso : avatar.bodyColors[ct.key];
                  return (
                    <button
                      key={ct.key}
                      type="button"
                      onClick={() => setColorTarget(ct.key)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-right text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#f59e0b] bg-[#1b3557] text-white'
                          : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30"
                        style={{ backgroundColor: dotHex }}
                      />
                      <span className="truncate">{ct.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 font-bold text-[#e2ecf7]">لوحة الألوان</p>
              <div className="grid grid-cols-4 gap-2">
                {COLOR_SWATCHES.map((hex) => {
                  const active = activeHex.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`اختيار اللون ${hex}`}
                      onClick={() => handleColorPick(hex)}
                      className={`h-9 rounded-lg border-2 transition-transform hover:scale-105 ${
                        active ? 'border-[#f59e0b]' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-white/12 bg-white/5 px-3 py-2">
              <span className="text-[11px] font-semibold text-[#e2ecf7]">لون مخصص</span>
              <div className="flex items-center gap-2">
                <span dir="ltr" className="font-mono text-[11px] text-[#cbd5e1]">
                  {activeHex}
                </span>
                <input
                  type="color"
                  value={activeHex}
                  onChange={(e) => handleColorPick(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </div>
            </label>
          </div>
        )}

        {tab === 'clothing' && (
          <div className="space-y-4">
            {/* Shirt 585x559 */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-bold text-[#e2ecf7]">القميص (585×559)</h3>
                <button
                  type="button"
                  disabled={busySlot === 'shirt'}
                  onClick={() => triggerClothingUpload('shirt')}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-[#fcd34d] hover:bg-white/10"
                >
                  <Upload className="h-3 w-3" />
                  <span>رفع صورة</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SHIRT_PRESETS.map((p) => {
                  const active = avatar.shirtId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`shirt-${p.id}`}
                      onClick={() => patchAvatar((prev) => ({ ...prev, shirtId: p.id }))}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                          : 'border-white/12 bg-white/5 text-[#e2ecf7] hover:bg-white/10'
                      }`}
                    >
                      {p.labelAr}
                    </button>
                  );
                })}
              </div>
              {customClothingNames.shirt && (
                <p className="mt-1 truncate text-[10px] text-[#99f6e4]">
                  مرفوع: {customClothingNames.shirt}
                </p>
              )}
            </section>

            {/* Pants 585x559 */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-bold text-[#e2ecf7]">البنطال (585×559)</h3>
                <button
                  type="button"
                  disabled={busySlot === 'pants'}
                  onClick={() => triggerClothingUpload('pants')}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-[#fcd34d] hover:bg-white/10"
                >
                  <Upload className="h-3 w-3" />
                  <span>رفع صورة</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PANTS_PRESETS.map((p) => {
                  const active = avatar.pantsId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`pants-${p.id}`}
                      onClick={() => patchAvatar((prev) => ({ ...prev, pantsId: p.id }))}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                          : 'border-white/12 bg-white/5 text-[#e2ecf7] hover:bg-white/10'
                      }`}
                    >
                      {p.labelAr}
                    </button>
                  );
                })}
              </div>
              {customClothingNames.pants && (
                <p className="mt-1 truncate text-[10px] text-[#99f6e4]">
                  مرفوع: {customClothingNames.pants}
                </p>
              )}
            </section>

            {/* T-Shirt 512x512 */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-bold text-[#e2ecf7]">شعار الصدر (512×512)</h3>
                <button
                  type="button"
                  disabled={busySlot === 'tshirt'}
                  onClick={() => triggerClothingUpload('tshirt')}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-[#fcd34d] hover:bg-white/10"
                >
                  <Upload className="h-3 w-3" />
                  <span>رفع صورة</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TSHIRT_PRESETS.map((p) => {
                  const active = avatar.tshirtId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`tshirt-${p.id}`}
                      onClick={() => patchAvatar((prev) => ({ ...prev, tshirtId: p.id }))}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                          : 'border-white/12 bg-white/5 text-[#e2ecf7] hover:bg-white/10'
                      }`}
                    >
                      {p.labelAr}
                    </button>
                  );
                })}
              </div>
              {customClothingNames.tshirt && (
                <p className="mt-1 truncate text-[10px] text-[#99f6e4]">
                  مرفوع: {customClothingNames.tshirt}
                </p>
              )}
            </section>
          </div>
        )}

        {tab === 'accessories' && (
          <div className="space-y-4">
            {SLOT_LABELS.map(({ slot, label }) => {
              const currentId = avatar.accessories[slot];
              const presets = ACCESSORY_PRESETS[slot];
              const glbName = customGlbNames[slot];
              return (
                <section key={slot}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <h3 className="font-bold text-[#e2ecf7]">{label}</h3>
                    <div className="flex items-center gap-1">
                      {glbName && (
                        <button
                          type="button"
                          aria-label={`إزالة GLB من ${slot}`}
                          onClick={() => {
                            onClearGlb(slot);
                            handleSelectAccessory(slot, null);
                          }}
                          className="rounded-md border border-[#ef5b4a]/40 bg-[#4c1d1b]/60 p-1 text-[#fecaca] hover:bg-[#4c1d1b]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busySlot === `glb_${slot}`}
                        onClick={() => triggerGlbUpload(slot)}
                        className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-[#fcd34d] hover:bg-white/10"
                      >
                        <Upload className="h-3 w-3" />
                        <span>رفع GLB</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectAccessory(slot, null)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        currentId === null
                          ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                          : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:bg-white/10'
                      }`}
                    >
                      بدون
                    </button>
                    {presets.map((p) => {
                      const active = currentId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`acc-${slot}-${p.id}`}
                          onClick={() => handleSelectAccessory(slot, p.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-[#f59e0b] bg-[#f59e0b] text-[#102033]'
                              : 'border-white/12 bg-white/5 text-[#e2ecf7] hover:bg-white/10'
                          }`}
                        >
                          {p.labelAr}
                        </button>
                      );
                    })}
                  </div>
                  {glbName && (
                    <p className="mt-1 truncate text-[10px] text-[#99f6e4]">
                      GLB مخصص: {glbName}
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Tip + Quick Cloud Save */}
      <div className="flex items-center justify-between gap-2 border-t border-white/12 bg-[#0c192a] px-3 py-2">
        <span className="text-[10px] text-[#9cb2c9]">
          اسحب على الشاشة لتدوير الكاميرا حول الأفاتار
        </span>
        {authUid && userProfile && (
          <button
            type="button"
            disabled={cloudAvatarSaving}
            onClick={() => void handleSaveToCloud()}
            className="flex shrink-0 items-center gap-1 rounded-md bg-[#26a69a] px-2.5 py-1 text-[10px] font-bold text-[#082f2c] hover:bg-[#2dd4bf] disabled:opacity-60"
          >
            <CloudUpload className="h-3 w-3" />
            <span>{cloudAvatarSaving ? 'جاري الحفظ…' : 'حفظ بالحساب'}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
