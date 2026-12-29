import crypto from 'node:crypto';
import {
  calculateRevenueSplit,
  ECONOMY_CURRENCY,
  EconomyError,
  ESCROW_DURATION_MS,
  STARTER_GRANT_AMOUNT,
  SYSTEM_GRANTS_ID,
  SYSTEM_PLATFORM_ID,
  verifyZeroSum,
  type AccountBalances,
  type AccountSnapshot,
  type CatalogAsset,
  type CreatorRevenueSummary,
  type EscrowItem,
  type InventoryItem,
  type LedgerBucket,
  type LedgerEntry,
  type LedgerTx,
  type SaleKind,
} from '../src/shared/economySchemas.ts';
import {
  buildInitialCatalog,
  CREATOR_NADIA_ID,
  CREATOR_OMAR_ID,
  DEFAULT_ECONOMY_GAME_ID,
} from './catalogSeed.ts';

export interface PurchaseResult {
  replayed: boolean;
  tx: LedgerTx;
  inventoryItem: InventoryItem;
  account: AccountSnapshot;
}

export interface EscrowReleaseResult {
  checkedAtMs: number;
  releasedCount: number;
  releasedAmount: number;
  txIds: string[];
  globalZeroSum: { ok: boolean; sum: number };
}

export interface CatalogSnapshot {
  assets: CatalogAsset[];
  resaleListings: InventoryItem[];
  ownedAssetIds: string[];
  activeGamePasses: string[];
}

export interface IEconomyStore {
  bootstrapAccount(uid: string, displayName?: string): Promise<AccountSnapshot>;
  getCatalogSnapshot(uid?: string): Promise<CatalogSnapshot>;
  purchaseAsset(params: {
    buyerId: string;
    buyerName?: string;
    assetId: string;
    idempotencyKey: string;
    saleKind: 'direct' | 'in_game';
    gameId?: string | null;
    nowMs?: number;
  }): Promise<PurchaseResult>;
  listLimitedForResale(params: {
    sellerId: string;
    inventoryId: string;
    price: number;
  }): Promise<InventoryItem>;
  purchaseResale(params: {
    buyerId: string;
    buyerName?: string;
    inventoryId: string;
    idempotencyKey: string;
    gameId?: string | null;
    nowMs?: number;
  }): Promise<PurchaseResult>;
  releaseDueEscrow(nowMs?: number): Promise<EscrowReleaseResult>;
  hasGamePass(uid: string, passId: string): Promise<boolean>;
  getAccountSnapshot(uid: string): Promise<AccountSnapshot>;
  getCreatorRevenue(creatorId: string): Promise<CreatorRevenueSummary>;
  verifyGlobalZeroSum(): { ok: boolean; sum: number };
  ownsAsset(uid: string, assetId: string): Promise<boolean>;
  getAsset(assetId: string): Promise<CatalogAsset | null>;
}

interface InternalAccount {
  uid: string;
  displayName: string;
  spendable: number;
  escrowPending: number;
  earned: number;
  platformFee: number;
  systemIssuance: number;
}

export interface EconomyStoreOptions {
  starterGrantAmount?: number;
  seedInitialResale?: boolean;
  initialCatalog?: CatalogAsset[];
}

/**
 * Single-instance authoritative double-entry ledger behind IEconomyStore.
 * Ready to be swapped for FirestoreAdminEconomyStore once firebase-admin IAM is enabled.
 */
export class InMemoryEconomyStore implements IEconomyStore {
  private readonly starterGrantAmount: number;
  private readonly catalog = new Map<string, CatalogAsset>();
  private readonly limitedSerialCounter = new Map<string, number>();
  private readonly accounts = new Map<string, InternalAccount>();
  private readonly inventory = new Map<string, InventoryItem>();
  private readonly ledgerTxs: LedgerTx[] = [];
  private readonly txByIdempotency = new Map<string, LedgerTx>();
  private readonly escrowItems: EscrowItem[] = [];
  private readonly escrowById = new Map<string, EscrowItem>();
  private readonly gamePassesByUser = new Map<string, Set<string>>();
  private mutexTail: Promise<void> = Promise.resolve();

  constructor(options: EconomyStoreOptions = {}) {
    this.starterGrantAmount = options.starterGrantAmount ?? STARTER_GRANT_AMOUNT;
    const seedAssets = options.initialCatalog ?? buildInitialCatalog();
    for (const asset of seedAssets) {
      this.catalog.set(asset.assetId, structuredClone(asset));
      if (asset.isLimited) {
        this.limitedSerialCounter.set(asset.assetId, 0);
      }
    }

    this.ensureAccount(SYSTEM_GRANTS_ID, 'مخزن المنح الافتراضية');
    this.ensureAccount(SYSTEM_PLATFORM_ID, 'خزينة المنصة');

    if (options.seedInitialResale !== false) {
      this.seedShowcaseResaleListing();
    }
  }

  private withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.mutexTail;
    this.mutexTail = prev.then(() => next);
    return prev.then(async () => {
      try {
        return await fn();
      } finally {
        release();
      }
    });
  }

  private ensureAccount(uid: string, displayName?: string): InternalAccount {
    let acc = this.accounts.get(uid);
    if (!acc) {
      acc = {
        uid,
        displayName: displayName?.trim() || uid,
        spendable: 0,
        escrowPending: 0,
        earned: 0,
        platformFee: 0,
        systemIssuance: 0,
      };
      this.accounts.set(uid, acc);
    } else if (displayName?.trim() && acc.displayName === acc.uid) {
      acc.displayName = displayName.trim();
    }
    return acc;
  }

  private getBucketValue(acc: InternalAccount, bucket: LedgerBucket): number {
    switch (bucket) {
      case 'spendable':
        return acc.spendable;
      case 'escrow_pending':
        return acc.escrowPending;
      case 'earned':
        return acc.earned;
      case 'platform_fee':
        return acc.platformFee;
      case 'system_issuance':
        return acc.systemIssuance;
    }
  }

  private setBucketValue(acc: InternalAccount, bucket: LedgerBucket, value: number): void {
    switch (bucket) {
      case 'spendable':
        acc.spendable = value;
        break;
      case 'escrow_pending':
        acc.escrowPending = value;
        break;
      case 'earned':
        acc.earned = value;
        break;
      case 'platform_fee':
        acc.platformFee = value;
        break;
      case 'system_issuance':
        acc.systemIssuance = value;
        break;
    }
  }

  /**
   * Validates zero-sum and non-negative balance invariants BEFORE mutating any account.
   */
  private applyBalancedEntries(entries: LedgerEntry[]): void {
    const sumCheck = verifyZeroSum(entries);
    if (!sumCheck.ok) {
      throw new EconomyError(
        'INVALID_STATE',
        `فشل قيد المحاسبة المزدوج: المجموع لا يساوي صفراً (${sumCheck.sum}).`,
        500,
      );
    }

    // Aggregate per (account, bucket) to validate net delta atomically
    const netDeltas = new Map<string, { accountId: string; bucket: LedgerBucket; delta: number }>();
    for (const entry of entries) {
      const key = `${entry.accountId}::${entry.bucket}`;
      const existing = netDeltas.get(key);
      if (existing) {
        existing.delta += entry.delta;
      } else {
        netDeltas.set(key, { ...entry });
      }
    }

    for (const item of netDeltas.values()) {
      const acc = this.ensureAccount(item.accountId);
      const nextVal = this.getBucketValue(acc, item.bucket) + item.delta;
      if (item.bucket !== 'system_issuance' && nextVal < 0) {
        throw new EconomyError(
          'INSUFFICIENT_BALANCE',
          'الرصيد غير كافٍ لإتمام هذه العملية.',
          409,
        );
      }
    }

    // Commit phase
    for (const item of netDeltas.values()) {
      const acc = this.ensureAccount(item.accountId);
      const nextVal = this.getBucketValue(acc, item.bucket) + item.delta;
      this.setBucketValue(acc, item.bucket, nextVal);
    }
  }

  private commitTx(tx: LedgerTx): LedgerTx {
    this.applyBalancedEntries(tx.entries);
    this.ledgerTxs.push(tx);
    this.txByIdempotency.set(tx.idempotencyKey, tx);
    return tx;
  }

  private seedShowcaseResaleListing(): void {
    const crown = this.catalog.get('hat_golden_crown');
    if (crown && crown.isLimited && crown.remainingSupply !== null && crown.remainingSupply > 1) {
      const nowMs = Date.now();
      const serial = 1;
      this.limitedSerialCounter.set(crown.assetId, serial);
      crown.remainingSupply -= 1;

      const invId = `${crown.assetId}_${serial}`;
      const omar = this.ensureAccount(CREATOR_OMAR_ID, 'عمر · ورشة البكسل');
      this.commitTx({
        txId: `tx_seed_${crypto.randomBytes(6).toString('hex')}`,
        idempotencyKey: 'seed:resale:crown:1',
        kind: 'starter_grant',
        saleKind: null,
        assetId: crown.assetId,
        inventoryId: invId,
        actorId: omar.uid,
        price: 0,
        createdAtMs: nowMs,
        escrowReleaseAtMs: null,
        split: null,
        entries: [
          { accountId: SYSTEM_GRANTS_ID, bucket: 'system_issuance', delta: -650 },
          { accountId: omar.uid, bucket: 'spendable', delta: 650 },
        ],
      });

      this.inventory.set(invId, {
        inventoryId: invId,
        ownerId: omar.uid,
        ownerName: omar.displayName,
        assetId: crown.assetId,
        serialNumber: serial,
        acquiredAtMs: nowMs,
        acquiredPrice: crown.price,
        forSalePrice: 720,
        forSaleGameId: DEFAULT_ECONOMY_GAME_ID,
      });

      // Also ensure Nadia exists cleanly for creator revenue dashboard browsing
      this.ensureAccount(CREATOR_NADIA_ID, 'نادية · استوديو الأفق');
    }
  }

  private buildAccountSnapshotInternal(uid: string): AccountSnapshot {
    const acc = this.ensureAccount(uid);
    const balances: AccountBalances = {
      spendable: acc.spendable,
      escrowPending: acc.escrowPending,
      earned: acc.earned,
      platformFee: acc.platformFee,
    };

    const owned: InventoryItem[] = [];
    for (const item of this.inventory.values()) {
      if (item.ownerId === uid) {
        owned.push(structuredClone(item));
      }
    }

    const passes = Array.from(this.gamePassesByUser.get(uid) ?? []);
    const recentTxs = this.ledgerTxs
      .filter((tx) => tx.actorId === uid || tx.entries.some((e) => e.accountId === uid))
      .slice(-40)
      .reverse()
      .map((tx) => structuredClone(tx));

    return {
      uid: acc.uid,
      displayName: acc.displayName,
      currency: ECONOMY_CURRENCY,
      balances,
      inventory: owned,
      gamePasses: passes,
      recentTxs,
      globalZeroSum: this.verifyGlobalZeroSum(),
    };
  }

  private grantStarterIfNeeded(uid: string, displayName?: string, nowMs = Date.now()): void {
    const acc = this.ensureAccount(uid, displayName);
    const idempotencyKey = `grant:starter:${uid}`;
    if (this.txByIdempotency.has(idempotencyKey)) return;
    if (this.starterGrantAmount <= 0) return;

    this.commitTx({
      txId: `tx_${crypto.randomBytes(8).toString('hex')}`,
      idempotencyKey,
      kind: 'starter_grant',
      saleKind: null,
      assetId: null,
      inventoryId: null,
      actorId: acc.uid,
      price: this.starterGrantAmount,
      createdAtMs: nowMs,
      escrowReleaseAtMs: null,
      split: null,
      entries: [
        {
          accountId: SYSTEM_GRANTS_ID,
          bucket: 'system_issuance',
          delta: -this.starterGrantAmount,
        },
        {
          accountId: acc.uid,
          bucket: 'spendable',
          delta: this.starterGrantAmount,
        },
      ],
    });
  }

  async bootstrapAccount(uid: string, displayName?: string): Promise<AccountSnapshot> {
    return this.withLock(() => {
      this.grantStarterIfNeeded(uid, displayName);
      return this.buildAccountSnapshotInternal(uid);
    });
  }

  async getCatalogSnapshot(uid?: string): Promise<CatalogSnapshot> {
    return this.withLock(() => {
      const assets = Array.from(this.catalog.values()).map((a) => structuredClone(a));
      const resaleListings: InventoryItem[] = [];
      const ownedAssetIds = new Set<string>();

      for (const item of this.inventory.values()) {
        if (item.forSalePrice !== null) {
          resaleListings.push(structuredClone(item));
        }
        if (uid && item.ownerId === uid) {
          ownedAssetIds.add(item.assetId);
        }
      }

      if (uid) {
        for (const asset of this.catalog.values()) {
          if (asset.isDefaultOwned) ownedAssetIds.add(asset.assetId);
        }
      }

      const activeGamePasses = uid ? Array.from(this.gamePassesByUser.get(uid) ?? []) : [];

      return {
        assets,
        resaleListings,
        ownedAssetIds: Array.from(ownedAssetIds),
        activeGamePasses,
      };
    });
  }

  async purchaseAsset(params: {
    buyerId: string;
    buyerName?: string;
    assetId: string;
    idempotencyKey: string;
    saleKind: 'direct' | 'in_game';
    gameId?: string | null;
    nowMs?: number;
  }): Promise<PurchaseResult> {
    return this.withLock(() => {
      const nowMs = params.nowMs ?? Date.now();
      const existingTx = this.txByIdempotency.get(params.idempotencyKey);
      if (existingTx) {
        if (existingTx.actorId !== params.buyerId || existingTx.assetId !== params.assetId) {
          throw new EconomyError(
            'IDEMPOTENCY_CONFLICT',
            'مفتاح منع التكرار مستخدم مسبقاً لعملية مختلفة.',
            409,
          );
        }
        const inv = existingTx.inventoryId ? this.inventory.get(existingTx.inventoryId) : null;
        return {
          replayed: true,
          tx: structuredClone(existingTx),
          inventoryItem: inv
            ? structuredClone(inv)
            : {
                inventoryId: existingTx.inventoryId ?? `${params.buyerId}_${params.assetId}`,
                ownerId: params.buyerId,
                ownerName: this.ensureAccount(params.buyerId).displayName,
                assetId: params.assetId,
                serialNumber: null,
                acquiredAtMs: existingTx.createdAtMs,
                acquiredPrice: existingTx.price,
                forSalePrice: null,
                forSaleGameId: null,
              },
          account: this.buildAccountSnapshotInternal(params.buyerId),
        };
      }

      const asset = this.catalog.get(params.assetId);
      if (!asset) {
        throw new EconomyError('NOT_FOUND', 'العنصر غير موجود في المتجر.', 404);
      }
      if (!asset.isForSale || asset.isDefaultOwned) {
        throw new EconomyError('NOT_FOR_SALE', 'هذا العنصر غير معروض للبيع حالياً.', 400);
      }

      const buyer = this.ensureAccount(params.buyerId, params.buyerName);

      if (!asset.isLimited && asset.type !== 'dev_product') {
        const normalInvId = `${buyer.uid}_${asset.assetId}`;
        if (this.inventory.has(normalInvId)) {
          throw new EconomyError('ALREADY_OWNED', 'تمتلك هذا العنصر بالفعل في حقيبتك.', 409);
        }
      }

      if (asset.isLimited && (asset.remainingSupply ?? 0) <= 0) {
        throw new EconomyError('SOLD_OUT', 'نفدت الكمية المحدودة من هذا العنصر.', 409);
      }

      const effectiveSaleKind: SaleKind =
        params.saleKind === 'in_game' && params.gameId && asset.gameOwnerId
          ? 'in_game'
          : 'direct';

      const split = calculateRevenueSplit({
        saleKind: effectiveSaleKind,
        price: asset.price,
        hasGameOwner: Boolean(asset.gameOwnerId && effectiveSaleKind === 'in_game'),
        floorPrice: asset.floorPrice,
      });

      const txId = `tx_${crypto.randomBytes(8).toString('hex')}`;
      const escrowReleaseAtMs = nowMs + ESCROW_DURATION_MS;
      const entries: LedgerEntry[] = [];

      if (split.price > 0) {
        entries.push({ accountId: buyer.uid, bucket: 'spendable', delta: -split.price });
      }
      if (split.creator > 0) {
        entries.push({ accountId: asset.creatorId, bucket: 'escrow_pending', delta: split.creator });
      }
      if (split.gameOwner > 0 && asset.gameOwnerId) {
        entries.push({
          accountId: asset.gameOwnerId,
          bucket: 'escrow_pending',
          delta: split.gameOwner,
        });
      }
      if (split.platform > 0) {
        entries.push({
          accountId: SYSTEM_PLATFORM_ID,
          bucket: 'platform_fee',
          delta: split.platform,
        });
      }

      // Guarantee at least 2 entries for free items edge cases
      if (entries.length === 0) {
        entries.push(
          { accountId: buyer.uid, bucket: 'spendable', delta: 0 },
          { accountId: SYSTEM_PLATFORM_ID, bucket: 'platform_fee', delta: 0 },
        );
      }

      const serialNumber = asset.isLimited
        ? (this.limitedSerialCounter.get(asset.assetId) ?? 0) + 1
        : null;
      const inventoryId = asset.isLimited
        ? `${asset.assetId}_${serialNumber}`
        : asset.type === 'dev_product'
          ? `${buyer.uid}_${asset.assetId}_${crypto.randomBytes(4).toString('hex')}`
          : `${buyer.uid}_${asset.assetId}`;

      // Validate balance + zero-sum and commit entries atomically BEFORE mutating stock/inventory
      const committedTx = this.commitTx({
        txId,
        idempotencyKey: params.idempotencyKey,
        kind: 'primary_purchase',
        saleKind: effectiveSaleKind,
        assetId: asset.assetId,
        inventoryId,
        actorId: buyer.uid,
        price: split.price,
        createdAtMs: nowMs,
        escrowReleaseAtMs,
        split,
        entries,
      });

      if (asset.isLimited && serialNumber !== null && asset.remainingSupply !== null) {
        this.limitedSerialCounter.set(asset.assetId, serialNumber);
        asset.remainingSupply -= 1;
      }

      const invItem: InventoryItem = {
        inventoryId,
        ownerId: buyer.uid,
        ownerName: buyer.displayName,
        assetId: asset.assetId,
        serialNumber,
        acquiredAtMs: nowMs,
        acquiredPrice: split.price,
        forSalePrice: null,
        forSaleGameId: null,
      };
      this.inventory.set(inventoryId, invItem);

      if (asset.type === 'game_pass') {
        let passes = this.gamePassesByUser.get(buyer.uid);
        if (!passes) {
          passes = new Set<string>();
          this.gamePassesByUser.set(buyer.uid, passes);
        }
        passes.add(asset.assetId);
      }

      // Record 30-day escrow holds
      if (split.creator > 0) {
        this.registerEscrowHold({
          txId,
          recipientId: asset.creatorId,
          role: 'creator',
          amount: split.creator,
          createdAtMs: nowMs,
          releaseAtMs: escrowReleaseAtMs,
        });
      }
      if (split.gameOwner > 0 && asset.gameOwnerId) {
        this.registerEscrowHold({
          txId,
          recipientId: asset.gameOwnerId,
          role: 'game_owner',
          amount: split.gameOwner,
          createdAtMs: nowMs,
          releaseAtMs: escrowReleaseAtMs,
        });
      }

      return {
        replayed: false,
        tx: structuredClone(committedTx),
        inventoryItem: structuredClone(invItem),
        account: this.buildAccountSnapshotInternal(buyer.uid),
      };
    });
  }

  async listLimitedForResale(params: {
    sellerId: string;
    inventoryId: string;
    price: number;
  }): Promise<InventoryItem> {
    return this.withLock(() => {
      const inv = this.inventory.get(params.inventoryId);
      if (!inv) {
        throw new EconomyError('NOT_FOUND', 'العنصر غير موجود في الحقيبة.', 404);
      }
      if (inv.ownerId !== params.sellerId) {
        throw new EconomyError('NOT_OWNER', 'لا يمكنك عرض عنصر لا تمتلكه.', 403);
      }
      const asset = this.catalog.get(inv.assetId);
      if (!asset || !asset.isLimited) {
        throw new EconomyError('NOT_LIMITED', 'إعادة البيع متاحة للعناصر المحدودة فقط.', 400);
      }
      inv.forSalePrice = Math.floor(params.price);
      inv.forSaleGameId = asset.gameId;
      return structuredClone(inv);
    });
  }

  async purchaseResale(params: {
    buyerId: string;
    buyerName?: string;
    inventoryId: string;
    idempotencyKey: string;
    gameId?: string | null;
    nowMs?: number;
  }): Promise<PurchaseResult> {
    return this.withLock(() => {
      const nowMs = params.nowMs ?? Date.now();
      const existingTx = this.txByIdempotency.get(params.idempotencyKey);
      if (existingTx) {
        const inv = existingTx.inventoryId ? this.inventory.get(existingTx.inventoryId) : null;
        if (!inv) {
          throw new EconomyError('NOT_FOUND', 'سجل إعادة البيع غير موجود.', 404);
        }
        return {
          replayed: true,
          tx: structuredClone(existingTx),
          inventoryItem: structuredClone(inv),
          account: this.buildAccountSnapshotInternal(params.buyerId),
        };
      }

      const inv = this.inventory.get(params.inventoryId);
      if (!inv) {
        throw new EconomyError('NOT_FOUND', 'النسخة المحدودة غير موجودة.', 404);
      }
      if (inv.forSalePrice === null) {
        throw new EconomyError('NOT_FOR_SALE', 'هذه النسخة ليست معروضة لإعادة البيع حالياً.', 409);
      }
      if (inv.ownerId === params.buyerId) {
        throw new EconomyError('SELF_PURCHASE', 'لا يمكنك شراء نسخة تمتلكها بالفعل.', 400);
      }

      const asset = this.catalog.get(inv.assetId);
      if (!asset || !asset.isLimited) {
        throw new EconomyError('NOT_LIMITED', 'هذا العنصر غير مؤهل لإعادة البيع.', 400);
      }

      const buyer = this.ensureAccount(params.buyerId, params.buyerName);
      const sellerId = inv.ownerId;
      const hasGameOwner = Boolean(params.gameId && asset.gameOwnerId);

      const split = calculateRevenueSplit({
        saleKind: 'limited_resale',
        price: inv.forSalePrice,
        hasGameOwner,
        floorPrice: asset.floorPrice,
      });

      const txId = `tx_${crypto.randomBytes(8).toString('hex')}`;
      const escrowReleaseAtMs = nowMs + ESCROW_DURATION_MS;
      const entries: LedgerEntry[] = [
        { accountId: buyer.uid, bucket: 'spendable', delta: -split.price },
      ];
      if (split.reseller > 0) {
        entries.push({ accountId: sellerId, bucket: 'escrow_pending', delta: split.reseller });
      }
      if (split.creator > 0) {
        entries.push({ accountId: asset.creatorId, bucket: 'escrow_pending', delta: split.creator });
      }
      if (split.gameOwner > 0 && asset.gameOwnerId) {
        entries.push({
          accountId: asset.gameOwnerId,
          bucket: 'escrow_pending',
          delta: split.gameOwner,
        });
      }
      if (split.platform > 0) {
        entries.push({
          accountId: SYSTEM_PLATFORM_ID,
          bucket: 'platform_fee',
          delta: split.platform,
        });
      }

      const committedTx = this.commitTx({
        txId,
        idempotencyKey: params.idempotencyKey,
        kind: 'limited_resale',
        saleKind: 'limited_resale',
        assetId: asset.assetId,
        inventoryId: inv.inventoryId,
        actorId: buyer.uid,
        price: split.price,
        createdAtMs: nowMs,
        escrowReleaseAtMs,
        split,
        entries,
      });

      inv.ownerId = buyer.uid;
      inv.ownerName = buyer.displayName;
      inv.acquiredAtMs = nowMs;
      inv.acquiredPrice = split.price;
      inv.forSalePrice = null;
      inv.forSaleGameId = null;

      if (split.reseller > 0) {
        this.registerEscrowHold({
          txId,
          recipientId: sellerId,
          role: 'reseller',
          amount: split.reseller,
          createdAtMs: nowMs,
          releaseAtMs: escrowReleaseAtMs,
        });
      }
      if (split.creator > 0) {
        this.registerEscrowHold({
          txId,
          recipientId: asset.creatorId,
          role: 'creator',
          amount: split.creator,
          createdAtMs: nowMs,
          releaseAtMs: escrowReleaseAtMs,
        });
      }
      if (split.gameOwner > 0 && asset.gameOwnerId) {
        this.registerEscrowHold({
          txId,
          recipientId: asset.gameOwnerId,
          role: 'game_owner',
          amount: split.gameOwner,
          createdAtMs: nowMs,
          releaseAtMs: escrowReleaseAtMs,
        });
      }

      return {
        replayed: false,
        tx: structuredClone(committedTx),
        inventoryItem: structuredClone(inv),
        account: this.buildAccountSnapshotInternal(buyer.uid),
      };
    });
  }

  private registerEscrowHold(params: {
    txId: string;
    recipientId: string;
    role: 'creator' | 'game_owner' | 'reseller';
    amount: number;
    createdAtMs: number;
    releaseAtMs: number;
  }): void {
    const escrowId = `escrow_${params.txId}_${params.role}_${params.recipientId}`;
    if (this.escrowById.has(escrowId)) return;
    const item: EscrowItem = {
      escrowId,
      txId: params.txId,
      recipientId: params.recipientId,
      role: params.role,
      amount: params.amount,
      createdAtMs: params.createdAtMs,
      releaseAtMs: params.releaseAtMs,
      released: false,
      releasedAtMs: null,
      releaseTxId: null,
    };
    this.escrowItems.push(item);
    this.escrowById.set(escrowId, item);
  }

  /**
   * Idempotent 30-day escrow release job. Strictly safe to run twice.
   */
  async releaseDueEscrow(nowMs = Date.now()): Promise<EscrowReleaseResult> {
    return this.withLock(() => {
      let releasedCount = 0;
      let releasedAmount = 0;
      const txIds: string[] = [];

      for (const hold of this.escrowItems) {
        if (hold.released) continue;
        if (hold.releaseAtMs > nowMs) continue;

        const idempotencyKey = `escrow:release:${hold.escrowId}`;
        if (this.txByIdempotency.has(idempotencyKey)) {
          hold.released = true;
          continue;
        }

        const txId = `tx_rel_${crypto.randomBytes(6).toString('hex')}`;
        this.commitTx({
          txId,
          idempotencyKey,
          kind: 'escrow_release',
          saleKind: null,
          assetId: null,
          inventoryId: null,
          actorId: hold.recipientId,
          price: hold.amount,
          createdAtMs: nowMs,
          escrowReleaseAtMs: null,
          split: null,
          entries: [
            { accountId: hold.recipientId, bucket: 'escrow_pending', delta: -hold.amount },
            { accountId: hold.recipientId, bucket: 'earned', delta: hold.amount },
          ],
        });

        hold.released = true;
        hold.releasedAtMs = nowMs;
        hold.releaseTxId = txId;
        releasedCount += 1;
        releasedAmount += hold.amount;
        txIds.push(txId);
      }

      return {
        checkedAtMs: nowMs,
        releasedCount,
        releasedAmount,
        txIds,
        globalZeroSum: this.verifyGlobalZeroSum(),
      };
    });
  }

  async hasGamePass(uid: string, passId: string): Promise<boolean> {
    return this.withLock(() => {
      return this.gamePassesByUser.get(uid)?.has(passId) ?? false;
    });
  }

  async ownsAsset(uid: string, assetId: string): Promise<boolean> {
    return this.withLock(() => {
      const asset = this.catalog.get(assetId);
      if (asset?.isDefaultOwned) return true;
      for (const inv of this.inventory.values()) {
        if (inv.ownerId === uid && inv.assetId === assetId) return true;
      }
      return false;
    });
  }

  async getAsset(assetId: string): Promise<CatalogAsset | null> {
    return this.withLock(() => {
      const asset = this.catalog.get(assetId);
      return asset ? structuredClone(asset) : null;
    });
  }

  async getAccountSnapshot(uid: string): Promise<AccountSnapshot> {
    return this.withLock(() => this.buildAccountSnapshotInternal(uid));
  }

  async getCreatorRevenue(creatorId: string): Promise<CreatorRevenueSummary> {
    return this.withLock(() => {
      const acc = this.ensureAccount(creatorId);
      let salesCount = 0;
      let grossSales = 0;
      let platformFees = 0;
      const byKind = { direct: 0, inGame: 0, limitedResale: 0 };
      const recentTxs: LedgerTx[] = [];

      for (const tx of this.ledgerTxs) {
        const involvesCreator = tx.entries.some((e) => e.accountId === creatorId);
        if (!involvesCreator) continue;
        recentTxs.push(structuredClone(tx));

        if (tx.kind === 'primary_purchase' || tx.kind === 'limited_resale') {
          const share = tx.entries
            .filter((e) => e.accountId === creatorId && e.delta > 0)
            .reduce((sum, e) => sum + e.delta, 0);
          if (share > 0) {
            salesCount += 1;
            grossSales += tx.price;
            platformFees += tx.split?.platform ?? 0;
            if (tx.saleKind === 'direct') byKind.direct += share;
            else if (tx.saleKind === 'in_game') byKind.inGame += share;
            else if (tx.saleKind === 'limited_resale') byKind.limitedResale += share;
          }
        }
      }

      const upcomingEscrow = this.escrowItems
        .filter((e) => e.recipientId === creatorId)
        .slice(-20)
        .reverse()
        .map((e) => structuredClone(e));

      return {
        creatorId,
        salesCount,
        grossSales,
        escrowPending: acc.escrowPending,
        earned: acc.earned,
        platformFees,
        byKind,
        upcomingEscrow,
        recentTxs: recentTxs.slice(-25).reverse(),
      };
    });
  }

  verifyGlobalZeroSum(): { ok: boolean; sum: number } {
    let sum = 0;
    for (const tx of this.ledgerTxs) {
      for (const e of tx.entries) {
        sum += e.delta;
      }
    }
    return { ok: sum === 0, sum };
  }
}
