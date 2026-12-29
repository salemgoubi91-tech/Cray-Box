import { z } from 'zod';
import { ColorHexSchema } from '../../shared/math';

export const RigTypeSchema = z.enum(['R6', 'R15']);
export type RigType = z.infer<typeof RigTypeSchema>;

export const BodyPartColorKeySchema = z.enum([
  'head',
  'torso',
  'leftArm',
  'rightArm',
  'leftLeg',
  'rightLeg',
]);
export type BodyPartColorKey = z.infer<typeof BodyPartColorKeySchema>;

export const AvatarAttachmentSlotSchema = z.enum(['Hat', 'Hair', 'Back', 'Waist', 'Grip']);
export type AvatarAttachmentSlot = z.infer<typeof AvatarAttachmentSlotSchema>;

export const AvatarAnimationStateSchema = z.enum(['idle', 'walk', 'run', 'jump']);
export type AvatarAnimationState = z.infer<typeof AvatarAnimationStateSchema>;

export const BodyColorsSchema = z.object({
  head: ColorHexSchema,
  torso: ColorHexSchema,
  leftArm: ColorHexSchema,
  rightArm: ColorHexSchema,
  leftLeg: ColorHexSchema,
  rightLeg: ColorHexSchema,
});
export type BodyColors = z.infer<typeof BodyColorsSchema>;

export const AvatarScalesSchema = z.object({
  height: z.number().finite().min(0.8).max(1.25),
  width: z.number().finite().min(0.75).max(1.2),
  depth: z.number().finite().min(0.75).max(1.2),
  head: z.number().finite().min(0.8).max(1.3),
  proportion: z.number().finite().min(0).max(1),
  bodyType: z.number().finite().min(0).max(1),
});
export type AvatarScales = z.infer<typeof AvatarScalesSchema>;

export const AvatarAccessoriesSchema = z.object({
  Hat: z.string().max(64).nullable(),
  Hair: z.string().max(64).nullable(),
  Back: z.string().max(64).nullable(),
  Waist: z.string().max(64).nullable(),
  Grip: z.string().max(64).nullable(),
});
export type AvatarAccessories = z.infer<typeof AvatarAccessoriesSchema>;

export const AvatarConfigSchema = z.object({
  rigType: RigTypeSchema,
  bodyColors: BodyColorsSchema,
  scales: AvatarScalesSchema,
  shirtId: z.string().max(64),
  pantsId: z.string().max(64),
  tshirtId: z.string().max(64),
  accessories: AvatarAccessoriesSchema,
});
export type AvatarConfig = z.infer<typeof AvatarConfigSchema>;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  rigType: 'R15',
  bodyColors: {
    head: '#f4c89a',
    torso: '#2f78d6',
    leftArm: '#f4c89a',
    rightArm: '#f4c89a',
    leftLeg: '#334155',
    rightLeg: '#334155',
  },
  scales: {
    height: 1.0,
    width: 1.0,
    depth: 1.0,
    head: 1.0,
    proportion: 0.0,
    bodyType: 0.0,
  },
  shirtId: 'explorer_jacket',
  pantsId: 'slate_jeans',
  tshirtId: 'none',
  accessories: {
    Hat: 'explorer_cap',
    Hair: null,
    Back: 'cray_backpack',
    Waist: null,
    Grip: null,
  },
};

export const MAX_GLB_BYTES = 5 * 1024 * 1024;
export const MAX_CLOTHING_IMAGE_BYTES = 3 * 1024 * 1024;

export interface MagicValidationResult {
  ok: boolean;
  reason?: string;
}

export function validateGlbMagicBytes(buffer: ArrayBuffer): MagicValidationResult {
  if (buffer.byteLength < 12) {
    return { ok: false, reason: 'الملف أصغر من حجم GLB الصالح.' };
  }
  if (buffer.byteLength > MAX_GLB_BYTES) {
    return { ok: false, reason: 'حجم ملف GLB يتجاوز الحد المسموح (5 ميجابايت).' };
  }
  const view = new DataView(buffer);
  const magic =
    view.getUint8(0) === 0x67 && // 'g'
    view.getUint8(1) === 0x6c && // 'l'
    view.getUint8(2) === 0x54 && // 'T'
    view.getUint8(3) === 0x46;   // 'F'
  if (!magic) {
    return { ok: false, reason: 'ترويسة الملف لا تطابق صيغة GLB الثنائية (glTF).' };
  }
  const version = view.getUint32(4, true);
  if (version !== 2) {
    return { ok: false, reason: `إصدار GLB غير مدعوم (${version})؛ المطلوب الإصدار 2.` };
  }
  return { ok: true };
}

export function validateImageMagicBytes(buffer: ArrayBuffer): MagicValidationResult {
  if (buffer.byteLength < 12) {
    return { ok: false, reason: 'ملف الصورة غير صالح أو فارغ.' };
  }
  if (buffer.byteLength > MAX_CLOTHING_IMAGE_BYTES) {
    return { ok: false, reason: 'حجم الصورة يتجاوز الحد المسموح (3 ميجابايت).' };
  }
  const b = new Uint8Array(buffer, 0, 12);
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isWebp =
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  if (!isPng && !isJpeg && !isWebp) {
    return { ok: false, reason: 'يُقبل فقط PNG أو JPEG أو WebP.' };
  }
  return { ok: true };
}
