import { CHARACTER_LOCOMOTION_THRESHOLDS } from '../../shared/characterConfig';
import { clamp } from '../../shared/math';
import { AvatarAnimationState, RigType } from './schema';

/**
 * Joint names supported by the modular CRAY BOX rig.
 * R6 provides core joints (waist, neck, left/rightShoulder, left/rightHip).
 * R15 additionally provides elbows, knees, and ankles.
 */
export type RigJointName =
  | 'waist'
  | 'neck'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftAnkle'
  | 'rightAnkle';

export const ALL_RIG_JOINT_NAMES: readonly RigJointName[] = [
  'waist',
  'neck',
  'leftShoulder',
  'rightShoulder',
  'leftElbow',
  'rightElbow',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
  'leftAnkle',
  'rightAnkle',
] as const;

export interface EulerOffset {
  x?: number;
  y?: number;
  z?: number;
}

export interface AnimationSample {
  joints: Partial<Record<RigJointName, EulerOffset>>;
  bodyOffsetY?: number;
}

/**
 * Extensible state identifier type. Currently only the 4 core locomotion states
 * ('idle', 'walk', 'run', 'jump') are implemented and registered.
 * Reserved for future registration without changing the core mixer loop:
 * 'fall' | 'climb' | 'swim' | 'emote'.
 */
export type AnimationStateId = AvatarAnimationState | 'fall' | 'climb' | 'swim' | 'emote';

export interface AnimationEvalContext {
  dt: number;
  elapsed: number;
  phase: number;
  horizontalSpeed: number;
  verticalVelocity: number;
  grounded: boolean;
  isPreview: boolean;
  rigType: RigType;
}

export interface AnimationStateDefinition {
  readonly id: AnimationStateId;
  /** Higher priority wins when multiple candidate states match. */
  readonly priority: number;
  readonly compatibleRigs: readonly RigType[];
  readonly affectedJoints: readonly RigJointName[];
  /** Blend-in time constant (seconds). */
  readonly blendInDuration: number;
  /** Blend-out time constant (seconds) when returning unaffected joints to neutral. */
  readonly blendOutDuration: number;
  /** Optional phase advance rate (radians/sec) for cyclic locomotion states. */
  readonly phaseSpeed?: (ctx: AnimationEvalContext) => number;
  evaluate: (ctx: AnimationEvalContext) => AnimationSample;
}

export interface ResolvedJointPose {
  joints: Record<RigJointName, { x: number; y: number; z: number }>;
  bodyOffsetY: number;
}

function createZeroJoints(): Record<RigJointName, { x: number; y: number; z: number }> {
  return {
    waist: { x: 0, y: 0, z: 0 },
    neck: { x: 0, y: 0, z: 0 },
    leftShoulder: { x: 0, y: 0, z: 0 },
    rightShoulder: { x: 0, y: 0, z: 0 },
    leftElbow: { x: 0, y: 0, z: 0 },
    rightElbow: { x: 0, y: 0, z: 0 },
    leftHip: { x: 0, y: 0, z: 0 },
    rightHip: { x: 0, y: 0, z: 0 },
    leftKnee: { x: 0, y: 0, z: 0 },
    rightKnee: { x: 0, y: 0, z: 0 },
    leftAnkle: { x: 0, y: 0, z: 0 },
    rightAnkle: { x: 0, y: 0, z: 0 },
  };
}

function sanitizeFinite(value: number | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function blendRate(durationSeconds: number, dt: number): number {
  const safeDuration = Math.max(0.05, sanitizeFinite(durationSeconds, 0.2));
  const safeDt = Math.max(0, Math.min(0.1, sanitizeFinite(dt, 0)));
  // Smooth exponential damping (~95% settled across durationSeconds, without single-frame snapping)
  const lambda = 3.0 / safeDuration;
  return 1 - Math.exp(-lambda * safeDt);
}

/**
 * Core CRAY BOX animation definitions (original procedural poses).
 * Only the 4 core locomotion states are registered right now: idle, walk, run, jump.
 */
export const IDLE_ANIMATION: AnimationStateDefinition = {
  id: 'idle',
  priority: 0,
  compatibleRigs: ['R6', 'R15'],
  affectedJoints: [
    'waist',
    'neck',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftAnkle',
    'rightAnkle',
  ],
  blendInDuration: 0.26,
  blendOutDuration: 0.2,
  evaluate: ({ elapsed }) => {
    const breath = Math.sin(elapsed * 2.1);
    const sway = Math.sin(elapsed * 1.05);
    const look = Math.sin(elapsed * 0.72) * 0.055;
    return {
      bodyOffsetY: breath * 0.014,
      joints: {
        waist: { x: breath * 0.018, y: sway * 0.015, z: sway * 0.012 },
        neck: { x: breath * 0.022, y: look, z: -sway * 0.01 },
        leftShoulder: { x: breath * 0.035, z: 0.055 + breath * 0.012 },
        rightShoulder: { x: -breath * 0.035, z: -0.055 - breath * 0.012 },
        leftElbow: { x: -0.1 },
        rightElbow: { x: -0.1 },
        leftHip: { x: 0 },
        rightHip: { x: 0 },
        leftKnee: { x: 0 },
        rightKnee: { x: 0 },
        leftAnkle: { x: 0 },
        rightAnkle: { x: 0 },
      },
    };
  },
};

export const WALK_ANIMATION: AnimationStateDefinition = {
  id: 'walk',
  priority: 10,
  compatibleRigs: ['R6', 'R15'],
  affectedJoints: [
    'waist',
    'neck',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftAnkle',
    'rightAnkle',
  ],
  blendInDuration: 0.2,
  blendOutDuration: 0.22,
  phaseSpeed: ({ horizontalSpeed, isPreview }) => {
    const speedRef = isPreview ? 8.5 : horizontalSpeed;
    return clamp(speedRef, 1.5, 13) * 1.06;
  },
  evaluate: ({ phase, horizontalSpeed, isPreview }) => {
    const speedRef = isPreview ? 8.5 : horizontalSpeed;
    const stride = clamp(speedRef / CHARACTER_LOCOMOTION_THRESHOLDS.walkSpeedRef, 0.25, 1.0);
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const hipSwing = s * 0.62 * stride;
    const armSwing = -s * 0.56 * stride;
    const leftKnee = Math.max(0, -s) * 0.48 * stride + Math.max(0, c) * 0.12 * stride;
    const rightKnee = Math.max(0, s) * 0.48 * stride + Math.max(0, -c) * 0.12 * stride;
    const leftAnkle = -hipSwing * 0.24 - leftKnee * 0.18;
    const rightAnkle = hipSwing * 0.24 - rightKnee * 0.18;
    const bob = Math.abs(s) * 0.045 * stride;

    return {
      bodyOffsetY: bob,
      joints: {
        waist: { x: 0.045 * stride, y: -s * 0.075 * stride, z: c * 0.018 * stride },
        neck: { x: -0.025 * stride + Math.sin(phase * 2) * 0.018 * stride, y: s * 0.045 * stride, z: 0 },
        leftShoulder: { x: armSwing, z: 0.06 },
        rightShoulder: { x: -armSwing, z: -0.06 },
        leftElbow: { x: -0.22 * stride - Math.max(0, -armSwing) * 0.22 },
        rightElbow: { x: -0.22 * stride - Math.max(0, armSwing) * 0.22 },
        leftHip: { x: hipSwing },
        rightHip: { x: -hipSwing },
        leftKnee: { x: leftKnee },
        rightKnee: { x: rightKnee },
        leftAnkle: { x: leftAnkle },
        rightAnkle: { x: rightAnkle },
      },
    };
  },
};

export const RUN_ANIMATION: AnimationStateDefinition = {
  id: 'run',
  priority: 20,
  compatibleRigs: ['R6', 'R15'],
  affectedJoints: [
    'waist',
    'neck',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftAnkle',
    'rightAnkle',
  ],
  blendInDuration: 0.18,
  blendOutDuration: 0.22,
  phaseSpeed: ({ horizontalSpeed, isPreview }) => {
    const speedRef = isPreview ? CHARACTER_LOCOMOTION_THRESHOLDS.runSpeedRef : horizontalSpeed;
    return clamp(speedRef, 10, 22) * 0.88;
  },
  evaluate: ({ phase, horizontalSpeed, isPreview }) => {
    const speedRef = isPreview ? 15.5 : horizontalSpeed;
    const drive = clamp(speedRef / CHARACTER_LOCOMOTION_THRESHOLDS.runSpeedRef, 0.72, 1.05);
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const hipSwing = s * 0.84 * drive;
    const armSwing = -s * 0.78 * drive;
    const leftKnee = Math.max(0, -s) * 0.78 * drive + Math.max(0, c) * 0.18 * drive;
    const rightKnee = Math.max(0, s) * 0.78 * drive + Math.max(0, -c) * 0.18 * drive;
    const leftAnkle = -hipSwing * 0.28 - leftKnee * 0.2;
    const rightAnkle = hipSwing * 0.28 - rightKnee * 0.2;
    const bob = Math.abs(s) * 0.085 * drive;

    return {
      bodyOffsetY: bob,
      joints: {
        waist: { x: 0.15 * drive, y: -s * 0.115 * drive, z: c * 0.028 * drive },
        neck: { x: -0.09 * drive + Math.sin(phase * 2) * 0.03 * drive, y: s * 0.075 * drive, z: 0 },
        leftShoulder: { x: armSwing, z: 0.09 },
        rightShoulder: { x: -armSwing, z: -0.09 },
        leftElbow: { x: -0.74 * drive - Math.max(0, -armSwing) * 0.22 },
        rightElbow: { x: -0.74 * drive - Math.max(0, armSwing) * 0.22 },
        leftHip: { x: hipSwing },
        rightHip: { x: -hipSwing },
        leftKnee: { x: leftKnee },
        rightKnee: { x: rightKnee },
        leftAnkle: { x: leftAnkle },
        rightAnkle: { x: rightAnkle },
      },
    };
  },
};

export const JUMP_ANIMATION: AnimationStateDefinition = {
  id: 'jump',
  priority: 40,
  compatibleRigs: ['R6', 'R15'],
  affectedJoints: [
    'waist',
    'neck',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftAnkle',
    'rightAnkle',
  ],
  blendInDuration: 0.17,
  blendOutDuration: 0.22,
  evaluate: ({ verticalVelocity, isPreview }) => {
    // Normalized vertical arc: +1 ascending, 0 apex, -1 falling/landing preparation.
    // Smoothly transitions upward launch into descent readiness without needing a separate state yet.
    const airArc = isPreview ? 0.65 : clamp(verticalVelocity / 11.4, -1, 1);
    const fallFactor = clamp(-airArc, 0, 1);
    const riseFactor = clamp(airArc, 0, 1);

    const shoulderRaise = -0.82 * riseFactor - 1.15 * fallFactor * 0.55 - 0.35;
    const shoulderOut = 0.14 + 0.28 * fallFactor;

    const leftHip = -0.44 * riseFactor + 0.14 * fallFactor;
    const rightHip = 0.34 * riseFactor - 0.22 * fallFactor;
    const leftKnee = 0.58 * riseFactor + 0.32 * fallFactor;
    const rightKnee = 0.26 * riseFactor + 0.44 * fallFactor;

    return {
      bodyOffsetY: 0,
      joints: {
        waist: { x: 0.05 * riseFactor - 0.08 * fallFactor, y: 0, z: 0 },
        neck: { x: -0.08 * riseFactor + 0.12 * fallFactor, y: 0, z: 0 },
        leftShoulder: { x: shoulderRaise, z: shoulderOut },
        rightShoulder: { x: shoulderRaise, z: -shoulderOut },
        leftElbow: { x: -0.48 * riseFactor - 0.32 * fallFactor },
        rightElbow: { x: -0.48 * riseFactor - 0.32 * fallFactor },
        leftHip: { x: leftHip },
        rightHip: { x: rightHip },
        leftKnee: { x: leftKnee },
        rightKnee: { x: rightKnee },
        leftAnkle: { x: -0.25 * riseFactor + 0.16 * fallFactor },
        rightAnkle: { x: 0.2 * riseFactor + 0.1 * fallFactor },
      },
    };
  },
};

export class AnimationRegistry {
  private readonly definitions = new Map<AnimationStateId, AnimationStateDefinition>();

  public register(def: AnimationStateDefinition): void {
    this.definitions.set(def.id, def);
  }

  public get(id: AnimationStateId): AnimationStateDefinition | undefined {
    return this.definitions.get(id);
  }

  public list(): AnimationStateDefinition[] {
    return Array.from(this.definitions.values());
  }

  /**
   * Resolves the highest-priority compatible animation from candidate IDs.
   */
  public resolve(
    candidates: readonly AnimationStateId[],
    rigType: RigType,
  ): AnimationStateDefinition {
    let best: AnimationStateDefinition | null = null;
    for (const id of candidates) {
      const def = this.definitions.get(id);
      if (!def || !def.compatibleRigs.includes(rigType)) continue;
      if (!best || def.priority >= best.priority) {
        best = def;
      }
    }
    return best ?? IDLE_ANIMATION;
  }
}

export function createDefaultAnimationRegistry(): AnimationRegistry {
  const registry = new AnimationRegistry();
  registry.register(IDLE_ANIMATION);
  registry.register(WALK_ANIMATION);
  registry.register(RUN_ANIMATION);
  registry.register(JUMP_ANIMATION);
  return registry;
}

/**
 * Stateful mixer that blends smoothly between registered animation states using
 * each state's blendInDuration / blendOutDuration and guarantees every joint
 * not driven by the active state smoothly returns to zero with no NaN values.
 */
export class AvatarAnimationMixer {
  public readonly registry: AnimationRegistry;
  private readonly currentPose: ResolvedJointPose = {
    joints: createZeroJoints(),
    bodyOffsetY: 0,
  };
  private activeId: AnimationStateId = 'idle';
  private phase = 0;

  constructor(registry: AnimationRegistry = createDefaultAnimationRegistry()) {
    this.registry = registry;
  }

  public getActiveStateId(): AnimationStateId {
    return this.activeId;
  }

  public getCurrentPose(): ResolvedJointPose {
    return this.currentPose;
  }

  public reset(): void {
    this.activeId = 'idle';
    this.phase = 0;
    this.currentPose.bodyOffsetY = 0;
    for (const name of ALL_RIG_JOINT_NAMES) {
      this.currentPose.joints[name].x = 0;
      this.currentPose.joints[name].y = 0;
      this.currentPose.joints[name].z = 0;
    }
  }

  public selectLocomotionCandidates(
    horizontalSpeed: number,
    grounded: boolean,
    previewAnim?: AvatarAnimationState | null,
    extraCandidates?: readonly AnimationStateId[],
  ): AnimationStateId[] {
    const list: AnimationStateId[] = ['idle'];
    if (previewAnim) {
      list.push(previewAnim);
      return list;
    }
    const speed = sanitizeFinite(horizontalSpeed, 0);
    if (!grounded) {
      list.push('jump');
    } else if (speed > CHARACTER_LOCOMOTION_THRESHOLDS.runSpeedMin) {
      list.push('run');
    } else if (speed > CHARACTER_LOCOMOTION_THRESHOLDS.walkSpeedMin) {
      list.push('walk');
    }
    if (extraCandidates) {
      for (const extra of extraCandidates) {
        list.push(extra);
      }
    }
    return list;
  }

  public step(opts: {
    dt: number;
    horizontalSpeed: number;
    grounded: boolean;
    verticalVelocity: number;
    elapsed: number;
    rigType: RigType;
    previewAnim?: AvatarAnimationState | null;
    extraCandidates?: readonly AnimationStateId[];
  }): { stateId: AnimationStateId; pose: ResolvedJointPose } {
    const safeDt = clamp(sanitizeFinite(opts.dt, 0.016), 0, 0.1);
    const safeSpeed = Math.max(0, sanitizeFinite(opts.horizontalSpeed, 0));
    const safeVy = sanitizeFinite(opts.verticalVelocity, 0);
    const safeElapsed = sanitizeFinite(opts.elapsed, 0);

    const candidates = this.selectLocomotionCandidates(
      safeSpeed,
      opts.grounded,
      opts.previewAnim,
      opts.extraCandidates,
    );
    const nextDef = this.registry.resolve(candidates, opts.rigType);
    const prevDef = this.registry.get(this.activeId) ?? IDLE_ANIMATION;

    // Track continuous cyclic phase so switching walk <-> run never snaps legs backward
    const evalCtx: AnimationEvalContext = {
      dt: safeDt,
      elapsed: safeElapsed,
      phase: this.phase,
      horizontalSpeed: safeSpeed,
      verticalVelocity: safeVy,
      grounded: opts.grounded,
      isPreview: Boolean(opts.previewAnim),
      rigType: opts.rigType,
    };

    if (nextDef.phaseSpeed) {
      this.phase += safeDt * sanitizeFinite(nextDef.phaseSpeed(evalCtx), 0);
      if (this.phase > Math.PI * 200 || !Number.isFinite(this.phase)) {
        this.phase %= Math.PI * 2;
      }
      evalCtx.phase = this.phase;
    }

    const sample = nextDef.evaluate(evalCtx);
    const alphaIn = blendRate(nextDef.blendInDuration, safeDt);
    const alphaOut = blendRate(prevDef.blendOutDuration, safeDt);
    const affected = new Set<RigJointName>(nextDef.affectedJoints);

    for (const jointName of ALL_RIG_JOINT_NAMES) {
      const target = affected.has(jointName) ? sample.joints[jointName] : undefined;
      const cur = this.currentPose.joints[jointName];
      const tx = target ? sanitizeFinite(target.x, 0) : 0;
      const ty = target ? sanitizeFinite(target.y, 0) : 0;
      const tz = target ? sanitizeFinite(target.z, 0) : 0;
      const alpha = target !== undefined ? alphaIn : alphaOut;

      cur.x += (tx - cur.x) * alpha;
      cur.y += (ty - cur.y) * alpha;
      cur.z += (tz - cur.z) * alpha;

      // Guard against NaN or tiny denormal residue after blend-out
      if (!Number.isFinite(cur.x) || Math.abs(cur.x) < 1e-6) cur.x = 0;
      if (!Number.isFinite(cur.y) || Math.abs(cur.y) < 1e-6) cur.y = 0;
      if (!Number.isFinite(cur.z) || Math.abs(cur.z) < 1e-6) cur.z = 0;
    }

    const targetOffsetY = sanitizeFinite(sample.bodyOffsetY, 0);
    const offsetAlpha = nextDef.id === 'idle' || prevDef.id !== nextDef.id ? alphaOut : alphaIn;
    this.currentPose.bodyOffsetY += (targetOffsetY - this.currentPose.bodyOffsetY) * offsetAlpha;
    if (!Number.isFinite(this.currentPose.bodyOffsetY) || Math.abs(this.currentPose.bodyOffsetY) < 1e-6) {
      this.currentPose.bodyOffsetY = 0;
    }

    this.activeId = nextDef.id;
    return {
      stateId: nextDef.id,
      pose: this.currentPose,
    };
  }
}
