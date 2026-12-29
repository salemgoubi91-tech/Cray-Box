import { MovementViolation } from '../src/shared/mpProtocol.ts';
import { Vec3 } from '../src/shared/math.ts';

export interface MovementValidationLimits {
  walkSpeed: number;
  runSpeed: number;
  jumpSpeed: number;
  gravity: number;
  speedToleranceFactor: number;
  teleportThresholdBase: number;
  maxAirClimbGrace: number;
  noclipTolerance: number;
  maxWorldRadius: number;
  minY: number;
  maxY: number;
}

export const DEFAULT_MOVEMENT_LIMITS: MovementValidationLimits = {
  walkSpeed: 10.5,
  runSpeed: 16.0,
  jumpSpeed: 11.4,
  gravity: 26.0,
  speedToleranceFactor: 1.32,
  teleportThresholdBase: 2.4,
  maxAirClimbGrace: 1.1,
  noclipTolerance: 1.35,
  maxWorldRadius: 160,
  minY: -22,
  maxY: 120,
};

export interface PlayerMoveSnapshot {
  pos: Vec3;
  vy: number;
  grounded: boolean;
  airTime: number;
}

export interface MovementValidationInput {
  prev: PlayerMoveSnapshot;
  claimed: Vec3;
  physicsResult: Vec3;
  dt: number;
  running: boolean;
  jumpedThisTick: boolean;
  limits?: MovementValidationLimits;
}

export interface MovementValidationResult {
  valid: boolean;
  violation: MovementViolation;
  authoritativePos: Vec3;
  horizontalSpeed: number;
  deltaDist: number;
}

function isFiniteVec3(v: Vec3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

/**
 * Pure server-side movement cheat detector:
 * checks finite bounds, teleport spikes, speed hacks, sustained flying/jump abuse,
 * and noclip divergence against the server Rapier3D physics step.
 */
export function validatePlayerMovement(input: MovementValidationInput): MovementValidationResult {
  const limits = input.limits ?? DEFAULT_MOVEMENT_LIMITS;
  const { prev, claimed, physicsResult, dt, jumpedThisTick } = input;
  const safeDt = Math.max(0.01, Math.min(0.25, dt));

  if (!isFiniteVec3(claimed) || !isFiniteVec3(prev.pos) || !isFiniteVec3(physicsResult)) {
    return {
      valid: false,
      violation: 'invalid_coords',
      authoritativePos: { ...prev.pos },
      horizontalSpeed: 0,
      deltaDist: 0,
    };
  }

  // World bounds check
  const horizRadius = Math.hypot(claimed.x, claimed.z);
  if (horizRadius > limits.maxWorldRadius || claimed.y < limits.minY || claimed.y > limits.maxY) {
    return {
      valid: false,
      violation: 'oob',
      authoritativePos: { ...physicsResult },
      horizontalSpeed: 0,
      deltaDist: Math.hypot(claimed.x - prev.pos.x, claimed.y - prev.pos.y, claimed.z - prev.pos.z),
    };
  }

  const dx = claimed.x - prev.pos.x;
  const dy = claimed.y - prev.pos.y;
  const dz = claimed.z - prev.pos.z;
  const horizDist = Math.hypot(dx, dz);
  const deltaDist = Math.hypot(dx, dy, dz);
  const horizontalSpeed = horizDist / safeDt;

  // 1. Teleport spike check (single huge jump in X/Y/Z)
  const maxStepDist =
    limits.runSpeed * limits.speedToleranceFactor * safeDt + limits.teleportThresholdBase;
  if (deltaDist > maxStepDist) {
    return {
      valid: false,
      violation: 'teleport',
      authoritativePos: { ...physicsResult },
      horizontalSpeed,
      deltaDist,
    };
  }

  // 2. Horizontal speed hack check (respects brief sprint transitions & minor Rapier seam drift)
  const maxAllowedSpeed = limits.runSpeed * limits.speedToleranceFactor;
  const maxAllowedHoriz = maxAllowedSpeed * safeDt + 0.45;
  if (horizDist > maxAllowedHoriz && horizDist > 0.65) {
    return {
      valid: false,
      violation: 'speed',
      authoritativePos: { ...physicsResult },
      horizontalSpeed,
      deltaDist,
    };
  }

  // 3. Gravity / Jump fly-hack check
  const maxUpwardSpeed = jumpedThisTick
    ? limits.jumpSpeed * 1.25
    : Math.max(0, prev.vy) + limits.jumpSpeed * 0.35;
  const maxAllowedDy = prev.grounded
    ? limits.jumpSpeed * safeDt + limits.maxAirClimbGrace
    : maxUpwardSpeed * safeDt + limits.maxAirClimbGrace;
  if (dy > maxAllowedDy && !prev.grounded && prev.airTime > 0.18) {
    return {
      valid: false,
      violation: 'gravity',
      authoritativePos: { ...physicsResult },
      horizontalSpeed,
      deltaDist,
    };
  }

  // 4. Noclip check against server Rapier3D physics collider movement
  const noclipDiff = Math.hypot(
    claimed.x - physicsResult.x,
    claimed.y - physicsResult.y,
    claimed.z - physicsResult.z,
  );
  if (noclipDiff > limits.noclipTolerance) {
    return {
      valid: false,
      violation: 'noclip',
      authoritativePos: { ...physicsResult },
      horizontalSpeed,
      deltaDist,
    };
  }

  return {
    valid: true,
    violation: 'ok',
    authoritativePos: { ...physicsResult },
    horizontalSpeed,
    deltaDist,
  };
}
