import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAT_MAX_PER_WINDOW,
  CHAT_MIN_INTERVAL_MS,
  CHAT_WINDOW_MS,
  MAX_REMOTE_EVENTS_PER_SEC,
  UNRELIABLE_MAX_BYTES,
  utf8ByteLength,
} from '../src/shared/mpProtocol.ts';
import { filterChatText } from './chatFilter.ts';
import { InMemoryRateLimiter } from './interfaces.ts';
import { validatePlayerMovement } from './movementValidator.ts';
import { TicketSigner } from './ticket.ts';

test('TicketSigner issues, verifies, rejects tampering, expiration, and replay', () => {
  const signer = new TicketSigner('test-secret-key-with-plenty-of-entropy');
  const now = 1_700_000_000_000;

  const { token } = signer.issue(
    {
      uid: 'user_abc',
      username: 'player_one',
      displayName: 'Player One',
      isGuest: false,
      gameId: 'sunlit-courtyard',
      version: 'v1',
      roomId: 'courtyard-1',
    },
    60,
    now,
  );

  // First verify succeeds
  const first = signer.verifyAndConsume(token, now + 5_000);
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.payload.uid, 'user_abc');
    assert.equal(first.payload.roomId, 'courtyard-1');
  }

  // Replaying same token is rejected
  const replay = signer.verifyAndConsume(token, now + 6_000);
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.error, 'replayed');

  // Tampered payload/signature rejected
  const [p, sig] = token.split('.');
  const tampered = `${p}.${sig!.slice(0, -1)}${sig!.endsWith('a') ? 'b' : 'a'}`;
  const badSig = signer.verifyAndConsume(tampered, now + 5_000);
  assert.equal(badSig.ok, false);
  if (!badSig.ok) assert.equal(badSig.error, 'bad_signature');

  // Expired ticket rejected
  const expiring = signer.issue(
    {
      uid: 'user_exp',
      username: 'exp_user',
      displayName: 'Exp',
      isGuest: true,
      gameId: 'sunlit-courtyard',
      version: 'v1',
      roomId: 'courtyard-1',
    },
    10,
    now,
  );
  const late = signer.verifyAndConsume(expiring.token, now + 15_000);
  assert.equal(late.ok, false);
  if (!late.ok) assert.equal(late.error, 'expired');
});

test('filterChatText strips control chars, masks EN/AR abuse, and blocks links', () => {
  const clean = filterChatText('  مرحبا\u0007 بالجميع!  ');
  assert.equal(clean.empty, false);
  assert.equal(clean.filtered, false);
  assert.equal(clean.text, 'مرحبا بالجميع!');

  const en = filterChatText('That player is an idiot');
  assert.equal(en.filtered, true);
  assert.equal(en.text.includes('idiot'), false);
  assert.equal(en.text.includes('*****'), true);

  const ar = filterChatText('انت غبي جدا');
  assert.equal(ar.filtered, true);
  assert.equal(ar.text.includes('غبي'), false);

  const url = filterChatText('visit https://evil.example/phish now');
  assert.equal(url.filtered, true);
  assert.equal(url.text.includes('https://'), false);
  assert.equal(url.text.includes('[رابط محجوب]'), true);

  assert.equal(filterChatText('   \n\t  ').empty, true);
});

test('validatePlayerMovement accepts normal movement and rejects teleport, speed, gravity, and noclip', () => {
  const dt = 0.05;

  // Normal walk step (10.5 u/s * 0.05s = 0.525u)
  const ok = validatePlayerMovement({
    prev: { pos: { x: 0, y: 0.5, z: 10 }, vy: 0, grounded: true, airTime: 0 },
    claimed: { x: 0, y: 0.5, z: 9.48 },
    physicsResult: { x: 0, y: 0.5, z: 9.48 },
    dt,
    running: false,
    jumpedThisTick: false,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.violation, 'ok');

  // Forged teleport (+25u jump in one tick)
  const tp = validatePlayerMovement({
    prev: { pos: { x: 0, y: 0.5, z: 10 }, vy: 0, grounded: true, airTime: 0 },
    claimed: { x: 25, y: 0.5, z: 10 },
    physicsResult: { x: 0, y: 0.5, z: 10 },
    dt,
    running: false,
    jumpedThisTick: false,
  });
  assert.equal(tp.valid, false);
  assert.equal(tp.violation, 'teleport');

  // Speed hack (40 u/s horizontal move inside teleport base threshold? Use dt=0.05 => 2.0u)
  const spd = validatePlayerMovement({
    prev: { pos: { x: 0, y: 0.5, z: 10 }, vy: 0, grounded: true, airTime: 0 },
    claimed: { x: 2.0, y: 0.5, z: 10 },
    physicsResult: { x: 0.5, y: 0.5, z: 10 },
    dt,
    running: true,
    jumpedThisTick: false,
  });
  assert.equal(spd.valid, false);
  assert.equal(spd.violation, 'speed');

  // Gravity/fly hack mid-air climbing upward
  const fly = validatePlayerMovement({
    prev: { pos: { x: 0, y: 4, z: 10 }, vy: -1.5, grounded: false, airTime: 0.5 },
    claimed: { x: 0, y: 5.8, z: 10 },
    physicsResult: { x: 0, y: 3.9, z: 10 },
    dt,
    running: false,
    jumpedThisTick: false,
  });
  assert.equal(fly.valid, false);
  assert.equal(fly.violation, 'gravity');

  // Noclip (claimed moves through wall vs physics blocked result)
  const noclip = validatePlayerMovement({
    prev: { pos: { x: 0, y: 0.5, z: 10 }, vy: 0, grounded: true, airTime: 0 },
    claimed: { x: 0.5, y: 0.5, z: 8.2 },
    physicsResult: { x: 0.1, y: 0.5, z: 9.9 },
    dt: 0.12,
    running: true,
    jumpedThisTick: false,
  });
  assert.equal(noclip.valid, false);
  assert.equal(noclip.violation, 'noclip');

  // Out of bounds
  const oob = validatePlayerMovement({
    prev: { pos: { x: 0, y: 0.5, z: 10 }, vy: 0, grounded: true, airTime: 0 },
    claimed: { x: 300, y: 0.5, z: 10 },
    physicsResult: { x: 0, y: 0.5, z: 10 },
    dt,
    running: false,
    jumpedThisTick: false,
  });
  assert.equal(oob.valid, false);
  assert.equal(oob.violation, 'oob');
});

test('InMemoryRateLimiter enforces chat cooldown, window limit, and 500/s event cap', () => {
  const rl = new InMemoryRateLimiter();
  const base = 10_000;

  assert.equal(rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base).allowed, true);
  // Too fast (<600ms)
  const fast = rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base + 200);
  assert.equal(fast.allowed, false);
  assert.equal(fast.reason, 'cooldown');

  // 4 total allowed in 5s window
  assert.equal(rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base + 800).allowed, true);
  assert.equal(rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base + 1600).allowed, true);
  assert.equal(rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base + 2400).allowed, true);

  const fifth = rl.consumeChat('u1', CHAT_MIN_INTERVAL_MS, CHAT_WINDOW_MS, CHAT_MAX_PER_WINDOW, base + 3200);
  assert.equal(fifth.allowed, false);
  assert.equal(fifth.reason, 'window');

  // RemoteEvent bucket allows 500 burst then rejects 501st at same timestamp
  for (let i = 0; i < MAX_REMOTE_EVENTS_PER_SEC; i++) {
    assert.equal(rl.consumeEvent('u2', MAX_REMOTE_EVENTS_PER_SEC, base).allowed, true);
  }
  assert.equal(rl.consumeEvent('u2', MAX_REMOTE_EVENTS_PER_SEC, base).allowed, false);

  // Unreliable byte limit helper handles UTF-8 multi-byte Arabic accurately
  assert.equal(utf8ByteLength('م'.repeat(501)) > UNRELIABLE_MAX_BYTES, true);
});
