import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlaceDocument } from '../src/scene-format/schema.ts';
import {
  HistoryStack,
  LatencyQueue,
  buildTerrainStampNodes,
  createStarterStudioPlace,
  sanitizeAndStripPlaceDocument,
} from '../src/shared/studioSchemas.ts';
import { HubRegistry } from './hubPlaces.ts';
import { InMemoryStudioStore, StudioError } from './studioStore.ts';

test('sanitizeAndStripPlaceDocument strips unauthorized properties and validates schema', () => {
  const starter = createStarterStudioPlace('a1b2c3d4', 'Sanitize Test', 'اختبار التنقية');
  const dirty = JSON.parse(JSON.stringify(starter)) as Record<string, unknown> & {
    nodes: Array<Record<string, unknown>>;
    environment: Record<string, unknown>;
  };
  dirty.isAdmin = true;
  dirty.environment.secretOverride = 999;
  dirty.nodes[0].forgedScriptPerm = 'root_shell';
  dirty.nodes[7].godMode = true;

  const res = sanitizeAndStripPlaceDocument(dirty);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.strippedCount, 4);
  assert.ok(!res.canonicalJson.includes('forgedScriptPerm'));
  assert.ok(!res.canonicalJson.includes('godMode'));
  assert.ok(!res.canonicalJson.includes('secretOverride'));
  assert.ok(!res.canonicalJson.includes('isAdmin'));
});

test('sanitizeAndStripPlaceDocument rejects invalid classes and scenes without active spawns', () => {
  const starter = createStarterStudioPlace('11223344', 'No Spawn', 'بدون نقطة ظهور');
  const badClass = JSON.parse(JSON.stringify(starter)) as {
    nodes: Array<Record<string, unknown>>;
  };
  badClass.nodes.push({
    id: '11223344-1000-4000-8000-abcdef123456',
    className: 'SystemShell',
    name: 'EvilNode',
    parentId: starter.rootId,
  });
  const classRes = sanitizeAndStripPlaceDocument(badClass);
  assert.equal(classRes.ok, false);
  if (!classRes.ok) {
    assert.equal(classRes.code, 'INVALID_CLASS');
  }

  const noSpawn = JSON.parse(JSON.stringify(starter)) as {
    nodes: Array<Record<string, unknown>>;
  };
  noSpawn.nodes = noSpawn.nodes.filter((n) => n.className !== 'SpawnLocation');
  const spawnRes = sanitizeAndStripPlaceDocument(noSpawn);
  assert.equal(spawnRes.ok, false);
  if (!spawnRes.ok) {
    assert.equal(spawnRes.code, 'MISSING_SPAWN');
  }
});

test('HistoryStack supports push, undo, redo, and truncates future after new push', () => {
  const stack = new HistoryStack<number>(10, 5);
  assert.equal(stack.canUndo(), false);
  stack.push(20);
  stack.push(30);
  assert.equal(stack.current(), 30);
  assert.equal(stack.undo(), 20);
  assert.equal(stack.canRedo(), true);
  assert.equal(stack.redo(), 30);
  assert.equal(stack.undo(), 20);
  stack.push(42);
  assert.equal(stack.canRedo(), false);
  assert.equal(stack.current(), 42);
});

test('LatencyQueue delays delivery deterministically by configured latencyMs', () => {
  const q = new LatencyQueue<string>();
  q.schedule('move_1', 150, 1000);
  q.schedule('jump_2', 300, 1050);

  assert.deepEqual(q.flushReady(1140), []);
  assert.equal(q.pendingCount(), 2);

  assert.deepEqual(q.flushReady(1150), ['move_1']);
  assert.equal(q.pendingCount(), 1);
  assert.equal(q.flushedCount(), 1);

  assert.deepEqual(q.flushReady(1350), ['jump_2']);
  assert.equal(q.pendingCount(), 0);
  assert.equal(q.flushedCount(), 2);
});

test('InMemoryStudioStore enforces owner-only edit/publish and produces immutable version snapshots', () => {
  const hub = new HubRegistry();
  const studio = new InMemoryStudioStore(hub);

  const created = studio.createPlace({
    ownerId: 'creator_alice',
    ownerName: 'أليس',
    titleAr: 'عالم أليس الأول',
    titleEn: 'Alice World',
    genre: 'obby',
    maxPlayers: 18,
    visibility: 'public',
    accentHex: '#38bdf8',
  });

  // Non-owner cannot read, edit, or publish
  assert.throws(
    () => studio.getBundle(created.meta.placeId, 'hacker_bob'),
    (err: unknown) => err instanceof StudioError && err.httpStatus === 403,
  );
  assert.throws(
    () =>
      studio.saveDraft(created.meta.placeId, {
        ownerId: 'hacker_bob',
        rawDocument: created.draft,
      }),
    (err: unknown) => err instanceof StudioError && err.httpStatus === 403,
  );
  assert.throws(
    () =>
      studio.publishPlace(created.meta.placeId, {
        ownerId: 'hacker_bob',
        changelogAr: 'محاولة غير مصرحة',
        rawDocument: created.draft,
      }),
    (err: unknown) => err instanceof StudioError && err.httpStatus === 403,
  );

  // Owner publishes v1 with injected property that must be stripped
  const dirtyDraft = JSON.parse(JSON.stringify(created.draft)) as Record<string, unknown>;
  dirtyDraft.illegalFlag = 'bypass';
  const v1 = studio.publishPlace(created.meta.placeId, {
    ownerId: 'creator_alice',
    changelogAr: 'الإصدار الأول',
    rawDocument: dirtyDraft,
  });
  assert.equal(v1.version.versionNumber, 1);
  assert.equal(v1.version.strippedPropertiesCount, 1);
  assert.equal(hub.hasGame(v1.listing.id), true);

  const v1JsonBeforeMutatingDraft = studio.getPublishedVersionPayload(created.meta.placeId, 1);
  assert.ok(v1JsonBeforeMutatingDraft && !v1JsonBeforeMutatingDraft.includes('illegalFlag'));

  // Owner mutates draft and publishes v2 — v1 immutable snapshot must stay untouched
  const v2Draft = JSON.parse(JSON.stringify(created.draft)) as PlaceDocument;
  v2Draft.name = 'Alice World Updated';
  const v2 = studio.publishPlace(created.meta.placeId, {
    ownerId: 'creator_alice',
    changelogAr: 'الإصدار الثاني',
    rawDocument: v2Draft,
  });
  assert.equal(v2.version.versionNumber, 2);
  assert.notEqual(v1.version.sha256, v2.version.sha256);
  assert.equal(studio.getPublishedVersionPayload(created.meta.placeId, 1), v1JsonBeforeMutatingDraft);
});

test('buildTerrainStampNodes generates valid Part nodes for every terrain brush', () => {
  const parentId = '11111111-1000-4000-8000-000000000001';
  const brushes = ['meadow_hill', 'sand_dune', 'stone_mesa', 'water_pond', 'brick_path'] as const;
  for (const brush of brushes) {
    const parts = buildTerrainStampNodes(brush, parentId, 4, 0, -6);
    assert.ok(parts.length >= 2);
    for (const p of parts) {
      assert.equal(p.className, 'Part');
      assert.equal(p.parentId, parentId);
    }
  }
});
