import RAPIER from '@dimforge/rapier3d-compat';
import { getNeutralGroundJson } from '../src/scene-format/neutralGround.ts';
import { deserializePlace } from '../src/scene-format/serializer.ts';
import type { PartNode, SpawnLocationNode } from '../src/scene-format/schema.ts';
import type { Vec3 } from '../src/shared/math.ts';
import { DEFAULT_MOVEMENT_LIMITS } from './movementValidator.ts';

let rapierServerInit: Promise<void> | null = null;

export function ensureServerRapier(): Promise<void> {
  if (!rapierServerInit) {
    rapierServerInit = RAPIER.init();
  }
  return rapierServerInit;
}

import {
  CHARACTER_COLLIDER_DIMENSIONS,
  deriveBoundedColliderDimensions,
  type RawCharacterScales,
} from '../src/shared/characterConfig.ts';

export const SERVER_CHARACTER_DIMENSIONS = CHARACTER_COLLIDER_DIMENSIONS;

const CHAR_RADIUS = SERVER_CHARACTER_DIMENSIONS.radius;
const CHAR_HALF_HEIGHT = SERVER_CHARACTER_DIMENSIONS.halfHeight;
const FEET_TO_CENTER = SERVER_CHARACTER_DIMENSIONS.feetToCenter;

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

function buildStaticCollider(part: PartNode): RAPIER.ColliderDesc {
  const hx = Math.max(0.05, part.size.x / 2);
  const hy = Math.max(0.05, part.size.y / 2);
  const hz = Math.max(0.05, part.size.z / 2);
  if (part.shape === 'sphere') {
    return RAPIER.ColliderDesc.ball(Math.max(0.05, Math.min(hx, hy, hz)));
  }
  if (part.shape === 'cylinder') {
    return RAPIER.ColliderDesc.cylinder(hy, Math.max(0.05, (hx + hz) / 2));
  }
  return RAPIER.ColliderDesc.cuboid(hx, hy, hz);
}

interface ServerPlayerBody {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller: RAPIER.KinematicCharacterController;
  feetToCenter: number;
}

/**
 * Headless Rapier3D physics world matching the static geometry of the active scene
 * (or a bare neutral ground plane when no custom scene is loaded).
 * Drives authoritative collision resolution and anti-noclip checks on the server.
 */
export class ServerPhysicsWorld {
  public readonly spawnPosition: Vec3;
  public readonly gravity: number;
  private readonly world: RAPIER.World;
  private readonly players = new Map<string, ServerPlayerBody>();

  constructor(placeJson?: string) {
    const model = deserializePlace(placeJson ?? getNeutralGroundJson());
    this.gravity = model.environment.gravity || DEFAULT_MOVEMENT_LIMITS.gravity;
    this.world = new RAPIER.World({ x: 0, y: -this.gravity, z: 0 });

    const spawns = model.getSpawnLocations().filter((s) => s.enabled);
    const firstSpawn: SpawnLocationNode | undefined = spawns[0];
    this.spawnPosition = firstSpawn
      ? {
          x: firstSpawn.position.x,
          y: firstSpawn.position.y + firstSpawn.size.y / 2 + 0.08,
          z: firstSpawn.position.z,
        }
      : { x: 0, y: 1.5, z: 0 };

    for (const node of model.toDocument().nodes) {
      if (node.className === 'SpawnLocation' && node.canCollide) {
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(node.position.x, node.position.y, node.position.z)
            .setRotation(eulerToQuat(node.rotation)),
        );
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(node.size.x / 2, node.size.y / 2, node.size.z / 2),
          body,
        );
      } else if (node.className === 'Part' && node.canCollide && node.anchored) {
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(node.position.x, node.position.y, node.position.z)
            .setRotation(eulerToQuat(node.rotation)),
        );
        this.world.createCollider(buildStaticCollider(node), body);
      }
    }
    this.world.step();
  }

  public addPlayer(
    playerId: string,
    spawnOffset = { x: 0, z: 0 },
    trustedAvatarScales?: Partial<RawCharacterScales>,
  ): Vec3 {
    const dims = trustedAvatarScales
      ? deriveBoundedColliderDimensions(trustedAvatarScales)
      : { radius: CHAR_RADIUS, halfHeight: CHAR_HALF_HEIGHT, feetToCenter: FEET_TO_CENTER };
    const pos: Vec3 = {
      x: this.spawnPosition.x + spawnOffset.x,
      y: this.spawnPosition.y,
      z: this.spawnPosition.z + spawnOffset.z,
    };
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        pos.x,
        pos.y + dims.feetToCenter,
        pos.z,
      ),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(dims.halfHeight, dims.radius).setFriction(0).setRestitution(0),
      body,
    );
    const controller = this.world.createCharacterController(0.04);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.enableAutostep(0.45, 0.25, true);
    controller.enableSnapToGround(0.32);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    controller.setApplyImpulsesToDynamicBodies(true);
    controller.setCharacterMass(65);

    this.players.set(playerId, { body, collider, controller, feetToCenter: dims.feetToCenter });
    return pos;
  }

  public removePlayer(playerId: string): void {
    const entry = this.players.get(playerId);
    if (!entry) return;
    this.world.removeCharacterController(entry.controller);
    this.world.removeCollider(entry.collider, false);
    this.world.removeRigidBody(entry.body);
    this.players.delete(playerId);
  }

  public movePlayer(
    playerId: string,
    dx: number,
    dy: number,
    dz: number,
  ): { feetPosition: Vec3; grounded: boolean } {
    const entry = this.players.get(playerId);
    if (!entry) {
      return { feetPosition: { ...this.spawnPosition }, grounded: true };
    }
    entry.controller.computeColliderMovement(entry.collider, { x: dx, y: dy, z: dz });
    const corrected = entry.controller.computedMovement();
    const t = entry.body.translation();
    const nextX = t.x + corrected.x;
    const nextY = t.y + corrected.y;
    const nextZ = t.z + corrected.z;
    entry.body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });
    entry.body.setTranslation({ x: nextX, y: nextY, z: nextZ }, true);
    this.world.propagateModifiedBodyPositionsToColliders();

    return {
      feetPosition: { x: nextX, y: nextY - entry.feetToCenter, z: nextZ },
      grounded: entry.controller.computedGrounded(),
    };
  }

  public teleportPlayer(playerId: string, feetPos: Vec3): void {
    const entry = this.players.get(playerId);
    if (!entry) return;
    const target = { x: feetPos.x, y: feetPos.y + entry.feetToCenter, z: feetPos.z };
    entry.body.setTranslation(target, true);
    entry.body.setNextKinematicTranslation(target);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  public step(dt: number): void {
    this.world.timestep = Math.min(0.05, Math.max(0.005, dt));
    this.world.step();
  }

  public dispose(): void {
    for (const entry of this.players.values()) {
      this.world.removeCharacterController(entry.controller);
    }
    this.players.clear();
    this.world.free();
  }
}
