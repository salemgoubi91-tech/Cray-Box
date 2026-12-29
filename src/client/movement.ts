import { clamp } from '../shared/math';

export interface MoveInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  touchX: number; // -1..1 (right positive)
  touchY: number; // -1..1 (forward positive)
}

export interface HorizontalVector {
  x: number;
  z: number;
}

export interface JumpControllerState {
  verticalVelocity: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  grounded: boolean;
}

export interface MovementConfig {
  walkSpeed: number;
  jumpSpeed: number;
  gravity: number;
  coyoteDuration: number;
  jumpBufferDuration: number;
  jumpCutMultiplier: number;
  maxFallSpeed: number;
}

export const DEFAULT_MOVEMENT_CONFIG: MovementConfig = {
  walkSpeed: 10.5,
  jumpSpeed: 11.4,
  gravity: 26,
  coyoteDuration: 0.12,
  jumpBufferDuration: 0.14,
  jumpCutMultiplier: 0.48,
  maxFallSpeed: 38,
};

export function normalizeTouchVector(rawX: number, rawY: number, deadzone = 0.08): HorizontalVector {
  const len = Math.hypot(rawX, rawY);
  if (len <= deadzone || !Number.isFinite(len)) {
    return { x: 0, z: 0 };
  }
  const scaled = Math.min(1, (len - deadzone) / (1 - deadzone));
  return {
    x: (rawX / len) * scaled,
    z: (rawY / len) * scaled,
  };
}

/**
 * Computes camera-relative XZ movement vector.
 * cameraYaw = 0 faces -Z, matching Three.js default camera orientation.
 */
export function computeCameraRelativeMove(
  input: MoveInputState,
  cameraYaw: number,
  speed: number,
): HorizontalVector {
  const kbX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const kbForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);

  const localX = clamp(kbX + input.touchX, -1, 1);
  const localForward = clamp(kbForward + input.touchY, -1, 1);

  const mag = Math.hypot(localX, localForward);
  if (mag < 0.001) {
    return { x: 0, z: 0 };
  }

  const nx = mag > 1 ? localX / mag : localX;
  const nf = mag > 1 ? localForward / mag : localForward;

  const sinYaw = Math.sin(cameraYaw);
  const cosYaw = Math.cos(cameraYaw);

  // Forward vector is (-sinYaw, 0, -cosYaw), Right vector is (cosYaw, 0, -sinYaw)
  const worldX = -sinYaw * nf + cosYaw * nx;
  const worldZ = -cosYaw * nf - sinYaw * nx;

  return {
    x: worldX * speed,
    z: worldZ * speed,
  };
}

export function stepJumpVertical(
  state: JumpControllerState,
  jumpJustPressed: boolean,
  jumpJustReleased: boolean,
  jumpHeld: boolean,
  dt: number,
  config: MovementConfig = DEFAULT_MOVEMENT_CONFIG,
): { next: JumpControllerState; jumped: boolean } {
  const coyoteTimer = state.grounded
    ? config.coyoteDuration
    : Math.max(0, state.coyoteTimer - dt);

  const jumpBufferTimer = jumpJustPressed
    ? config.jumpBufferDuration
    : Math.max(0, state.jumpBufferTimer - dt);

  let verticalVelocity = state.verticalVelocity;
  let nextCoyote = coyoteTimer;
  let nextBuffer = jumpBufferTimer;
  let jumped = false;

  if (nextBuffer > 0 && nextCoyote > 0) {
    verticalVelocity = config.jumpSpeed;
    nextBuffer = 0;
    nextCoyote = 0;
    jumped = true;
  }

  if (jumpJustReleased && verticalVelocity > 0 && !jumpHeld) {
    verticalVelocity *= config.jumpCutMultiplier;
  }

  if (state.grounded && !jumped && verticalVelocity <= 0) {
    verticalVelocity = -2.0; // slight downward stick for slopes & steps
  } else {
    verticalVelocity = Math.max(
      -config.maxFallSpeed,
      verticalVelocity - config.gravity * dt,
    );
  }

  return {
    next: {
      verticalVelocity,
      coyoteTimer: nextCoyote,
      jumpBufferTimer: nextBuffer,
      grounded: jumped ? false : state.grounded,
    },
    jumped,
  };
}

export function clampOrbitPitch(pitch: number): number {
  return clamp(pitch, -1.25, 1.05);
}

export function clampOrbitDistance(distance: number): number {
  return clamp(distance, 3.2, 26);
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function computeTargetFacingYaw(
  shiftLock: boolean,
  cameraYaw: number,
  moveVec: HorizontalVector,
  currentYaw: number,
): number {
  if (shiftLock) {
    return cameraYaw;
  }
  const speedSq = moveVec.x * moveVec.x + moveVec.z * moveVec.z;
  if (speedSq > 0.04) {
    // Character front faces -Z at yaw = 0
    return Math.atan2(-moveVec.x, -moveVec.z);
  }
  return currentYaw;
}
