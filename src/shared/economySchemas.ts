import { z } from 'zod';
import type { AvatarAttachmentSlot, AvatarConfig } from '../client/avatar/schema.ts';

export const ECONOMY_CURRENCY = 'CrayBux';
export const STARTER_GRANT_AMOUNT = 1200;
export const ESCROW_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
export const FLOOR_PRICE_DEFAULT = 100;
export const PROGRESSIVE_CAP_PRICE = 1000;
export const SYSTEM_GRANTS_ID = 'system:grants';
export const SYSTEM_PLATFORM_ID = 'system:platform';

export const SAFE_ECONOMY_ID_PATTERN = /^[a-zA-Z0-9_:-]{2,128}$/;

export const AssetTypeSchema = z.enum([
  'hat',
  'hair',
  'back_accessory',
  'waist_accessory',
  'grip_accessory',
  'shirt',
  'pants',
  't_shirt',
  'game_pass',
  'dev_product',
]);
export type AssetType = z.infer<typeof AssetTypeSchema>;

export const SaleKindSchema = z.enum(['direct', 'in_game', 'limited_resale']);
export type SaleKind = z.infer<typeof SaleKindSchema>;

export const LedgerBucketSchema = z.enum([
  'spendable',
  'escrow_pending',
  'earned',
  'platform_fee',
  'system_issuance',
]);
export type LedgerBucket = z.infer<typeof LedgerBucketSchema>;

export const CatalogAssetSchema = z.object({
  assetId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  nameAr: z.string().min(1).max(60),
  descriptionAr: z.string().min(1).max(160),
  type: AssetTypeSchema,
  price: z.number().int().min(0).max(1_000_000),
  floorPrice: z.number().int().min(0).max(1_000_000),
  creatorId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  creatorName: z.string().min(1).max(60),
  gameId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable(),
  gameOwnerId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable(),
  isLimited: z.boolean(),
  totalSupply: z.number().int().positive().nullable(),
  remainingSupply: z.number().int().min(0).nullable(),
  isForSale: z.boolean(),
  isDefaultOwned: z.boolean(),
  equipSlot: z.enum(['Hat', 'Hair', 'Back', 'Waist', 'Grip', 'shirt', 'pants', 'tshirt']).nullable(),
  presetId: z.string().max(64).nullable(),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type CatalogAsset = z.infer<typeof CatalogAssetSchema>;

export const InventoryItemSchema = z.object({
  inventoryId: z.string().min(3).max(180),
  ownerId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  ownerName: z.string().min(1).max(60),
  assetId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  serialNumber: z.number().int().positive().nullable(),
  acquiredAtMs: z.number().int().nonnegative(),
  acquiredPrice: z.number().int().min(0),
  forSalePrice: z.number().int().positive().nullable(),
  forSaleGameId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable(),
});
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

export const RevenueSplitSchema = z.object({
  saleKind: SaleKindSchema,
  price: z.number().int().min(0),
  creatorPct: z.number().int().min(0).max(100),
  creator: z.number().int().min(0),
  gameOwner: z.number().int().min(0),
  reseller: z.number().int().min(0),
  platform: z.number().int().min(0),
});
export type RevenueSplit = z.infer<typeof RevenueSplitSchema>;

export const LedgerEntrySchema = z.object({
  accountId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  bucket: LedgerBucketSchema,
  delta: z.number().int(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

export const LedgerTxSchema = z.object({
  txId: z.string().min(4).max(128),
  idempotencyKey: z.string().min(4).max(160),
  kind: z.enum(['starter_grant', 'primary_purchase', 'limited_resale', 'escrow_release']),
  saleKind: SaleKindSchema.nullable(),
  assetId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable(),
  inventoryId: z.string().max(180).nullable(),
  actorId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  price: z.number().int().min(0),
  createdAtMs: z.number().int().nonnegative(),
  escrowReleaseAtMs: z.number().int().nonnegative().nullable(),
  split: RevenueSplitSchema.nullable(),
  entries: z.array(LedgerEntrySchema).min(2),
});
export type LedgerTx = z.infer<typeof LedgerTxSchema>;

export const AccountBalancesSchema = z.object({
  spendable: z.number().int().min(0),
  escrowPending: z.number().int().min(0),
  earned: z.number().int().min(0),
  platformFee: z.number().int().min(0),
});
export type AccountBalances = z.infer<typeof AccountBalancesSchema>;

export const EscrowItemSchema = z.object({
  escrowId: z.string().min(4).max(160),
  txId: z.string().min(4).max(128),
  recipientId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  role: z.enum(['creator', 'game_owner', 'reseller']),
  amount: z.number().int().positive(),
  createdAtMs: z.number().int().nonnegative(),
  releaseAtMs: z.number().int().nonnegative(),
  released: z.boolean(),
  releasedAtMs: z.number().int().nonnegative().nullable(),
  releaseTxId: z.string().max(128).nullable(),
});
export type EscrowItem = z.infer<typeof EscrowItemSchema>;

export const CreatorRevenueSummarySchema = z.object({
  creatorId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  salesCount: z.number().int().min(0),
  grossSales: z.number().int().min(0),
  escrowPending: z.number().int().min(0),
  earned: z.number().int().min(0),
  platformFees: z.number().int().min(0),
  byKind: z.object({
    direct: z.number().int().min(0),
    inGame: z.number().int().min(0),
    limitedResale: z.number().int().min(0),
  }),
  upcomingEscrow: z.array(EscrowItemSchema),
  recentTxs: z.array(LedgerTxSchema),
});
export type CreatorRevenueSummary = z.infer<typeof CreatorRevenueSummarySchema>;

export const AccountSnapshotSchema = z.object({
  uid: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  displayName: z.string(),
  currency: z.literal(ECONOMY_CURRENCY),
  balances: AccountBalancesSchema,
  inventory: z.array(InventoryItemSchema),
  gamePasses: z.array(z.string()),
  recentTxs: z.array(LedgerTxSchema),
  globalZeroSum: z.object({ ok: z.boolean(), sum: z.number().int() }),
});
export type AccountSnapshot = z.infer<typeof AccountSnapshotSchema>;

// Strictly validated request payloads — NEVER accept price, balance, or split from clients.
export const BootstrapRequestSchema = z.object({
  uid: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  displayName: z.string().trim().min(1).max(40).optional(),
});

export const BuyRequestSchema = z.object({
  buyerId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  buyerName: z.string().trim().min(1).max(40).optional(),
  assetId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  idempotencyKey: z.string().trim().min(6).max(128).regex(/^[a-zA-Z0-9_:.-]+$/),
  saleKind: z.enum(['direct', 'in_game']).default('direct'),
  gameId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable().optional(),
});

export const ListResaleRequestSchema = z.object({
  sellerId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  inventoryId: z.string().trim().min(3).max(180).regex(/^[a-zA-Z0-9_:.-]+$/),
  price: z.number().int().min(10).max(500_000),
});

export const BuyResaleRequestSchema = z.object({
  buyerId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  buyerName: z.string().trim().min(1).max(40).optional(),
  inventoryId: z.string().trim().min(3).max(180).regex(/^[a-zA-Z0-9_:.-]+$/),
  idempotencyKey: z.string().trim().min(6).max(128).regex(/^[a-zA-Z0-9_:.-]+$/),
  gameId: z.string().regex(SAFE_ECONOMY_ID_PATTERN).nullable().optional(),
});

export const EscrowReleaseRequestSchema = z.object({
  nowMs: z.number().int().nonnegative().optional(),
  simulateDaysAhead: z.number().int().min(0).max(365).optional(),
});

export const EquipRequestSchema = z.object({
  uid: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
  assetId: z.string().regex(SAFE_ECONOMY_ID_PATTERN),
});

/**
 * Proposed progressive creator share formula for direct catalog sales:
 * - At or below floorPrice (default 100 CrayBux): 30%
 * - Above floorPrice up to floorPrice + 900 (1000 CrayBux): linear 30% → 70%
 * Non-platform recipients use Math.floor; exact remainder goes to platform so sum === price.
 */
export function computeProgressiveCreatorPct(
  price: number,
  floorPrice = FLOOR_PRICE_DEFAULT,
): number {
  const safePrice = Math.max(0, Math.floor(price));
  const safeFloor = Math.max(0, Math.floor(floorPrice));
  if (safePrice <= safeFloor) return 30;
  const span = Math.max(1, PROGRESSIVE_CAP_PRICE - FLOOR_PRICE_DEFAULT);
  const progress = Math.min(1, (safePrice - safeFloor) / span);
  return 30 + Math.round(progress * 40);
}

export function calculateRevenueSplit(params: {
  saleKind: SaleKind;
  price: number;
  hasGameOwner: boolean;
  floorPrice?: number;
}): RevenueSplit {
  const price = Math.max(0, Math.floor(params.price));
  const floorPrice = params.floorPrice ?? FLOOR_PRICE_DEFAULT;

  if (params.saleKind === 'direct') {
    const creatorPct = computeProgressiveCreatorPct(price, floorPrice);
    const creator = Math.floor((price * creatorPct) / 100);
    const platform = price - creator;
    return {
      saleKind: 'direct',
      price,
      creatorPct,
      creator,
      gameOwner: 0,
      reseller: 0,
      platform,
    };
  }

  if (params.saleKind === 'in_game') {
    const creator = Math.floor((price * 30) / 100);
    const gameOwner = params.hasGameOwner ? Math.floor((price * 40) / 100) : 0;
    const platform = price - creator - gameOwner;
    return {
      saleKind: 'in_game',
      price,
      creatorPct: 30,
      creator,
      gameOwner,
      reseller: 0,
      platform,
    };
  }

  // limited_resale: 50% reseller / 10% creator / 10% game owner / 30% platform (40% if no game)
  const reseller = Math.floor((price * 50) / 100);
  const creator = Math.floor((price * 10) / 100);
  const gameOwner = params.hasGameOwner ? Math.floor((price * 10) / 100) : 0;
  const platform = price - reseller - creator - gameOwner;
  return {
    saleKind: 'limited_resale',
    price,
    creatorPct: 10,
    creator,
    gameOwner,
    reseller,
    platform,
  };
}

export function verifyZeroSum(entries: ReadonlyArray<LedgerEntry>): { ok: boolean; sum: number } {
  let sum = 0;
  for (const e of entries) {
    sum += e.delta;
  }
  return { ok: sum === 0, sum };
}

export function mapAssetToAvatarPatch(
  asset: Pick<CatalogAsset, 'equipSlot' | 'presetId'>,
  current: AvatarConfig,
): AvatarConfig | null {
  if (!asset.equipSlot || !asset.presetId) return null;
  const next = structuredClone(current);
  if (asset.equipSlot === 'shirt') {
    next.shirtId = asset.presetId;
    return next;
  }
  if (asset.equipSlot === 'pants') {
    next.pantsId = asset.presetId;
    return next;
  }
  if (asset.equipSlot === 'tshirt') {
    next.tshirtId = asset.presetId;
    return next;
  }
  const slot: AvatarAttachmentSlot = asset.equipSlot;
  next.accessories[slot] = asset.presetId;
  return next;
}

export type EconomyErrorCode =
  | 'NOT_FOUND'
  | 'NOT_FOR_SALE'
  | 'ALREADY_OWNED'
  | 'SOLD_OUT'
  | 'INSUFFICIENT_BALANCE'
  | 'NOT_OWNER'
  | 'NOT_LIMITED'
  | 'SELF_PURCHASE'
  | 'INVALID_STATE'
  | 'IDEMPOTENCY_CONFLICT';

export class EconomyError extends Error {
  readonly code: EconomyErrorCode;
  readonly httpStatus: number;

  constructor(code: EconomyErrorCode, message: string, httpStatus = 400) {
    super(message);
    this.name = 'EconomyError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
