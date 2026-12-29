import type {
  AccountSnapshot,
  CatalogAsset,
  CreatorRevenueSummary,
  InventoryItem,
  LedgerTx,
} from '../shared/economySchemas';
import { createUuid } from '../shared/math';

export interface CatalogResponse {
  assets: CatalogAsset[];
  resaleListings: InventoryItem[];
  ownedAssetIds: string[];
  activeGamePasses: string[];
}

export interface PurchaseResponse {
  replayed: boolean;
  tx: LedgerTx;
  inventoryItem: InventoryItem;
  account: AccountSnapshot;
}

export interface EscrowReleaseResponse {
  checkedAtMs: number;
  releasedCount: number;
  releasedAmount: number;
  txIds: string[];
  globalZeroSum: { ok: boolean; sum: number };
}

export interface PassCheckResponse {
  uid: string;
  passId: string;
  owned: boolean;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `فشل الطلب (${res.status}).`);
  }
  return data;
}

export function getOrCreateGuestEconomyId(): string {
  const storageKey = 'craybox_economy_guest_id';
  try {
    const existing = window.localStorage.getItem(storageKey);
    if (existing && /^[a-zA-Z0-9_:-]{6,64}$/.test(existing)) {
      return existing;
    }
    const fresh = `player_${createUuid().replace(/-/g, '').slice(0, 16)}`;
    window.localStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return `player_${createUuid().replace(/-/g, '').slice(0, 16)}`;
  }
}

export function createIdempotencyKey(prefix: string): string {
  return `${prefix}_${createUuid()}`;
}

export async function bootstrapEconomyAccount(
  uid: string,
  displayName?: string,
): Promise<AccountSnapshot> {
  const res = await fetch('/api/economy/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, displayName }),
  });
  return parseApiResponse<AccountSnapshot>(res);
}

export async function fetchEconomyCatalog(uid?: string): Promise<CatalogResponse> {
  const qs = uid ? `?uid=${encodeURIComponent(uid)}` : '';
  const res = await fetch(`/api/economy/catalog${qs}`);
  return parseApiResponse<CatalogResponse>(res);
}

export async function buyCatalogAsset(params: {
  buyerId: string;
  buyerName?: string;
  assetId: string;
  idempotencyKey?: string;
  saleKind?: 'direct' | 'in_game';
  gameId?: string | null;
}): Promise<PurchaseResponse> {
  const res = await fetch('/api/economy/buy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      buyerId: params.buyerId,
      buyerName: params.buyerName,
      assetId: params.assetId,
      idempotencyKey: params.idempotencyKey ?? createIdempotencyKey('buy'),
      saleKind: params.saleKind ?? 'direct',
      gameId: params.gameId ?? null,
    }),
  });
  return parseApiResponse<PurchaseResponse>(res);
}

export async function listItemForResale(params: {
  sellerId: string;
  inventoryId: string;
  price: number;
}): Promise<{ item: InventoryItem }> {
  const res = await fetch('/api/economy/resale/list', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<{ item: InventoryItem }>(res);
}

export async function buyResaleItem(params: {
  buyerId: string;
  buyerName?: string;
  inventoryId: string;
  idempotencyKey?: string;
  gameId?: string | null;
}): Promise<PurchaseResponse> {
  const res = await fetch('/api/economy/resale/buy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      buyerId: params.buyerId,
      buyerName: params.buyerName,
      inventoryId: params.inventoryId,
      idempotencyKey: params.idempotencyKey ?? createIdempotencyKey('resale'),
      gameId: params.gameId ?? null,
    }),
  });
  return parseApiResponse<PurchaseResponse>(res);
}

export async function verifyAndEquipAsset(
  uid: string,
  assetId: string,
): Promise<{ ok: boolean; asset: CatalogAsset }> {
  const res = await fetch('/api/economy/equip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, assetId }),
  });
  return parseApiResponse<{ ok: boolean; asset: CatalogAsset }>(res);
}

export async function triggerEscrowRelease(
  simulateDaysAhead = 0,
): Promise<EscrowReleaseResponse> {
  const res = await fetch('/api/economy/escrow/release', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ simulateDaysAhead }),
  });
  return parseApiResponse<EscrowReleaseResponse>(res);
}

export async function checkGamePass(uid: string, passId: string): Promise<PassCheckResponse> {
  const res = await fetch(
    `/api/economy/pass/${encodeURIComponent(uid)}/${encodeURIComponent(passId)}`,
  );
  return parseApiResponse<PassCheckResponse>(res);
}

export async function fetchCreatorRevenue(creatorId: string): Promise<CreatorRevenueSummary> {
  const res = await fetch(`/api/economy/creator/${encodeURIComponent(creatorId)}`);
  return parseApiResponse<CreatorRevenueSummary>(res);
}
