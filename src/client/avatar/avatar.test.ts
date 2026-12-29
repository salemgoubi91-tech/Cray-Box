import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSIC_LEFT_LIMB_RECTS,
  CLASSIC_RIGHT_LIMB_RECTS,
  CLASSIC_SHEET_HEIGHT,
  CLASSIC_SHEET_WIDTH,
  CLASSIC_TORSO_RECTS,
  PixelRect,
  SixFaceRects,
} from './clothingTemplates';
import {
  computeR15Layout,
  computeR6Layout,
  R15_PART_NAMES,
  R6_PART_NAMES,
} from './rigLayout';
import {
  AvatarConfigSchema,
  DEFAULT_AVATAR_CONFIG,
  validateGlbMagicBytes,
  validateImageMagicBytes,
} from './schema';

function rectsOverlap(a: PixelRect, b: PixelRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function listRects(group: SixFaceRects): PixelRect[] {
  return [group.front, group.back, group.left, group.right, group.top, group.bottom];
}

test('R6 has exactly 6 body parts and R15 has exactly 15 body parts with grounded feet', () => {
  assert.equal(R6_PART_NAMES.length, 6);
  assert.equal(R15_PART_NAMES.length, 15);

  const r6 = computeR6Layout();
  assert.ok(r6.totalHeight > 2.0 && r6.totalHeight < 2.6);
  assert.equal(r6.hipY, r6.leg.y);
  assert.equal(r6.neckY, r6.hipY + r6.torso.y);

  // Verify extreme R15 scales keep continuous joints with zero gaps
  const tall = computeR15Layout({
    height: 1.25,
    width: 0.75,
    depth: 0.8,
    head: 1.3,
    proportion: 1,
    bodyType: 0,
  });
  assert.equal(tall.hipY, tall.foot.y + tall.lowerLeg.y + tall.upperLeg.y);
  assert.equal(tall.waistY, tall.hipY + tall.lowerTorso.y);
  assert.equal(tall.neckY, tall.waistY + tall.upperTorso.y);
  assert.equal(tall.totalHeight, tall.neckY + tall.head.y);

  const wide = computeR15Layout({
    height: 0.8,
    width: 1.2,
    depth: 1.2,
    head: 0.8,
    proportion: 0,
    bodyType: 1,
  });
  assert.ok(wide.upperTorso.x > tall.upperTorso.x);
  assert.ok(tall.totalHeight > wide.totalHeight);
});

test('classic 585x559 clothing template UV rects stay in bounds and never overlap', () => {
  const all = [
    ...listRects(CLASSIC_TORSO_RECTS),
    ...listRects(CLASSIC_RIGHT_LIMB_RECTS),
    ...listRects(CLASSIC_LEFT_LIMB_RECTS),
  ];

  for (const r of all) {
    assert.ok(r.x >= 0 && r.y >= 0, `Rect out of bounds: ${JSON.stringify(r)}`);
    assert.ok(
      r.x + r.w <= CLASSIC_SHEET_WIDTH,
      `Rect exceeds 585px width: ${JSON.stringify(r)}`,
    );
    assert.ok(
      r.y + r.h <= CLASSIC_SHEET_HEIGHT,
      `Rect exceeds 559px height: ${JSON.stringify(r)}`,
    );
  }

  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert.equal(
        rectsOverlap(all[i], all[j]),
        false,
        `Template rects overlap: ${JSON.stringify(all[i])} and ${JSON.stringify(all[j])}`,
      );
    }
  }
});

test('AvatarConfigSchema validates default config and rejects invalid scales/colors', () => {
  const parsed = AvatarConfigSchema.parse(DEFAULT_AVATAR_CONFIG);
  assert.equal(parsed.rigType, 'R15');

  const bad = AvatarConfigSchema.safeParse({
    ...DEFAULT_AVATAR_CONFIG,
    scales: { ...DEFAULT_AVATAR_CONFIG.scales, height: 99 },
  });
  assert.equal(bad.success, false);

  const badColor = AvatarConfigSchema.safeParse({
    ...DEFAULT_AVATAR_CONFIG,
    bodyColors: { ...DEFAULT_AVATAR_CONFIG.bodyColors, torso: 'red' },
  });
  assert.equal(badColor.success, false);
});

test('GLB and image magic byte validators accept valid headers and block spoofing', () => {
  const validGlb = new ArrayBuffer(16);
  const gv = new DataView(validGlb);
  gv.setUint8(0, 0x67);
  gv.setUint8(1, 0x6c);
  gv.setUint8(2, 0x54);
  gv.setUint8(3, 0x46);
  gv.setUint32(4, 2, true);
  assert.equal(validateGlbMagicBytes(validGlb).ok, true);

  const fakeGlb = new ArrayBuffer(16);
  assert.equal(validateGlbMagicBytes(fakeGlb).ok, false);

  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(validateImageMagicBytes(validPng.buffer).ok, true);

  const fakeImg = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0, 0, 0, 0, 0, 0, 0, 0]); // '<svg'
  assert.equal(validateImageMagicBytes(fakeImg.buffer).ok, false);
});
