import RAPIER from '@dimforge/rapier3d-compat';
import { DataModel } from '../scene-format/datamodel';
import { PartNode, SpawnLocationNode } from '../scene-format/schema';
import { Vec3 } from '../shared/math';
import { log } from '../shared/logger';

let rapierReadyPromise: Promise<void> | null = null;

export function ensureRapierInitialized(): Promise<void> {
  if (!rapierReadyPromise) {
    rapierReadyPromise = RAPIER.init().then(() => {
      log('info', 'physics', 'Rapier3D WASM initialized');
    });
  }
  return rapierReadyPromise;
}

export interface DynamicBodyBinding {
  partId: string;
  body: RAPIER.RigidBody;
}

export interface CharacterDimensions {
  radius: number;
  halfHeight: number;
  totalHeight: number;
  feetToCenter: number;
}

export const CHARACTER_DIMENSIONS: CharacterDimensions = {
  radius: 0.45,
  halfHeight: 0.65,
  totalHeight: 2.2,
  feetToCenter: 1.1,
};

function eulerToQuat(rot: Vec3): { x: number; y: number; z: number; w: number } {
  const c1 = Math.cos(rot.x / 2);
  const c2 = Math.cos(rot.y / 2);
  const c3 = Math.cos(rot.z / 2);
  const s1 = Math.sin(rot.x / 2);
  const s2 = Math.sin(rot.y / 2);
  const s3 = Math.sin(rot.z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };
}

function buildColliderDesc(part: PartNode): RAPIER.ColliderDesc {
  const hx = Math.max(0.05, part.size.x / 2);
  const hy = Math.max(0.05, part.size.y / 2);
  const hz = Math.max(0.05, part.size.z / 2);

  if (part.shape === 'sphere') {
    const radius = Math.max(0.05, Math.min(hx, hy, hz));
    return RAPIER.ColliderDesc.ball(radius);
  }
  if (part.shape === 'cylinder') {
    const radius = Math.max(0.05, (hx + hz) / 2);
    return RAPIER.ColliderDesc.cylinder(hy, radius);
  }
  return RAPIER.ColliderDesc.cuboid(hx, hy, hz);
}

export class PhysicsWorld {
  public readonly world: RAPIER.World;
  public readonly characterController: RAPIER.KinematicCharacterController;
  public readonly playerBody: RAPIER.RigidBody;
  public readonly playerCollider: RAPIER.Collider;
  public readonly dynamicBindings: DynamicBodyBinding[] = [];

  private readonly staticBodyHandles: Set<number> = new Set();

  constructor(model: DataModel, spawnPosition: Vec3) {
    const gravity = model.environment.gravity;
    this.world = new RAPIER.World({ x: 0, y: -gravity, z: 0 });

    // Build static & dynamic colliders from DataModel
    for (const node of model.toDocument().nodes) {
      if (node.className === 'SpawnLocation') {
        this.addSpawnCollider(node);
      } else if (node.className === 'Part' && node.canCollide) {
        this.addPartCollider(node);
      }
    }

    // Create kinematic character body & capsule collider
    const playerDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawnPosition.x,
      spawnPosition.y + CHARACTER_DIMENSIONS.feetToCenter,
      spawnPosition.z,
    );
    this.playerBody = this.world.createRigidBody(playerDesc);
    const capsule = RAPIER.ColliderDesc.capsule(
      CHARACTER_DIMENSIONS.halfHeight,
      CHARACTER_DIMENSIONS.radius,
    )
      .setFriction(0.0)
      .setRestitution(0.0);
    this.playerCollider = this.world.createCollider(capsule, this.playerBody);

    // KinematicCharacterController with autostep, ground snap, and dynamic push impulses
    const controller = this.world.createCharacterController(0.04);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.enableAutostep(0.45, 0.25, true);
    controller.enableSnapToGround(0.32);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    controller.setApplyImpulsesToDynamicBodies(true);
    controller.setCharacterMass(65);
    this.characterController = controller;

    // Warm one empty step so queries see all colliders immediately
    this.world.step();
  }

  private addSpawnCollider(spawn: SpawnLocationNode): void {
    if (!spawn.canCollide) return;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(spawn.position.x, spawn.position.y, spawn.position.z)
        .setRotation(eulerToQuat(spawn.rotation)),
    );
    this.staticBodyHandles.add(body.handle);
    const collider = RAPIER.ColliderDesc.cuboid(
      spawn.size.x / 2,
      spawn.size.y / 2,
      spawn.size.z / 2,
    )
      .setFriction(0.75)
      .setRestitution(0.0);
    this.world.createCollider(collider, body);
  }

  private addPartCollider(part: PartNode): void {
    const q = eulerToQuat(part.rotation);
    const desc = part.anchored
      ? RAPIER.RigidBodyDesc.fixed()
      : RAPIER.RigidBodyDesc.dynamic()
          .setLinearDamping(0.35)
          .setAngularDamping(0.5);

    desc.setTranslation(part.position.x, part.position.y, part.position.z).setRotation(q);
    const body = this.world.createRigidBody(desc);
    if (part.anchored) {
      this.staticBodyHandles.add(body.handle);
    }

    const collider = buildColliderDesc(part)
      .setFriction(part.material === 'grass' ? 0.9 : 0.65)
      .setRestitution(part.shape === 'sphere' ? 0.45 : 0.12)
      .setDensity(part.shape === 'sphere' ? 0.45 : 0.65);

    this.world.createCollider(collider, body);

    if (!part.anchored) {
      this.dynamicBindings.push({ partId: part.id, body });
    }
  }

  public moveCharacter(desiredDx: number, desiredDy: number, desiredDz: number): {
    feetPosition: Vec3;
    grounded: boolean;
  } {
    this.characterController.computeColliderMovement(
      this.playerCollider,
      { x: desiredDx, y: desiredDy, z: desiredDz },
    );
    const corrected = this.characterController.computedMovement();
    const current = this.playerBody.translation();

    const nextX = current.x + corrected.x;
    const nextY = current.y + corrected.y;
    const nextZ = current.z + corrected.z;

    this.playerBody.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

    return {
      feetPosition: {
        x: nextX,
        y: nextY - CHARACTER_DIMENSIONS.feetToCenter,
        z: nextZ,
      },
      grounded: this.characterController.computedGrounded(),
    };
  }

  public teleportCharacter(feetPosition: Vec3): void {
    this.playerBody.setTranslation(
      {
        x: feetPosition.x,
        y: feetPosition.y + CHARACTER_DIMENSIONS.feetToCenter,
        z: feetPosition.z,
      },
      true,
    );
    this.playerBody.setNextKinematicTranslation({
      x: feetPosition.x,
      y: feetPosition.y + CHARACTER_DIMENSIONS.feetToCenter,
      z: feetPosition.z,
    });
  }

  public getCharacterFeetPosition(): Vec3 {
    const t = this.playerBody.translation();
    return {
      x: t.x,
      y: t.y - CHARACTER_DIMENSIONS.feetToCenter,
      z: t.z,
    };
  }

  public step(dt: number): void {
    this.world.timestep = Math.min(0.05, Math.max(0.001, dt));
    this.world.step();
  }

  public castGroundDistance(feetPos: Vec3, maxDist = 12): number | null {
    const ray = new RAPIER.Ray(
      { x: feetPos.x, y: feetPos.y + 0.3, z: feetPos.z },
      { x: 0, y: -1, z: 0 },
    );
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      this.playerCollider,
    );
    if (!hit) return null;
    return Math.max(0, hit.timeOfImpact - 0.3);
  }

  public castCameraPullIn(origin: Vec3, dir: Vec3, maxDist: number): number {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      this.playerCollider,
      undefined,
      (collider) => {
        const parent = collider.parent();
        return parent !== null && this.staticBodyHandles.has(parent.handle);
      },
    );
    if (!hit) return maxDist;
    return Math.max(1.6, hit.timeOfImpact - 0.45);
  }

  public dispose(): void {
    this.world.removeCharacterController(this.characterController);
    this.world.free();
  }
}
