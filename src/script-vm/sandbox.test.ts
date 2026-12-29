import test from 'node:test';
import assert from 'node:assert/strict';
import { getQuickJS, newQuickJSWASMModule } from 'quickjs-emscripten';
import { createStarterStudioPlace } from '../shared/studioSchemas.ts';
import { QuickJSSandbox } from './sandboxVm.ts';
import {
  SANDBOX_MEMORY_LIMIT_BYTES,
  SANDBOX_STUDIO_TOTAL_LIMIT_MS,
  SANDBOX_TICK_LIMIT_MS,
  buildWorkspaceSnapshotFromPlace,
} from './types.ts';
import { ServerScriptManager, runIsolatedServerScript } from '../../server/scriptManager.ts';

function makeSamplePlace() {
  return createStarterStudioPlace(
    'a1b2c3d4',
    'Stage 8 Sandbox World',
    'عالم اختبار المرحلة الثامنة',
  );
}

const SAMPLE_PLAYER = {
  id: 'player-stage8-1',
  displayName: 'مختبر الأمان',
  username: 'stage8_tester',
  isGuest: false,
  x: 0,
  y: 2,
  z: 4,
};

test('QuickJSSandbox exposes only read-only Workspace, Players, ReplicatedStorage, RemoteEvent, Tween, Vector3', async () => {
  const qjs = await getQuickJS();
  const doc = makeSamplePlace();
  const sb = new QuickJSSandbox(qjs, {
    mode: 'studio',
    workspace: buildWorkspaceSnapshotFromPlace(doc),
    players: [SAMPLE_PLAYER],
    replicatedStorage: { roundTime: 90, theme: 'desert' },
  });

  try {
    const res = sb.evaluateScript(`
      const v1 = new Vector3(3, 4, 0);
      const v2 = v1.add(Vector3.up);
      const wsName = Workspace.getName();
      const partsCount = Workspace.getPartCount();
      const pCount = Players.getCount();
      const round = ReplicatedStorage.get('roundTime');
      console.log('INFO:', wsName, partsCount, pCount, v1.magnitude(), v2.y, round);

      Tween.create('SpawnPad', { durationMs: 600, color: '#38bdf8' });
      RemoteEvent.fire('ScoreTick', { points: 25 });

      export function onPlayerJoined(player) {
        console.log('JOINED:', player.displayName);
      }
    `);

    assert.equal(res.ok, true, res.stats.errorMessage ?? '');
    assert.equal(res.logs.length, 1);
    assert.match(res.logs[0]!.text, /Stage 8 Sandbox World/);
    assert.match(res.logs[0]!.text, /9 1 5 5 90/);
    assert.equal(res.tweens.length, 1);
    assert.equal(res.tweens[0]!.color, '#38bdf8');
    assert.equal(res.remoteEvents.length, 1);
    assert.equal(res.remoteEvents[0]!.name, 'ScoreTick');

    const joinRes = sb.dispatchPlayerJoined(SAMPLE_PLAYER);
    assert.equal(joinRes.ok, true, joinRes.stats.errorMessage ?? '');
    assert.equal(joinRes.logs[0]?.text, 'JOINED: مختبر الأمان');
    assert.ok(joinRes.stats.memoryAllocatedBytes < SANDBOX_MEMORY_LIMIT_BYTES);
  } finally {
    sb.dispose();
  }
});

test('QuickJSSandbox interrupts infinite loops above 100 ms per tick', async () => {
  const qjs = await getQuickJS();
  const doc = makeSamplePlace();
  const sb = new QuickJSSandbox(qjs, {
    mode: 'client',
    tickLimitMs: SANDBOX_TICK_LIMIT_MS,
    workspace: buildWorkspaceSnapshotFromPlace(doc),
    players: [SAMPLE_PLAYER],
  });

  try {
    const start = Date.now();
    const res = sb.evaluateScript(`while (true) {}`);
    const wallMs = Date.now() - start;

    assert.equal(res.ok, false);
    assert.equal(res.stats.interrupted, true);
    assert.ok(wallMs < 1500, `Interrupt took too long: ${wallMs}ms`);
    assert.match(res.stats.errorMessage ?? '', /100ms|إيقاف/);
  } finally {
    sb.dispose();
  }
});

test('QuickJSSandbox stops memory bombs at 32 MB per context without crashing host', async () => {
  const qjs = await newQuickJSWASMModule();
  const doc = makeSamplePlace();
  const sb = new QuickJSSandbox(qjs, {
    mode: 'client',
    memoryLimitBytes: SANDBOX_MEMORY_LIMIT_BYTES,
    tickLimitMs: 2500,
    workspace: buildWorkspaceSnapshotFromPlace(doc),
    players: [SAMPLE_PLAYER],
  });

  try {
    // 1. Single-shot giant allocation bombs stopped immediately
    const typedBomb = sb.evaluateScript(`const x = new Uint8Array(64 * 1024 * 1024);`);
    assert.equal(typedBomb.ok, false);
    assert.equal(typedBomb.stats.outOfMemory, true);

    const strBomb = sb.evaluateScript(`const s = "X".repeat(32 * 1024 * 1024);`);
    assert.equal(strBomb.ok, false);
    assert.equal(strBomb.stats.outOfMemory, true);

    // 2. Gradual allocation loop bomb stopped cleanly around the 32 MB boundary
    const start = Date.now();
    const res = sb.evaluateScript(`
      const bag = [];
      while (true) {
        bag.push(new Array(2000).fill('A'));
      }
    `);
    const elapsedMs = Date.now() - start;

    assert.equal(res.ok, false);
    assert.equal(res.stats.outOfMemory, true);
    assert.ok(elapsedMs < 1500, `Memory bomb interrupt took too long: ${elapsedMs}ms`);
    assert.ok(
      res.stats.memoryAllocatedBytes < SANDBOX_MEMORY_LIMIT_BYTES * 1.5,
      `Memory bomb ran too far past 32MB: ${res.stats.memoryAllocatedBytes}`,
    );
  } finally {
    sb.dispose();
  }
});

test('QuickJSSandbox blocks window, document, fetch, fs, process, eval, Function, and prototype escapes', async () => {
  const qjs = await getQuickJS();
  const doc = makeSamplePlace();
  const sb = new QuickJSSandbox(qjs, {
    mode: 'studio',
    workspace: buildWorkspaceSnapshotFromPlace(doc),
    players: [SAMPLE_PLAYER],
    replicatedStorage: { mode: 'safe' },
  });

  try {
    const forbiddenRes = sb.evaluateScript(`
      const checks = [
        ['window', typeof window],
        ['document', typeof document],
        ['fetch', typeof fetch],
        ['fs', typeof fs],
        ['process', typeof process],
        ['require', typeof require],
        ['module', typeof module],
        ['exports', typeof exports],
        ['global', typeof global],
        ['XMLHttpRequest', typeof XMLHttpRequest],
        ['WebSocket', typeof WebSocket],
        ['localStorage', typeof localStorage],
        ['WebAssembly', typeof WebAssembly],
      ];
      for (const [name, type] of checks) {
        if (type !== 'undefined') {
          throw new Error('Forbidden global leaked: ' + name + ' (' + type + ')');
        }
      }
    `);
    assert.equal(forbiddenRes.ok, true, forbiddenRes.stats.errorMessage ?? '');

    const escapeSnippets: Array<[string, string]> = [
      ['direct eval', `eval("1 + 1")`],
      ['indirect eval', `(0, eval)("1 + 1")`],
      ['new Function', `new Function("return 42")()`],
      ['Array method constructor', `[].filter.constructor("return globalThis")()`],
      ['AsyncFunction constructor', `(async () => {}).constructor("return globalThis")()`],
      ['GeneratorFunction constructor', `(function* () {}).constructor("return globalThis")()`],
      ['AsyncGeneratorFunction constructor', `(async function* () {}).constructor("return globalThis")()`],
      ['Vector3 constructor escape', `Vector3.constructor("return 1")()`],
      [
        'RemoteEvent 1KB cap',
        `RemoteEvent.fire("BigMsg", { data: "${'x'.repeat(1100)}" })`,
      ],
    ];

    for (const [label, snippet] of escapeSnippets) {
      const attempt = sb.evaluateScript(snippet, `escape-${label}.js`);
      assert.equal(attempt.ok, false, `Escape attempt "${label}" unexpectedly succeeded`);
      assert.ok(
        attempt.stats.errorMessage && attempt.stats.errorMessage.length > 0,
        `Escape "${label}" should include error message`,
      );
    }

    // Mutating returned read-only snapshots does not alter host world data
    const mutAttempt = sb.evaluateScript(`
      const parts = Workspace.getParts();
      if (parts.length > 0) {
        parts[0].name = 'HACKED_NAME';
      }
      Workspace.extra = 'injected';
      console.log('AFTER_MUT:', Workspace.getParts()[0]?.name ?? 'none', typeof Workspace.extra);
    `);
    assert.equal(mutAttempt.ok, true, mutAttempt.stats.errorMessage ?? '');
    assert.doesNotMatch(mutAttempt.logs[0]?.text ?? '', /HACKED_NAME/);
    assert.match(mutAttempt.logs[0]?.text ?? '', /undefined/);
  } finally {
    sb.dispose();
  }
});

test('QuickJSSandbox enforces 10-second cumulative CPU limit in Studio mode', async () => {
  const qjs = await getQuickJS();
  const doc = makeSamplePlace();
  const sb = new QuickJSSandbox(qjs, {
    mode: 'studio',
    tickLimitMs: 120,
    studioTotalLimitMs: SANDBOX_STUDIO_TOTAL_LIMIT_MS,
    workspace: buildWorkspaceSnapshotFromPlace(doc),
    players: [SAMPLE_PLAYER],
  });

  try {
    // Simulate prior Studio execution accumulating near the 10,000 ms budget
    sb.addSimulatedCpuMs(SANDBOX_STUDIO_TOTAL_LIMIT_MS - 35);

    const res = sb.evaluateScript(`
      let sum = 0;
      while (true) { sum += 1; }
    `);
    assert.equal(res.ok, false);
    assert.equal(res.stats.interrupted, true);
    assert.match(res.stats.errorMessage ?? '', /الحد الإجمالي|10/);

    // Subsequent execution after hitting the 10s limit must also be refused
    const afterRes = sb.evaluateScript(`console.log('should not run');`);
    assert.equal(afterRes.ok, false);
    assert.equal(afterRes.stats.interrupted, true);
  } finally {
    sb.dispose();
  }
});

test('Server isolated script runner & ServerScriptManager isolate room scripts safely', async () => {
  const doc = makeSamplePlace();
  const okRes = await runIsolatedServerScript({
    doc,
    scriptName: 'RoomRule',
    player: SAMPLE_PLAYER,
    isolatedWasm: true,
    source: `
      console.log('SERVER_BOOT', Workspace.getName());
      export function onPlayerJoined(p) {
        console.log('WELCOME_PLAYER', p.displayName);
      }
    `,
  });
  assert.equal(okRes.ok, true, okRes.stats.errorMessage ?? '');
  assert.equal(okRes.logs.length, 2);

  const badRes = await runIsolatedServerScript({
    doc,
    scriptName: 'BadLoop',
    player: SAMPLE_PLAYER,
    isolatedWasm: true,
    source: `while (true) {}`,
  });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.stats.interrupted, true);

  const manager = new ServerScriptManager(doc, [
    {
      id: 'srv-script-1',
      className: 'Script',
      name: 'RoomScript',
      parentId: doc.rootId,
      scriptType: 'server',
      enabled: true,
      source: `export function onPlayerJoined(p) { console.log('ROOM_OK', p.id); }`,
      attributes: {},
      tags: [],
    },
  ]);

  await manager.init([SAMPLE_PLAYER]);
  const joinedRes = manager.onPlayerJoined(SAMPLE_PLAYER, [SAMPLE_PLAYER]);
  assert.ok(joinedRes);
  assert.equal(joinedRes.ok, true);
  assert.equal(joinedRes.logs[0]?.text, `ROOM_OK ${SAMPLE_PLAYER.id}`);
  manager.dispose();
});
