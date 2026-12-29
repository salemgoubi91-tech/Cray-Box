import { z } from 'zod';
import { AvatarConfig, AvatarConfigSchema } from '../client/avatar/schema';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 32;
export const BIO_MAX = 160;
export const PLACE_NAME_MAX = 64;
export const OUTFIT_NAME_MAX = 40;
export const OUTFIT_DESC_MAX = 160;
export const PHOTO_URL_MAX = 512;

export const RoleSchema = z.enum(['player', 'creator', 'moderator', 'admin']);
export type UserRole = z.infer<typeof RoleSchema>;

export const FriendshipStatusSchema = z.enum(['pending', 'accepted', 'blocked']);
export type FriendshipStatus = z.infer<typeof FriendshipStatusSchema>;

export const PresenceStatusSchema = z.enum(['online', 'away', 'offline']);
export type PresenceStatus = z.infer<typeof PresenceStatusSchema>;

export const BalancesSchema = z.object({
  spendable: z.number().int().min(0),
  earned: z.number().int().min(0),
});
export type Balances = z.infer<typeof BalancesSchema>;

export const SafeIdSchema = z.string().min(1).max(128).regex(SAFE_ID_PATTERN);
export const UsernameSchema = z
  .string()
  .min(USERNAME_MIN)
  .max(USERNAME_MAX)
  .regex(USERNAME_PATTERN, 'اسم المستخدم يجب أن يكون 3-20 حرفاً إنجليزياً صغيراً أو رقماً أو شرطة سفلية فقط.');

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN, 'الاسم الظاهر مطلوب.')
  .max(DISPLAY_NAME_MAX, `الاسم الظاهر يجب ألا يتجاوز ${DISPLAY_NAME_MAX} حرفاً.`);

export const BioSchema = z
  .string()
  .trim()
  .max(BIO_MAX, `النبذة يجب ألا تتجاوز ${BIO_MAX} حرفاً.`);

export function sanitizeHttpsUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > PHOTO_URL_MAX) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '');
}

export function makeFriendshipPairId(uidA: string, uidB: string): string {
  const a = SafeIdSchema.parse(uidA);
  const b = SafeIdSchema.parse(uidB);
  if (a === b) {
    throw new Error('لا يمكنك إضافة نفسك كصديق.');
  }
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function sortedUidPair(uidA: string, uidB: string): [string, string] {
  const a = SafeIdSchema.parse(uidA);
  const b = SafeIdSchema.parse(uidB);
  if (a === b) {
    throw new Error('لا يمكن تكوين علاقة مع نفس الحساب.');
  }
  return a < b ? [a, b] : [b, a];
}

export function sanitizeAvatarForCloud(config: AvatarConfig): AvatarConfig {
  const parsed = AvatarConfigSchema.parse(config);
  return {
    rigType: parsed.rigType,
    bodyColors: { ...parsed.bodyColors },
    scales: { ...parsed.scales },
    // Local file uploads are session-only until Cloud Storage is attached
    shirtId: parsed.shirtId === 'custom' ? 'explorer_jacket' : parsed.shirtId,
    pantsId: parsed.pantsId === 'custom' ? 'slate_jeans' : parsed.pantsId,
    tshirtId: parsed.tshirtId === 'custom' ? 'none' : parsed.tshirtId,
    accessories: {
      Hat: parsed.accessories.Hat === 'custom' ? null : parsed.accessories.Hat,
      Hair: parsed.accessories.Hair === 'custom' ? null : parsed.accessories.Hair,
      Back: parsed.accessories.Back === 'custom' ? null : parsed.accessories.Back,
      Waist: parsed.accessories.Waist === 'custom' ? null : parsed.accessories.Waist,
      Grip: parsed.accessories.Grip === 'custom' ? null : parsed.accessories.Grip,
    },
  };
}

export const UserProfileCreateSchema = z.object({
  uid: SafeIdSchema,
  username: UsernameSchema,
  displayName: DisplayNameSchema,
  bio: BioSchema,
  avatarPhotoUrl: z.string().max(PHOTO_URL_MAX).optional(),
  role: z.literal('player'),
  balances: z.object({
    spendable: z.literal(0),
    earned: z.literal(0),
  }),
});

export const OutfitInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'اسم الطقم مطلوب.')
    .max(OUTFIT_NAME_MAX, `اسم الطقم يجب ألا يتجاوز ${OUTFIT_NAME_MAX} حرفاً.`),
  description: z.string().trim().max(OUTFIT_DESC_MAX),
  avatarConfig: AvatarConfigSchema,
});

export interface PublicUserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarPhotoUrl?: string;
  role: UserRole;
  balances: Balances;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FriendshipRecord {
  pairId: string;
  requesterId: string;
  addresseeId: string;
  members: [string, string];
  status: FriendshipStatus;
  blockedBy: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PresenceRecord {
  uid: string;
  status: PresenceStatus;
  currentPlaceName: string;
  lastSeenAtMs: number;
}

export interface OutfitRecord {
  id: string;
  userId: string;
  name: string;
  description: string;
  avatarConfig: AvatarConfig;
  createdAtMs: number;
}
