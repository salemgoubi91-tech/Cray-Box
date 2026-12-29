import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AVATAR_CONFIG } from '../client/avatar/schema';
import {
  makeFriendshipPairId,
  normalizeUsername,
  OutfitInputSchema,
  sanitizeAvatarForCloud,
  sanitizeHttpsUrl,
  sortedUidPair,
  UsernameSchema,
  UserProfileCreateSchema,
} from './socialSchemas';

test('normalizeUsername and UsernameSchema enforce lowercase 3-20 safe handles', () => {
  assert.equal(normalizeUsername('  @Cray_Player01  '), 'cray_player01');
  assert.equal(UsernameSchema.safeParse('cray_player01').success, true);
  assert.equal(UsernameSchema.safeParse('ab').success, false);
  assert.equal(UsernameSchema.safeParse('UPPER').success, false);
  assert.equal(UsernameSchema.safeParse('bad-name!').success, false);
  assert.equal(UsernameSchema.safeParse('a'.repeat(21)).success, false);
});

test('makeFriendshipPairId and sortedUidPair produce deterministic order and block self-pair', () => {
  assert.equal(makeFriendshipPairId('uid_b', 'uid_a'), 'uid_a_uid_b');
  assert.equal(makeFriendshipPairId('uid_a', 'uid_b'), 'uid_a_uid_b');
  assert.deepEqual(sortedUidPair('zUser', 'aUser'), ['aUser', 'zUser']);
  assert.throws(() => makeFriendshipPairId('same_uid', 'same_uid'));
});

test('UserProfileCreateSchema forces player role and zero balances on creation', () => {
  const valid = UserProfileCreateSchema.safeParse({
    uid: 'user_123',
    username: 'builder_01',
    displayName: 'بنّاء كراي',
    bio: 'مرحباً بكم في ساحة كراي بوكس',
    avatarPhotoUrl: 'https://example.com/p.png',
    role: 'player',
    balances: { spendable: 0, earned: 0 },
  });
  assert.equal(valid.success, true);

  // Dirty Dozen: role escalation & forged initial balance
  assert.equal(
    UserProfileCreateSchema.safeParse({
      uid: 'user_123',
      username: 'builder_01',
      displayName: 'Hacker',
      bio: '',
      role: 'admin',
      balances: { spendable: 0, earned: 0 },
    }).success,
    false,
  );
  assert.equal(
    UserProfileCreateSchema.safeParse({
      uid: 'user_123',
      username: 'builder_01',
      displayName: 'Hacker',
      bio: '',
      role: 'player',
      balances: { spendable: 99999, earned: 0 },
    }).success,
    false,
  );
});

test('sanitizeHttpsUrl blocks javascript:, data:, and http: URLs', () => {
  assert.equal(sanitizeHttpsUrl('https://lh3.googleusercontent.com/a/abc'), 'https://lh3.googleusercontent.com/a/abc');
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpsUrl('data:image/png;base64,AAAA'), '');
  assert.equal(sanitizeHttpsUrl('http://insecure.example.com/x.png'), '');
});

test('sanitizeAvatarForCloud strips session-only custom uploads and preserves outfit validation', () => {
  const cleaned = sanitizeAvatarForCloud({
    ...DEFAULT_AVATAR_CONFIG,
    shirtId: 'custom',
    pantsId: 'custom',
    tshirtId: 'custom',
    accessories: {
      Hat: 'custom',
      Hair: null,
      Back: 'star_wings',
      Waist: null,
      Grip: 'wood_sword',
    },
  });
  assert.equal(cleaned.shirtId, 'explorer_jacket');
  assert.equal(cleaned.pantsId, 'slate_jeans');
  assert.equal(cleaned.tshirtId, 'none');
  assert.equal(cleaned.accessories.Hat, null);
  assert.equal(cleaned.accessories.Back, 'star_wings');

  const outfitOk = OutfitInputSchema.safeParse({
    name: 'طقم المستكشف',
    description: 'مع الأجنحة والسيف',
    avatarConfig: cleaned,
  });
  assert.equal(outfitOk.success, true);

  const outfitBadScale = OutfitInputSchema.safeParse({
    name: 'سيئ',
    description: '',
    avatarConfig: {
      ...cleaned,
      scales: { ...cleaned.scales, height: 99 },
    },
  });
  assert.equal(outfitBadScale.success, false);
});
