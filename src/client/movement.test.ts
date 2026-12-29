import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampOrbitDistance,
  clampOrbitPitch,
  computeCameraRelativeMove,
  computeTargetFacingYaw,
  DEFAULT_MOVEMENT_CONFIG,
  normalizeTouchVector,
  stepJumpVertical,
} from './movement';

const idleInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jumpHeld: false,
  touchX: 0,
  touchY: 0,
};

test('computeCameraRelativeMove maps forward to -Z at yaw 0 and rotates properly', () => {
  const fwd = computeCameraRelativeMove({ ...idleInput, forward: true }, 0, 10);
  assert.ok(Math.abs(fwd.x) < 1e-6);
  assert.ok(Math.abs(fwd.z + 10) < 1e-6);

  const diag = computeCameraRelativeMove({ ...idleInput, forward: true, right: true }, 0, 10);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.z) - 10) < 1e-6);

  // Turned 90° left (yaw = +PI/2): forward points -X
  const turned = computeCameraRelativeMove({ ...idleInput, forward: true }, Math.PI / 2, 10);
  assert.ok(Math.abs(turned.x + 10) < 1e-5);
  assert.ok(Math.abs(turned.z) < 1e-5);
});

test('normalizeTouchVector applies deadzone and clamps unit magnitude', () => {
  assert.deepEqual(normalizeTouchVector(0.02, 0.03), { x: 0, z: 0 });
  const clamped = normalizeTouchVector(2, 0);
  assert.ok(Math.abs(clamped.x - 1) < 1e-6);
  assert.equal(clamped.z, 0);
});

test('stepJumpVertical supports coyote time, jump buffering, and variable jump cut', () => {
  const initial = {
    verticalVelocity: 0,
    coyoteTimer: 0.1,
    jumpBufferTimer: 0,
    grounded: false,
  };
  const jumped = stepJumpVertical(initial, true, false, true, 0.016, DEFAULT_MOVEMENT_CONFIG);
  assert.equal(jumped.jumped, true);
  assert.ok(jumped.next.verticalVelocity > 10);

  const cut = stepJumpVertical(
    { ...jumped.next, grounded: false },
    false,
    true,
    false,
    0.016,
    DEFAULT_MOVEMENT_CONFIG,
  );
  assert.ok(cut.next.verticalVelocity < jumped.next.verticalVelocity * 0.6);
});

test('computeTargetFacingYaw locks to camera when shiftLock is active', () => {
  const locked = computeTargetFacingYaw(true, 1.2, { x: 1, z: 0 }, 0);
  assert.equal(locked, 1.2);

  const freeMoving = computeTargetFacingYaw(false, 1.2, { x: 0, z: -5 }, 0.8);
  assert.ok(Math.abs(freeMoving) < 1e-6);

  const freeIdle = computeTargetFacingYaw(false, 1.2, { x: 0, z: 0 }, 0.8);
  assert.equal(freeIdle, 0.8);
});

test('orbit clamps prevent camera inversion or clipping inside avatar', () => {
  assert.equal(clampOrbitPitch(5), 1.05);
  assert.equal(clampOrbitPitch(-5), -1.25);
  assert.equal(clampOrbitDistance(0.5), 3.2);
  assert.equal(clampOrbitDistance(100), 26);
});
