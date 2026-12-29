/**
 * Single source of truth for canonical CRAY BOX character dimensions and
 * Rapier capsule collider sizing shared by both client and server.
 *
 * Coordinate systems:
 * - Blender authoring: +Z up, feet on Z = 0.
 * - Three.js / Rapier runtime: +Y up, -Y gravity, character forward -Z, feet on Y = 0.
 *
 * Vertical sum check (exact): 0.72 (leg) + 0.54 (torso) + 0.05 (neck) + 0.44 (head) = 1.75 m.
 * Note: Camera framing logic is intentionally client-only and must NOT live here.
 */

export interface PartDimensions {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface NeckDimensions {
  readonly radius: number;
  readonly height: number;
}

export interface CharacterColliderDimensions {
  readonly radius: number;
  readonly halfHeight: number;
  readonly totalHeight: number;
  readonly feetToCenter: number;
}

export interface CharacterScaleBounds {
  readonly height: readonly [number, number];
  readonly width: readonly [number, number];
  readonly depth: readonly [number, number];
  readonly head: readonly [number, number];
  readonly proportion: readonly [number, number];
  readonly bodyType: readonly [number, number];
}

export interface RawCharacterScales {
  height: number;
  width: number;
  depth: number;
  head: number;
  proportion: number;
  bodyType: number;
}

export const AVATAR_SCALE_BOUNDS: CharacterScaleBounds = {
  height: [0.8, 1.25],
  width: [0.75, 1.2],
  depth: [0.75, 1.2],
  head: [0.8, 1.3],
  proportion: [0, 1],
  bodyType: [0, 1],
} as const;

export const CRAYBOX_AVATAR_METRICS = {
  leg: { x: 0.21, y: 0.72, z: 0.21 } as PartDimensions,
  /** Slight stance gap between legs (torso width 0.48 => inner gap 0.06, outer edges flush at ±0.24). */
  legOffsetX: 0.135,
  torso: { x: 0.48, y: 0.54, z: 0.24 } as PartDimensions,
  arm: { x: 0.15, y: 0.5, z: 0.15 } as PartDimensions,
  /** Custom CRAY BOX glove/mitten (~0.16 m tall). */
  hand: { x: 0.155, y: 0.16, z: 0.155 } as PartDimensions,
  neck: { radius: 0.07, height: 0.05 } as NeckDimensions,
  /** Width (X) = 0.40, depth (Z) = 0.38, height (Y) = 0.44. */
  head: { x: 0.4, y: 0.44, z: 0.38 } as PartDimensions,
  totalHeight: 1.75,
} as const;

export const CRAYBOX_AVATAR_PALETTE = {
  torsoAndArms: '#ff3b5c',
  legs: '#1d202a',
  legStripe: '#00e5ff',
  headAndHands: '#f2efeb',
  crest: '#00e5ff',
  visor: '#171b24',
  visorGlow: '#e8fbff',
} as const;

/**
 * Canonical Rapier capsule collider for the 1.75 m default character:
 * - Torso half-width = 0.24, legs outer edge = 0.24, head half-depth = 0.19, arm outer span = 0.39.
 * - radius = 0.34 gives clean enclosure with forgiving doorway/ramp clearance.
 * - totalHeight = 2 * halfHeight + 2 * radius = 2 * 0.535 + 2 * 0.34 = 1.75 m.
 * - feetToCenter = halfHeight + radius = totalHeight / 2 = 0.875 m.
 */
export const CHARACTER_COLLIDER_DIMENSIONS: CharacterColliderDimensions = {
  radius: 0.34,
  halfHeight: 0.535,
  totalHeight: 1.75,
  feetToCenter: 0.875,
} as const;

/**
 * Shared movement thresholds used for animation state selection across client & server.
 */
export const CHARACTER_LOCOMOTION_THRESHOLDS = {
  walkSpeedMin: 0.35,
  runSpeedMin: 12.2,
  walkSpeedRef: 10.5,
  runSpeedRef: 16.0,
} as const;

function clampBound(value: number, range: readonly [number, number], fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(range[0], Math.min(range[1], value));
}

/**
 * Clamps avatar scales to trusted bounds so neither client nor server can ever
 * produce degenerate, negative, or oversized collider geometry.
 */
export function clampAvatarScales(raw: Partial<RawCharacterScales> | undefined): RawCharacterScales {
  return {
    height: clampBound(raw?.height ?? 1, AVATAR_SCALE_BOUNDS.height, 1),
    width: clampBound(raw?.width ?? 1, AVATAR_SCALE_BOUNDS.width, 1),
    depth: clampBound(raw?.depth ?? 1, AVATAR_SCALE_BOUNDS.depth, 1),
    head: clampBound(raw?.head ?? 1, AVATAR_SCALE_BOUNDS.head, 1),
    proportion: clampBound(raw?.proportion ?? 0, AVATAR_SCALE_BOUNDS.proportion, 0),
    bodyType: clampBound(raw?.bodyType ?? 0, AVATAR_SCALE_BOUNDS.bodyType, 0),
  };
}

/**
 * Derives bounded Rapier capsule dimensions purely from server-trusted avatar scales.
 * At default scales (1,1,1,1,0,0) this returns the exact canonical CHARACTER_COLLIDER_DIMENSIONS.
 */
export function deriveBoundedColliderDimensions(
  rawScales?: Partial<RawCharacterScales>,
): CharacterColliderDimensions {
  const s = clampAvatarScales(rawScales);
  const propSlender = 1 - s.proportion * 0.14;
  const bodyBulk = 1 + s.bodyType * 0.16;
  const wScale = s.width * propSlender * bodyBulk;
  const dScale = s.depth * (1 - s.proportion * 0.08) * (1 + s.bodyType * 0.12);
  const hScale = s.height * (1 + s.proportion * 0.08);

  const legsH = CRAYBOX_AVATAR_METRICS.leg.y * hScale;
  const torsoH = CRAYBOX_AVATAR_METRICS.torso.y * hScale;
  const neckH = CRAYBOX_AVATAR_METRICS.neck.height * hScale;
  const headH = CRAYBOX_AVATAR_METRICS.head.y * s.head;
  const totalHeight = Number((legsH + torsoH + neckH + headH).toFixed(6));

  const torsoHalfW = (CRAYBOX_AVATAR_METRICS.torso.x * wScale) / 2;
  const headHalfD = (CRAYBOX_AVATAR_METRICS.head.z * s.head) / 2;
  const baseRadius = 0.34 * Math.max(wScale, dScale, 0.9);
  const minSafeRadius = Math.max(torsoHalfW, headHalfD) + 0.06;
  const rawRadius = Math.max(baseRadius, minSafeRadius);
  const radius = Number(Math.min(rawRadius, totalHeight * 0.45).toFixed(6));
  const halfHeight = Number(Math.max(0.05, (totalHeight - 2 * radius) / 2).toFixed(6));
  const feetToCenter = Number((halfHeight + radius).toFixed(6));

  return {
    radius,
    halfHeight,
    totalHeight: Number((2 * halfHeight + 2 * radius).toFixed(6)),
    feetToCenter,
  };
}
