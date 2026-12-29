import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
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
  CRAYBOX_AVATAR_METRICS,
  CRAYBOX_AVATAR_PALETTE,
  R15_PART_NAMES,
  R6_PART_NAMES,
} from './rigLayout';
import {
  AvatarConfigSchema,
  DEFAULT_AVATAR_CONFIG,
  validateGlbMagicBytes,
  validateImageMagicBytes,
} from './schema';
import {
  buildSharedHeadAssembly,
  getSharedAvatarGeometries,
  getSharedPoolStats,
  getSharedStandardMaterial,
} from './sharedAssets';
import { CHARACTER_DIMENSIONS } from '../physicsWorld';
import { SERVER_CHARACTER_DIMENSIONS } from '../../../server/serverPhysics';

function rectsOverlap(a: PixelRect, b: PixelRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function listRects(group: SixFaceRects): PixelRect[] {
  return [group.front, group.back, group.left, group.right, group.top, group.bottom];
}

function approxEqual(actual: number, expected: number, eps = 1e-6, label?: string): void {
  assert.ok(
    Math.abs(actual - expected) < eps,
    `${label ?? 'value'}: expected ${expected}, got ${actual}`,
  );
}

test('R6 and R15 hit exact 1.75 m CRAY BOX proportions with feet grounded at Y = 0', () => {
  assert.equal(R6_PART_NAMES.length, 6);
  assert.equal(R15_PART_NAMES.length, 15);

  // Verify canonical vertical sum: 0.72 + 0.54 + 0.05 + 0.44 = 1.75 m
  const sumHeight =
    CRAYBOX_AVATAR_METRICS.leg.y +
    CRAYBOX_AVATAR_METRICS.torso.y +
    CRAYBOX_AVATAR_METRICS.neck.height +
    CRAYBOX_AVATAR_METRICS.head.y;
  approxEqual(sumHeight, 1.75, 1e-6, 'canonical vertical sum');

  const r6 = computeR6Layout();
  approxEqual(r6.leg.x, 0.21, 1e-6, 'R6 leg width');
  approxEqual(r6.leg.z, 0.21, 1e-6, 'R6 leg depth');
  approxEqual(r6.leg.y, 0.72, 1e-6, 'R6 leg height');
  approxEqual(r6.torso.x, 0.48, 1e-6, 'R6 torso width');
  approxEqual(r6.torso.z, 0.24, 1e-6, 'R6 torso depth');
  approxEqual(r6.torso.y, 0.54, 1e-6, 'R6 torso height');
  approxEqual(r6.arm.x, 0.15, 1e-6, 'R6 arm width');
  approxEqual(r6.arm.z, 0.15, 1e-6, 'R6 arm depth');
  approxEqual(r6.arm.y, 0.5, 1e-6, 'R6 arm height');
  approxEqual(r6.hand.y, 0.16, 1e-6, 'R6 hand height');
  approxEqual(r6.neck.radius, 0.07, 1e-6, 'R6 neck radius');
  approxEqual(r6.neck.height, 0.05, 1e-6, 'R6 neck height');
  approxEqual(r6.head.x, 0.4, 1e-6, 'R6 head width');
  approxEqual(r6.head.z, 0.38, 1e-6, 'R6 head depth');
  approxEqual(r6.head.y, 0.44, 1e-6, 'R6 head height');
  approxEqual(r6.hipY, 0.72, 1e-6, 'R6 hipY grounded at Y=0');
  approxEqual(r6.neckBaseY, 1.26, 1e-6, 'R6 neckBaseY');
  approxEqual(r6.neckY, 1.31, 1e-6, 'R6 neckY (head base)');
  approxEqual(r6.totalHeight, 1.75, 1e-6, 'R6 totalHeight');
  // Slight leg stance gap inside torso width (0.48)
  assert.ok(r6.legOffsetX * 2 > r6.leg.x, 'Legs must be slightly spaced apart');
  approxEqual(r6.legOffsetX + r6.leg.x / 2, r6.torso.x / 2, 1e-6, 'Outer leg edges align with torso');

  const r15Default = computeR15Layout(DEFAULT_AVATAR_CONFIG.scales);
  approxEqual(r15Default.foot.y + r15Default.lowerLeg.y + r15Default.upperLeg.y, 0.72, 1e-6, 'R15 leg sum');
  approxEqual(r15Default.lowerTorso.y + r15Default.upperTorso.y, 0.54, 1e-6, 'R15 torso sum');
  approxEqual(r15Default.upperArm.y + r15Default.lowerArm.y, 0.5, 1e-6, 'R15 arm sum');
  approxEqual(r15Default.hand.y, 0.16, 1e-6, 'R15 hand height');
  approxEqual(r15Default.neck.radius, 0.07, 1e-6, 'R15 neck radius');
  approxEqual(r15Default.neck.height, 0.05, 1e-6, 'R15 neck height');
  approxEqual(r15Default.head.x, 0.4, 1e-6, 'R15 head width');
  approxEqual(r15Default.head.z, 0.38, 1e-6, 'R15 head depth');
  approxEqual(r15Default.head.y, 0.44, 1e-6, 'R15 head height');
  approxEqual(r15Default.hipY, 0.72, 1e-6, 'R15 hipY');
  approxEqual(r15Default.totalHeight, 1.75, 1e-6, 'R15 default totalHeight');

  // Verify extreme R15 scales keep continuous joints with zero gaps
  const tall = computeR15Layout({
    height: 1.25,
    width: 0.75,
    depth: 0.8,
    head: 1.3,
    proportion: 1,
    bodyType: 0,
  });
  approxEqual(tall.hipY, tall.foot.y + tall.lowerLeg.y + tall.upperLeg.y, 1e-6, 'tall hipY');
  approxEqual(tall.waistY, tall.hipY + tall.lowerTorso.y, 1e-6, 'tall waistY');
  approxEqual(tall.neckBaseY, tall.waistY + tall.upperTorso.y, 1e-6, 'tall neckBaseY');
  approxEqual(tall.neckY, tall.neckBaseY + tall.neck.height, 1e-6, 'tall neckY');
  approxEqual(tall.totalHeight, tall.neckY + tall.head.y, 1e-5, 'tall totalHeight');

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

test('client and server physics capsule colliders match strictly at 1.75 m', () => {
  assert.deepEqual(CHARACTER_DIMENSIONS, SERVER_CHARACTER_DIMENSIONS);
  approxEqual(CHARACTER_DIMENSIONS.totalHeight, 1.75, 1e-6, 'capsule totalHeight');
  approxEqual(
    2 * CHARACTER_DIMENSIONS.halfHeight + 2 * CHARACTER_DIMENSIONS.radius,
    CHARACTER_DIMENSIONS.totalHeight,
    1e-6,
    'capsule formula 2*halfHeight + 2*radius',
  );
  approxEqual(
    CHARACTER_DIMENSIONS.feetToCenter,
    CHARACTER_DIMENSIONS.halfHeight + CHARACTER_DIMENSIONS.radius,
    1e-6,
    'feetToCenter matches capsule bottom-to-center',
  );
  // Capsule must enclose torso half-width (0.24) and head half-depth (0.19)
  assert.ok(CHARACTER_DIMENSIONS.radius >= CRAYBOX_AVATAR_METRICS.torso.x / 2);
  assert.ok(CHARACTER_DIMENSIONS.radius >= CRAYBOX_AVATAR_METRICS.head.z / 2);
});

test('shared avatar pool reuses geometries/materials and uses curved 3D visor (no PlaneGeometry face)', () => {
  const geos = getSharedAvatarGeometries();
  const matA = getSharedStandardMaterial('#ff3b5c', 0.54, 0.04);
  const matB = getSharedStandardMaterial('#ff3b5c', 0.54, 0.04);
  assert.equal(matA, matB, 'Identical material requests must reuse the same GPU material instance');

  const headA = buildSharedHeadAssembly('#f2efeb');
  const headB = buildSharedHeadAssembly('#f2efeb');
  assert.equal(headA.geometry, headB.geometry, 'Head geometry must be shared across avatars');
  assert.equal(headA.material, headB.material, 'Head material must be shared across avatars');

  // Verify no flat PlaneGeometry is used inside the head assembly
  let foundPlane = false;
  let foundCurvedVisor = false;
  let foundCrest = false;
  headA.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.PlaneGeometry) {
      foundPlane = true;
    }
    if (obj.name === 'CurvedVisor') foundCurvedVisor = true;
    if (obj.name === 'CyanSideCrest') foundCrest = true;
  });
  assert.equal(foundPlane, false, 'Face must not be a flat PlaneGeometry sticker');
  assert.equal(foundCurvedVisor, true, 'Head must contain a curved visor surface');
  assert.equal(foundCrest, true, 'Head must contain the asymmetric cyan side crest');

  // Verify beveled head bounding box equals canonical 0.40 x 0.44 x 0.38 m
  geos.headShell.computeBoundingBox();
  const bb = geos.headShell.boundingBox;
  assert.ok(bb);
  approxEqual(bb.max.x - bb.min.x, 0.4, 1e-4, 'headShell width');
  approxEqual(bb.max.y - bb.min.y, 0.44, 1e-4, 'headShell height');
  approxEqual(bb.max.z - bb.min.z, 0.38, 1e-4, 'headShell depth');

  const stats = getSharedPoolStats();
  assert.ok(stats.geometryCount >= 10);
  assert.ok(stats.materialCount >= 5);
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

test('AvatarConfigSchema matches new default palette and keeps legacy saved avatars valid', () => {
  const parsed = AvatarConfigSchema.parse(DEFAULT_AVATAR_CONFIG);
  assert.equal(parsed.rigType, 'R15');
  assert.equal(parsed.bodyColors.torso, CRAYBOX_AVATAR_PALETTE.torsoAndArms);
  assert.equal(parsed.bodyColors.leftArm, CRAYBOX_AVATAR_PALETTE.torsoAndArms);
  assert.equal(parsed.bodyColors.rightArm, CRAYBOX_AVATAR_PALETTE.torsoAndArms);
  assert.equal(parsed.bodyColors.leftLeg, CRAYBOX_AVATAR_PALETTE.legs);
  assert.equal(parsed.bodyColors.rightLeg, CRAYBOX_AVATAR_PALETTE.legs);
  assert.equal(parsed.bodyColors.head, CRAYBOX_AVATAR_PALETTE.headAndHands);

  // Legacy saved avatar config compatibility check
  const legacySaved = {
    rigType: 'R6',
    bodyColors: {
      head: '#f4c89a',
      torso: '#2f78d6',
      leftArm: '#f4c89a',
      rightArm: '#f4c89a',
      leftLeg: '#334155',
      rightLeg: '#334155',
    },
    scales: {
      height: 1.0,
      width: 1.0,
      depth: 1.0,
      head: 1.0,
      proportion: 0.0,
      bodyType: 0.0,
    },
    shirtId: 'explorer_jacket',
    pantsId: 'slate_jeans',
    tshirtId: 'none',
    accessories: {
      Hat: 'explorer_cap',
      Hair: null,
      Back: 'cray_backpack',
      Waist: null,
      Grip: null,
    },
  };
  const legacyParsed = AvatarConfigSchema.parse(legacySaved);
  assert.equal(legacyParsed.shirtId, 'explorer_jacket');
  assert.equal(legacyParsed.accessories.Hat, 'explorer_cap');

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
