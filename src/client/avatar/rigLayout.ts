import {
  CRAYBOX_AVATAR_METRICS,
  CRAYBOX_AVATAR_PALETTE,
  NeckDimensions,
  PartDimensions,
} from '../../shared/characterConfig';
import { AvatarScales } from './schema';

export { CRAYBOX_AVATAR_METRICS, CRAYBOX_AVATAR_PALETTE };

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

export interface PartSize extends PartDimensions {
  x: number;
  y: number;
  z: number;
}

export interface NeckSize extends NeckDimensions {
  radius: number;
  height: number;
}

export interface R6Layout {
  torso: PartSize;
  head: PartSize;
  arm: PartSize;
  hand: PartSize;
  leg: PartSize;
  neck: NeckSize;
  legOffsetX: number;
  hipY: number;
  torsoCenterY: number;
  shoulderX: number;
  shoulderY: number;
  neckBaseY: number;
  neckCenterY: number;
  neckY: number;
  totalHeight: number;
}

export interface R15Layout {
  lowerTorso: PartSize;
  upperTorso: PartSize;
  head: PartSize;
  neck: NeckSize;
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
  neckBaseY: number;
  neckCenterY: number;
  neckY: number;
  legOffsetX: number;
  totalHeight: number;
}

/**
 * Pure joint layout for classic 6-part R6 rig using the exact 1.75 m CRAY BOX proportions.
 * Feet rest strictly at y = 0.
 */
export function computeR6Layout(): R6Layout {
  const { leg, torso, arm, hand, neck, legOffsetX } = CRAYBOX_AVATAR_METRICS;

  const hipY = leg.y; // 0.72
  const torsoCenterY = hipY + torso.y / 2; // 0.99
  const neckBaseY = hipY + torso.y; // 1.26
  const neckCenterY = neckBaseY + neck.height / 2; // 1.285
  const neckY = neckBaseY + neck.height; // 1.31 (head base)
  const shoulderX = torso.x / 2 + arm.x / 2; // 0.315
  const shoulderY = neckBaseY - 0.03; // 1.23

  return {
    torso: { ...torso },
    head: { ...CRAYBOX_AVATAR_METRICS.head },
    arm: { ...arm },
    hand: { ...hand },
    leg: { ...leg },
    neck: { ...neck },
    legOffsetX,
    hipY,
    torsoCenterY,
    shoulderX,
    shoulderY,
    neckBaseY,
    neckCenterY,
    neckY,
    totalHeight: Number((neckY + CRAYBOX_AVATAR_METRICS.head.y).toFixed(6)),
  };
}

/**
 * Pure joint layout for 15-part R15 rig honoring all 6 scales:
 * height, width, depth, head, proportion, bodyType.
 * At default scales (1,1,1,1,0,0), dimensions match CRAYBOX_AVATAR_METRICS strictly
 * and total height equals exactly 1.75 m with feet resting at y = 0.
 */
export function computeR15Layout(scales: AvatarScales): R15Layout {
  const propSlender = 1 - scales.proportion * 0.14;
  const bodyBulk = 1 + scales.bodyType * 0.16;

  const wScale = scales.width * propSlender * bodyBulk;
  const dScale = scales.depth * (1 - scales.proportion * 0.08) * (1 + scales.bodyType * 0.12);
  const hScale = scales.height * (1 + scales.proportion * 0.08);
  const headScale = scales.head;

  // Leg sum = 0.11 + 0.30 + 0.31 = 0.72 m
  const footHeight = 0.11 * hScale;
  const lowerLegLen = 0.3 * hScale;
  const upperLegLen = 0.31 * hScale;

  // Torso sum = 0.16 + 0.38 = 0.54 m
  const lowerTorsoH = 0.16 * hScale;
  const upperTorsoH = 0.38 * hScale;

  // Arm sum = 0.24 + 0.26 = 0.50 m (+ 0.16 m custom glove/mitten hand)
  const upperArmLen = 0.24 * hScale;
  const lowerArmLen = 0.26 * hScale;
  const handLen = CRAYBOX_AVATAR_METRICS.hand.y * hScale;

  const lowerLeg: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.leg.x * wScale,
    y: lowerLegLen,
    z: CRAYBOX_AVATAR_METRICS.leg.z * dScale,
  };
  const upperLeg: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.leg.x * wScale,
    y: upperLegLen,
    z: CRAYBOX_AVATAR_METRICS.leg.z * dScale,
  };
  const foot: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.leg.x * wScale,
    y: footHeight,
    z: CRAYBOX_AVATAR_METRICS.leg.z * dScale,
  };

  const lowerTorso: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.torso.x * wScale,
    y: lowerTorsoH,
    z: CRAYBOX_AVATAR_METRICS.torso.z * dScale,
  };
  const upperTorso: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.torso.x * wScale,
    y: upperTorsoH,
    z: CRAYBOX_AVATAR_METRICS.torso.z * dScale,
  };

  const upperArm: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.arm.x * wScale,
    y: upperArmLen,
    z: CRAYBOX_AVATAR_METRICS.arm.z * dScale,
  };
  const lowerArm: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.arm.x * wScale,
    y: lowerArmLen,
    z: CRAYBOX_AVATAR_METRICS.arm.z * dScale,
  };
  const hand: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.hand.x * wScale,
    y: handLen,
    z: CRAYBOX_AVATAR_METRICS.hand.z * dScale,
  };

  const neck: NeckSize = {
    radius: CRAYBOX_AVATAR_METRICS.neck.radius * Math.min(wScale, dScale, headScale),
    height: CRAYBOX_AVATAR_METRICS.neck.height * hScale,
  };

  const head: PartSize = {
    x: CRAYBOX_AVATAR_METRICS.head.x * headScale,
    y: CRAYBOX_AVATAR_METRICS.head.y * headScale,
    z: CRAYBOX_AVATAR_METRICS.head.z * headScale,
  };

  // Bottom-up joint stacking guarantees feet rest at y = 0 and no gaps exist
  const hipY = foot.y + lowerLeg.y + upperLeg.y;
  const waistY = hipY + lowerTorso.y;
  const neckBaseY = waistY + upperTorso.y;
  const neckCenterY = neckBaseY + neck.height / 2;
  const neckY = neckBaseY + neck.height;
  const shoulderX = upperTorso.x / 2 + upperArm.x / 2;
  const shoulderY = neckBaseY - 0.03 * hScale;
  const legOffsetX = CRAYBOX_AVATAR_METRICS.legOffsetX * wScale;

  return {
    lowerTorso,
    upperTorso,
    head,
    neck,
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
    neckBaseY,
    neckCenterY,
    neckY,
    legOffsetX,
    totalHeight: Number((neckY + head.y).toFixed(6)),
  };
}
