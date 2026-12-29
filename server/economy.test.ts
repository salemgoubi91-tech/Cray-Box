import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateRevenueSplit,
  EconomyError,
  ESCROW_DURATION_MS,
  verifyZeroSum,
  type CatalogAsset,
} from '../src/shared/economySchemas.ts';
import { InMemoryEconomyStore } from './economyStore.ts';

const TEST_CREATOR_ID = 'test_creator_a';
const TEST_GAME_ID = 'test-game-id';
const TEST_GAME_OWNER_ID = 'test_game_owner';

const TEST_CATALOG: CatalogAsset[] = [
  {
    assetId: 'back_jetpack',
    nameAr: 'حقيبة نفاثة اختبارية',
    descriptionAr: 'عنصر اختبار محلي',
    type: 'back_accessory',
    price: 380,
    floorPrice: 100,
    creatorId: TEST_CREATOR_ID,
    creatorName: 'Test Creator',
    gameId: TEST_GAME_ID,
    gameOwnerId: TEST_GAME_OWNER_ID,
    isLimited: false,
    totalSupply: null,
    remainingSupply: null,
    isForSale: true,
    isDefaultOwned: false,
    equipSlot: 'Back',
    presetId: 'jetpack',
    accentHex: '#00a8e8',
  },
  {
    assetId: 'back_star_wings',
    nameAr: 'أجنحة اختبارية',
    descriptionAr: 'عنصر اختبار محلي',
    type: 'back_accessory',
    price: 950,
    floorPrice: 100,
    creatorId: TEST_CREATOR_ID,
    creatorName: 'Test Creator',
    gameId: TEST_GAME_ID,
    gameOwnerId: TEST_GAME_OWNER_ID,
    isLimited: false,
    totalSupply: null,
    remainingSupply: null,
    isForSale: true,
    isDefaultOwned: false,
    equipSlot: 'Back',
    presetId: 'star_wings',
    accentHex: '#f59e0b',
  },
  {
    assetId: 'vip_courtyard_pass',
    nameAr: 'تصريح اختباري',
    descriptionAr: 'عنصر اختبار محلي',
    type: 'game_pass',
    price: 300,
    floorPrice: 100,
    creatorId: TEST_CREATOR_ID,
    creatorName: 'Test Creator',
    gameId: TEST_GAME_ID,
    gameOwnerId: TEST_GAME_OWNER_ID,
    isLimited: false,
    totalSupply: null,
    remainingSupply: null,
    isForSale: true,
    isDefaultOwned: false,
    equipSlot: null,
    presetId: null,
    accentHex: '#22c55e',
  },
  {
    assetId: 'hat_golden_crown',
    nameAr: 'تاج اختباري محدود',
    descriptionAr: 'عنصر اختبار محلي',
    type: 'hat',
    price: 450,
    floorPrice: 100,
    creatorId: TEST_CREATOR_ID,
    creatorName: 'Test Creator',
    gameId: TEST_GAME_ID,
    gameOwnerId: TEST_GAME_OWNER_ID,
    isLimited: true,
    totalSupply: 10,
    remainingSupply: 10,
    isForSale: true,
    isDefaultOwned: false,
    equipSlot: 'Hat',
    presetId: 'golden_crown',
    accentHex: '#eab308',
  },
];

test('revenue splits satisfy zero-sum and exact remainder rounding to platform', () => {
  const oddPrices = [0, 1, 7, 13, 99, 100, 333, 550, 999, 1000, 1250];

  for (const price of oddPrices) {
    // Direct progressive split (30% at floor <=100 up to 70% at >=1000)
    const direct = calculateRevenueSplit({ saleKind: 'direct', price, hasGameOwner: false });
    assert.equal(direct.creator + direct.gameOwner + direct.reseller + direct.platform, price);

    // In-game split (30 / 40 / 30)
    const inGame = calculateRevenueSplit({ saleKind: 'in_game', price, hasGameOwner: true });
    assert.equal(inGame.creator + inGame.gameOwner + inGame.reseller + inGame.platform, price);

    // Limited resale with game owner (50 / 10 / 10 / 30)
    const resaleWithGame = calculateRevenueSplit({
      saleKind: 'limited_resale',
      price,
      hasGameOwner: true,
    });
    assert.equal(
      resaleWithGame.creator +
        resaleWithGame.gameOwner +
        resaleWithGame.reseller +
        resaleWithGame.platform,
      price,
    );

    // Limited resale without game owner (50 / 10 / 0 / 40)
    const resaleNoGame = calculateRevenueSplit({
      saleKind: 'limited_resale',
      price,
      hasGameOwner: false,
    });
    assert.equal(resaleNoGame.gameOwner, 0);
    assert.equal(
      resaleNoGame.creator + resaleNoGame.gameOwner + resaleNoGame.reseller + resaleNoGame.platform,
      price,
    );
  }

  // Exact progressive anchor points
  assert.equal(calculateRevenueSplit({ saleKind: 'direct', price: 100, hasGameOwner: false }).creatorPct, 30);
  assert.equal(calculateRevenueSplit({ saleKind: 'direct', price: 550, hasGameOwner: false }).creatorPct, 50);
  assert.equal(calculateRevenueSplit({ saleKind: 'direct', price: 1000, hasGameOwner: false }).creatorPct, 70);

  // Odd rounding check: 333 with 30/40/30 -> floor(99.9)=99, floor(133.2)=133, platform remainder=101
  const oddInGame = calculateRevenueSplit({ saleKind: 'in_game', price: 333, hasGameOwner: true });
  assert.equal(oddInGame.creator, 99);
  assert.equal(oddInGame.gameOwner, 133);
  assert.equal(oddInGame.platform, 101);
});

test('concurrent double purchase allows exactly one charge on normal and last limited serial', async () => {
  const singleSupplyAsset: CatalogAsset = {
    assetId: 'hat_test_last_one',
    nameAr: 'تاج اختبار أخير',
    descriptionAr: 'نسخة واحدة لاختبار التزامن',
    type: 'hat',
    price: 200,
    floorPrice: 100,
    creatorId: TEST_CREATOR_ID,
    creatorName: 'Test Creator',
    gameId: TEST_GAME_ID,
    gameOwnerId: TEST_GAME_OWNER_ID,
    isLimited: true,
    totalSupply: 1,
    remainingSupply: 1,
    isForSale: true,
    isDefaultOwned: false,
    equipSlot: 'Hat',
    presetId: 'golden_crown',
    accentHex: '#f59e0b',
  };

  const store = new InMemoryEconomyStore({
    starterGrantAmount: 1000,
    seedInitialResale: false,
    initialCatalog: [
      singleSupplyAsset,
      {
        ...singleSupplyAsset,
        assetId: 'hat_test_normal',
        isLimited: false,
        totalSupply: null,
        remainingSupply: null,
      },
    ],
  });

  await store.bootstrapAccount('buyer_a', 'أحمد');
  await store.bootstrapAccount('buyer_b', 'سارة');

  // 1) Same buyer racing to buy the same normal item with distinct idempotency keys
  const normalRace = await Promise.allSettled([
    store.purchaseAsset({
      buyerId: 'buyer_a',
      assetId: 'hat_test_normal',
      idempotencyKey: 'race-normal-1',
      saleKind: 'direct',
    }),
    store.purchaseAsset({
      buyerId: 'buyer_a',
      assetId: 'hat_test_normal',
      idempotencyKey: 'race-normal-2',
      saleKind: 'direct',
    }),
  ]);
  const normalOk = normalRace.filter((r) => r.status === 'fulfilled');
  const normalFail = normalRace.filter((r) => r.status === 'rejected');
  assert.equal(normalOk.length, 1);
  assert.equal(normalFail.length, 1);
  assert.equal((normalFail[0].reason as EconomyError).code, 'ALREADY_OWNED');

  const afterNormal = await store.getAccountSnapshot('buyer_a');
  assert.equal(afterNormal.balances.spendable, 800);

  // 2) Two buyers racing for the last limited serial
  const limitedRace = await Promise.allSettled([
    store.purchaseAsset({
      buyerId: 'buyer_a',
      assetId: 'hat_test_last_one',
      idempotencyKey: 'race-lim-a',
      saleKind: 'in_game',
      gameId: TEST_GAME_ID,
    }),
    store.purchaseAsset({
      buyerId: 'buyer_b',
      assetId: 'hat_test_last_one',
      idempotencyKey: 'race-lim-b',
      saleKind: 'in_game',
      gameId: TEST_GAME_ID,
    }),
  ]);
  const limOk = limitedRace.filter((r) => r.status === 'fulfilled');
  const limFail = limitedRace.filter((r) => r.status === 'rejected');
  assert.equal(limOk.length, 1);
  assert.equal(limFail.length, 1);
  assert.equal((limFail[0].reason as EconomyError).code, 'SOLD_OUT');

  const catalog = await store.getCatalogSnapshot();
  const soldItem = catalog.assets.find((a) => a.assetId === 'hat_test_last_one');
  assert.equal(soldItem?.remainingSupply, 0);
  assert.equal(store.verifyGlobalZeroSum().ok, true);
  assert.equal(store.verifyGlobalZeroSum().sum, 0);
});

test('repeated idempotency key returns identical tx and charges exactly once', async () => {
  const store = new InMemoryEconomyStore({
    starterGrantAmount: 1000,
    seedInitialResale: false,
    initialCatalog: TEST_CATALOG,
  });
  await store.bootstrapAccount('buyer_idem', 'ماجد');

  const first = await store.purchaseAsset({
    buyerId: 'buyer_idem',
    assetId: 'back_jetpack',
    idempotencyKey: 'idem-key-12345',
    saleKind: 'direct',
  });
  const second = await store.purchaseAsset({
    buyerId: 'buyer_idem',
    assetId: 'back_jetpack',
    idempotencyKey: 'idem-key-12345',
    saleKind: 'direct',
  });

  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.equal(second.tx.txId, first.tx.txId);
  assert.equal(second.account.balances.spendable, 1000 - 380);
  assert.equal(verifyZeroSum(first.tx.entries).ok, true);
  assert.equal(store.verifyGlobalZeroSum().ok, true);
});

test('insufficient balance rejects purchase cleanly without negative balance', async () => {
  const store = new InMemoryEconomyStore({
    starterGrantAmount: 100,
    seedInitialResale: false,
    initialCatalog: TEST_CATALOG,
  });
  await store.bootstrapAccount('buyer_low', 'ليلى');

  await assert.rejects(
    () =>
      store.purchaseAsset({
        buyerId: 'buyer_low',
        assetId: 'back_star_wings', // 950 CrayBux
        idempotencyKey: 'low-bal-attempt-1',
        saleKind: 'direct',
      }),
    (err: unknown) => err instanceof EconomyError && err.code === 'INSUFFICIENT_BALANCE',
  );

  const acc = await store.getAccountSnapshot('buyer_low');
  assert.equal(acc.balances.spendable, 100);
  assert.equal(acc.inventory.length, 0);
  assert.equal(store.verifyGlobalZeroSum().ok, true);
});

test('30-day escrow release job is idempotent and safe to run twice', async () => {
  const store = new InMemoryEconomyStore({
    starterGrantAmount: 1200,
    seedInitialResale: false,
    initialCatalog: TEST_CATALOG,
  });
  await store.bootstrapAccount('buyer_escrow', 'طارق');
  const t0 = 1_700_000_000_000;

  const purchase = await store.purchaseAsset({
    buyerId: 'buyer_escrow',
    assetId: 'back_star_wings', // 950 direct -> progressive creator split
    idempotencyKey: 'escrow-test-buy-1',
    saleKind: 'direct',
    nowMs: t0,
  });

  const expectedCreatorShare = purchase.tx.split?.creator ?? 0;
  assert.ok(expectedCreatorShare > 0);

  // Before 30 days: releases nothing
  const earlyRun = await store.releaseDueEscrow(t0 + ESCROW_DURATION_MS - 1000);
  assert.equal(earlyRun.releasedCount, 0);
  assert.equal(earlyRun.releasedAmount, 0);

  const creatorBefore = await store.getCreatorRevenue(TEST_CREATOR_ID);
  assert.equal(creatorBefore.escrowPending, expectedCreatorShare);
  assert.equal(creatorBefore.earned, 0);

  // At 30 days: releases once into earned
  const dueRun1 = await store.releaseDueEscrow(t0 + ESCROW_DURATION_MS);
  assert.equal(dueRun1.releasedCount, 1);
  assert.equal(dueRun1.releasedAmount, expectedCreatorShare);
  assert.equal(dueRun1.globalZeroSum.ok, true);

  // Second execution at the same or later timestamp MUST release 0
  const dueRun2 = await store.releaseDueEscrow(t0 + ESCROW_DURATION_MS + 86_400_000);
  assert.equal(dueRun2.releasedCount, 0);
  assert.equal(dueRun2.releasedAmount, 0);
  assert.equal(dueRun2.globalZeroSum.ok, true);

  const creatorAfter = await store.getCreatorRevenue(TEST_CREATOR_ID);
  assert.equal(creatorAfter.escrowPending, 0);
  assert.equal(creatorAfter.earned, expectedCreatorShare);
});

test('game pass check and limited resale 50/10/10/30 split work accurately', async () => {
  const store = new InMemoryEconomyStore({
    starterGrantAmount: 2000,
    seedInitialResale: false,
    initialCatalog: TEST_CATALOG,
  });
  await store.bootstrapAccount('seller_1', 'ريم');
  await store.bootstrapAccount('buyer_2', 'خالد');

  // Game pass check before and after purchase
  assert.equal(await store.hasGamePass('buyer_2', 'vip_courtyard_pass'), false);
  await store.purchaseAsset({
    buyerId: 'buyer_2',
    assetId: 'vip_courtyard_pass',
    idempotencyKey: 'pass-buy-1',
    saleKind: 'in_game',
    gameId: TEST_GAME_ID,
  });
  assert.equal(await store.hasGamePass('buyer_2', 'vip_courtyard_pass'), true);

  // Limited primary purchase -> resale listing -> secondary buy with game owner
  const primary = await store.purchaseAsset({
    buyerId: 'seller_1',
    assetId: 'hat_golden_crown',
    idempotencyKey: 'crown-primary-1',
    saleKind: 'direct',
  });
  const invId = primary.inventoryItem.inventoryId;
  await store.listLimitedForResale({
    sellerId: 'seller_1',
    inventoryId: invId,
    price: 500,
  });
  const resale = await store.purchaseResale({
    buyerId: 'buyer_2',
    inventoryId: invId,
    idempotencyKey: 'crown-resale-1',
    gameId: TEST_GAME_ID,
  });

  assert.equal(resale.inventoryItem.ownerId, 'buyer_2');
  assert.equal(resale.tx.split?.reseller, 250);
  assert.equal(resale.tx.split?.creator, 50);
  assert.equal(resale.tx.split?.gameOwner, 50);
  assert.equal(resale.tx.split?.platform, 150);
  assert.equal(verifyZeroSum(resale.tx.entries).ok, true);
  assert.equal(store.verifyGlobalZeroSum().ok, true);
});
