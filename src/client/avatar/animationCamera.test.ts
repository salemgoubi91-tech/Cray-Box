import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_RIG_JOINT_NAMES,
  AvatarAnimationMixer,
  createDefaultAnimationRegistry,
} from './animationRegistry';
import { computeR15Layout, computeR6Layout, CRAYBOX_AVATAR_METRICS } from './rigLayout';
import { DEFAULT_AVATAR_CONFIG } from './schema';
import {
  AVATAR_SCALE_BOUNDS,
  CHARACTER_COLLIDER_DIMENSIONS,
  deriveBoundedColliderDimensions,
} from '../../shared/characterConfig';
import { computeAvatarCameraFraming } from '../cameraFraming';
import { CHARACTER_DIMENSIONS } from '../physicsWorld';
import { SERVER_CHARACTER_DIMENSIONS } from '../../../server/serverPhysics';

function assertPoseFinite(pose: ReturnType<AvatarAnimationMixer['getCurrentPose']>, label: string): void {
  assert.ok(Number.isFinite(pose.bodyOffsetY), `${label}: bodyOffsetY must be finite`);
  for (const joint of ALL_RIG_JOINT_NAMES) {
    const r = pose.joints[joint];
    assert.ok(Number.isFinite(r.x), `${label}: ${joint}.x must be finite`);
    assert.ok(Number.isFinite(r.y), `${label}: ${joint}.y must be finite`);
    assert.ok(Number.isFinite(r.z), `${label}: ${joint}.z must be finite`);
  }
}

test('shared character config enforces exact client/server Rapier capsule parity and bounds malicious scales', () => {
  assert.equal(CHARACTER_DIMENSIONS, CHARACTER_COLLIDER_DIMENSIONS);
  assert.equal(SERVER_CHARACTER_DIMENSIONS, CHARACTER_COLLIDER_DIMENSIONS);

  const canonical = deriveBoundedColliderDimensions(DEFAULT_AVATAR_CONFIG.scales);
  assert.deepEqual(canonical, CHARACTER_COLLIDER_DIMENSIONS);
  assert.ok(Math.abs(2 * canonical.halfHeight + 2 * canonical.radius - 1.75) < 1e-6);
  assert.ok(Math.abs(canonical.feetToCenter - canonical.totalHeight / 2) < 1e-6);

  // Untrusted extreme / NaN values must be clamped strictly to AVATAR_SCALE_BOUNDS
  const malicious = deriveBoundedColliderDimensions({
    height: 999,
    width: -50,
    depth: Number.NaN,
    head: Infinity,
    proportion: 5,
    bodyType: -1,
  });
  const maxExpected = deriveBoundedColliderDimensions({
    height: AVATAR_SCALE_BOUNDS.height[1],
    width: AVATAR_SCALE_BOUNDS.width[0],
    depth: 1,
    head: 1,
    proportion: AVATAR_SCALE_BOUNDS.proportion[1],
    bodyType: AVATAR_SCALE_BOUNDS.bodyType[0],
  });
  assert.deepEqual(malicious, maxExpected);
});

test('default animation registry exposes exactly the 4 core states and supports runtime extension', () => {
  const registry = createDefaultAnimationRegistry();
  const ids = registry.list().map((d) => d.id).sort();
  assert.deepEqual(ids, ['idle', 'jump', 'run', 'walk']);

  // Verify extensibility: registering a higher-priority future state works without editing core loop
  registry.register({
    id: 'emote',
    priority: 70,
    compatibleRigs: ['R6', 'R15'],
    affectedJoints: ['rightShoulder'],
    blendInDuration: 0.08,
    blendOutDuration: 0.12,
    evaluate: () => ({ joints: { rightShoulder: { x: -2.2, z: -0.4 } } }),
  });

  const resolved = registry.resolve(['idle', 'walk', 'jump', 'emote'], 'R15');
  assert.equal(resolved.id, 'emote');

  // Verify joints NOT affected by custom state smoothly return to zero
  const mixer = new AvatarAnimationMixer(registry);
  for (let i = 0; i < 40; i++) {
    mixer.step({
      dt: 1 / 60,
      horizontalSpeed: 15,
      grounded: true,
      verticalVelocity: 0,
      elapsed: i / 60,
      rigType: 'R15',
    });
  }
  for (let i = 0; i < 45; i++) {
    const out = mixer.step({
      dt: 1 / 60,
      horizontalSpeed: 0,
      grounded: true,
      verticalVelocity: 0,
      elapsed: 1 + i / 60,
      rigType: 'R15',
      extraCandidates: ['emote'],
    });
    assertPoseFinite(out.pose, `emote step ${i}`);
  }
  const pose = mixer.getCurrentPose();
  assert.ok(pose.joints.rightShoulder.x < -1.8, 'active emote joint should reach target pose');
  assert.ok(Math.abs(pose.joints.leftHip.x) < 0.01, 'unaffected hip must blend cleanly back to zero');
  assert.ok(Math.abs(pose.joints.waist.y) < 0.01, 'unaffected waist.y must blend cleanly back to zero');
});

test('Idle / Walk / Run / Jump transitions stay smooth, finite, and leave no stuck rotations on R6 and R15', () => {
  for (const rigType of ['R6', 'R15'] as const) {
    const mixer = new AvatarAnimationMixer();
    const dt = 1 / 60;
    let t = 0;

    const runPhase = (
      frames: number,
      speed: number,
      grounded: boolean,
      vyFn: (i: number) => number,
      expectedState: 'idle' | 'walk' | 'run' | 'jump',
    ) => {
      let maxJumpDelta = 0;
      for (let i = 0; i < frames; i++) {
        const before = structuredClone(mixer.getCurrentPose());
        const out = mixer.step({
          dt,
          horizontalSpeed: speed,
          grounded,
          verticalVelocity: vyFn(i),
          elapsed: t,
          rigType,
        });
        t += dt;
        assert.equal(out.stateId, expectedState, `${rigType} should be in ${expectedState}`);
        assertPoseFinite(out.pose, `${rigType} ${expectedState}#${i}`);
        for (const joint of ALL_RIG_JOINT_NAMES) {
          const dx = Math.abs(out.pose.joints[joint].x - before.joints[joint].x);
          const dy = Math.abs(out.pose.joints[joint].y - before.joints[joint].y);
          const dz = Math.abs(out.pose.joints[joint].z - before.joints[joint].z);
          maxJumpDelta = Math.max(maxJumpDelta, dx, dy, dz);
        }
      }
      // Single-frame angular delta must remain smooth (no snapping!)
      assert.ok(
        maxJumpDelta < 0.65,
        `${rigType} ${expectedState} had abrupt joint snap: ${maxJumpDelta.toFixed(3)} rad`,
      );
    };

    runPhase(30, 0, true, () => 0, 'idle');
    runPhase(40, 8.5, true, () => 0, 'walk');
    const walkHipAmp = Math.abs(mixer.getCurrentPose().joints.leftHip.x) + Math.abs(mixer.getCurrentPose().joints.rightHip.x);
    assert.ok(walkHipAmp > 0.05, `${rigType} walk must move legs`);

    runPhase(40, 15.5, true, () => 0, 'run');
    assert.ok(Math.abs(mixer.getCurrentPose().joints.waist.x) > 0.08, `${rigType} run leans forward`);

    // Jump ascent -> apex -> descent smooth arc
    runPhase(35, 6, false, (i) => 11.4 - i * 0.65, 'jump');
    assert.ok(mixer.getCurrentPose().joints.leftShoulder.x < -0.25, `${rigType} jump raises arms`);

    // Return to idle — verify no stuck knee/elbow/hip/waist/ankle rotation
    runPhase(90, 0, true, () => 0, 'idle');
    const settled = mixer.getCurrentPose();
    assert.ok(Math.abs(settled.joints.leftHip.x) < 0.01, `${rigType} leftHip must settle to 0`);
    assert.ok(Math.abs(settled.joints.rightHip.x) < 0.01, `${rigType} rightHip must settle to 0`);
    assert.ok(Math.abs(settled.joints.leftKnee.x) < 0.01, `${rigType} leftKnee must settle to 0`);
    assert.ok(Math.abs(settled.joints.leftAnkle.x) < 0.01, `${rigType} leftAnkle must settle to 0`);
    assert.ok(Math.abs(settled.joints.waist.y) < 0.03, `${rigType} waist.y must settle near neutral`);
  }
});

test('camera framing scales with avatar height/width, aims at mid-chest, and never clips the head', () => {
  const r6 = computeR6Layout();
  const minR15 = computeR15Layout({
    height: AVATAR_SCALE_BOUNDS.height[0],
    width: AVATAR_SCALE_BOUNDS.width[0],
    depth: AVATAR_SCALE_BOUNDS.depth[0],
    head: AVATAR_SCALE_BOUNDS.head[0],
    proportion: 0,
    bodyType: 0,
  });
  const maxR15 = computeR15Layout({
    height: AVATAR_SCALE_BOUNDS.height[1],
    width: AVATAR_SCALE_BOUNDS.width[1],
    depth: AVATAR_SCALE_BOUNDS.depth[1],
    head: AVATAR_SCALE_BOUNDS.head[1],
    proportion: 1,
    bodyType: 1,
  });

  const fovDeg = 58;
  const tanHalfFov = Math.tan(((fovDeg * Math.PI) / 180) / 2);

  const fMin = computeAvatarCameraFraming({
    height: minR15.totalHeight,
    width: minR15.upperTorso.x,
    fovDeg,
    isNarrow: false,
  });
  const fDef = computeAvatarCameraFraming({
    height: r6.totalHeight,
    width: CRAYBOX_AVATAR_METRICS.torso.x,
    fovDeg,
    isNarrow: false,
  });
  const fMax = computeAvatarCameraFraming({
    height: maxR15.totalHeight,
    width: maxR15.upperTorso.x,
    fovDeg,
    isNarrow: false,
  });

  // Default 1.75 m camera target sits around mid-chest/shoulders (0.72..1.26), NOT above head!
  assert.ok(fDef.playTargetY >= r6.hipY && fDef.playTargetY <= r6.neckBaseY);
  assert.ok(fDef.playTargetY < r6.totalHeight);

  // Orbit distance scales smoothly upward with avatar height
  assert.ok(fMin.defaultDistance < fDef.defaultDistance);
  assert.ok(fDef.defaultDistance < fMax.defaultDistance);
  assert.ok(fMin.playTargetY < fDef.playTargetY && fDef.playTargetY < fMax.playTargetY);

  // Head + crest top fits inside vertical view frustum even at minDistance
  for (const [label, h, f] of [
    ['min', minR15.totalHeight, fMin],
    ['default', r6.totalHeight, fDef],
    ['max', maxR15.totalHeight, fMax],
  ] as const) {
    assert.ok(f.defaultDistance >= f.minDistance && f.defaultDistance <= f.maxDistance);
    const halfViewHeightAtMin = f.minDistance * tanHalfFov;
    const headTopAboveTarget = h * 1.08 - f.playTargetY;
    assert.ok(
      headTopAboveTarget < halfViewHeightAtMin,
      `${label}: head clips at minDistance (${headTopAboveTarget} >= ${halfViewHeightAtMin})`,
    );
  }
});
