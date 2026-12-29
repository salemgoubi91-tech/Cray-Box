import { AvatarScales } from './schema';

export const R6_PART_NAMES = [
  'Head',
  'Torso',
  'LeftArm',
  'RightArm',
  'LeftLeg',
  'RightLeg',
] as const;

export const R15_PART_NAMES = [
  'Head',
  'UpperTorso',
  'LowerTorso',
  'LeftUpperArm',
  'LeftLowerArm',
  'LeftHand',
  'RightUpperArm',
  'RightLowerArm',
  'RightHand',
  'LeftUpperLeg',
  'LeftLowerLeg',
  'LeftFoot',
  'RightUpperLeg',
  'RightLowerLeg',
  'RightFoot',
] as const;

export interface PartSize {
  x: number;
  y: number;
  z: number;
}

export interface R6Layout {
  torso: PartSize;
  head: PartSize;
  arm: PartSize;
  leg: PartSize;
  hipY: number;
  torsoCenterY: number;
  shoulderX: number;
  shoulderY: number;
  neckY: number;
  totalHeight: number;
}

export interface R15Layout {
  lowerTorso: PartSize;
  upperTorso: PartSize;
  head: PartSize;
  upperArm: PartSize;
  lowerArm: PartSize;
  hand: PartSize;
  upperLeg: PartSize;
  lowerLeg: PartSize;
  foot: PartSize;
  hipY: number;
  waistY: number;
  shoulderX: number;
  shoulderY: number;
  neckY: number;
  legOffsetX: number;
  totalHeight: number;
}

/**
 * Pure joint layout for classic 6-part R6 rig. Feet rest strictly at y = 0.
 */
export function computeR6Layout(): R6Layout {
  const leg: PartSize = { x: 0.42, y: 0.84, z: 0.42 };
  const torso: PartSize = { x: 0.86, y: 0.84, z: 0.44 };
  const arm: PartSize = { x: 0.4, y: 0.82, z: 0.4 };
  const head: PartSize = { x: 0.54, y: 0.54, z: 0.54 };

  const hipY = leg.y;
  const torsoCenterY = hipY + torso.y / 2;
  const neckY = hipY + torso.y;
  const shoulderX = torso.x / 2 + arm.x / 2;
  const shoulderY = neckY - 0.04;

  return {
    torso,
    head,
    arm,
    leg,
    hipY,
    torsoCenterY,
    shoulderX,
    shoulderY,
    neckY,
    totalHeight: neckY + head.y,
  };
}

/**
 * Pure joint layout for 15-part R15 rig honoring all 6 scales:
 * height, width, depth, head, proportion, bodyType.
 * Every limb socket connects flush with zero floating gaps, and feet sit at y = 0.
 */
export function computeR15Layout(scales: AvatarScales): R15Layout {
  const propSlender = 1 - scales.proportion * 0.14;
  const bodyBulk = 1 + scales.bodyType * 0.16;

  const wScale = scales.width * propSlender * bodyBulk;
  const dScale = scales.depth * (1 - scales.proportion * 0.08) * (1 + scales.bodyType * 0.12);
  const hScale = scales.height * (1 + scales.proportion * 0.08);
  const headScale = scales.head;

  const lowerLegLen = 0.36 * hScale;
  const upperLegLen = 0.38 * hScale;
  const footHeight = 0.14 * hScale;

  const lowerTorsoH = 0.24 * hScale;
  const upperTorsoH = 0.62 * hScale;

  const upperArmLen = 0.33 * hScale;
  const lowerArmLen = 0.31 * hScale;
  const handLen = 0.18 * hScale;

  const lowerLeg: PartSize = { x: 0.36 * wScale, y: lowerLegLen, z: 0.38 * dScale };
  const upperLeg: PartSize = { x: 0.39 * wScale, y: upperLegLen, z: 0.4 * dScale };
  const foot: PartSize = { x: 0.37 * wScale, y: footHeight, z: 0.48 * dScale };

  const lowerTorso: PartSize = { x: 0.8 * wScale, y: lowerTorsoH, z: 0.42 * dScale };
  const upperTorso: PartSize = { x: 0.88 * wScale, y: upperTorsoH, z: 0.46 * dScale };

  const upperArm: PartSize = { x: 0.34 * wScale, y: upperArmLen, z: 0.34 * dScale };
  const lowerArm: PartSize = { x: 0.31 * wScale, y: lowerArmLen, z: 0.31 * dScale };
  const hand: PartSize = { x: 0.29 * wScale, y: handLen, z: 0.29 * dScale };

  const headSize = 0.52 * headScale;
  const head: PartSize = { x: headSize, y: headSize, z: headSize };

  // Bottom-up joint stacking guarantees feet rest at y = 0 and no gaps exist
  const hipY = foot.y + lowerLeg.y + upperLeg.y;
  const waistY = hipY + lowerTorso.y;
  const neckY = waistY + upperTorso.y;
  const shoulderX = upperTorso.x / 2 + upperArm.x / 2;
  const shoulderY = neckY - 0.04 * hScale;
  const legOffsetX = lowerTorso.x * 0.26;

  return {
    lowerTorso,
    upperTorso,
    head,
    upperArm,
    lowerArm,
    hand,
    upperLeg,
    lowerLeg,
    foot,
    hipY,
    waistY,
    shoulderX,
    shoulderY,
    neckY,
    legOffsetX,
    totalHeight: neckY + head.y,
  };
}
