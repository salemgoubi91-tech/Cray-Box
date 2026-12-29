import * as THREE from 'three';
import { ModularAvatar } from '../avatar/modularRig';
import { AvatarConfig } from '../avatar/schema';
import { shortestAngleDelta } from '../movement';

function createNameplateSprite(displayName: string, username: string, isGuest: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Pill background
    ctx.fillStyle = 'rgba(15, 31, 51, 0.88)';
    ctx.strokeStyle = isGuest ? 'rgba(148, 163, 184, 0.7)' : 'rgba(245, 158, 11, 0.9)';
    ctx.lineWidth = 3;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(10 + r, 10);
    ctx.lineTo(310 - r, 10);
    ctx.quadraticCurveTo(310, 10, 310, 10 + r);
    ctx.lineTo(310, 74 - r);
    ctx.quadraticCurveTo(310, 74, 310 - r, 74);
    ctx.lineTo(10 + r, 74);
    ctx.quadraticCurveTo(10, 74, 10, 74 - r);
    ctx.lineTo(10, 10 + r);
    ctx.quadraticCurveTo(10, 10, 10 + r, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(displayName.slice(0, 18), 160, 33);

    ctx.fillStyle = isGuest ? '#cbd5e1' : '#fcd34d';
    ctx.font = '18px "IBM Plex Mono", monospace';
    ctx.fillText(`@${username.slice(0, 20)}`, 160, 58);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.4, 0.63, 1);
  return sprite;
}

/**
 * Renders a remote player with their real Stage 2 ModularAvatar rig,
 * floating nameplate, ground contact shadow, and smooth snapshot interpolation.
 */
export class RemotePlayerVisual {
  public readonly id: string;
  public readonly root: THREE.Group;
  private readonly avatar: ModularAvatar;
  private readonly nameplate: THREE.Sprite;
  private readonly contactShadow: THREE.Mesh;

  private readonly targetPos = new THREE.Vector3();
  private targetYaw = 0;
  private targetVx = 0;
  private targetVy = 0;
  private targetVz = 0;
  private targetGrounded = true;
  private wasTargetGrounded = true;
  private airTimer = 0;
  private smoothedHorizSpeed = 0;
  private currentYaw = 0;
  private emoteTimer = 0;

  constructor(opts: {
    playerId: string;
    displayName: string;
    username: string;
    isGuest: boolean;
    x: number;
    y: number;
    z: number;
    yaw: number;
    avatarConfig: AvatarConfig;
    contactShadowTex: THREE.Texture;
  }) {
    this.id = opts.playerId;
    this.root = new THREE.Group();
    this.root.name = `RemotePlayer_${opts.playerId}`;

    this.avatar = new ModularAvatar(opts.avatarConfig);
    this.root.add(this.avatar.root);

    this.nameplate = createNameplateSprite(opts.displayName, opts.username, opts.isGuest);
    this.nameplate.position.set(0, this.avatar.getTotalHeight() + 0.55, 0);
    this.root.add(this.nameplate);

    const shadowGeo = new THREE.CircleGeometry(0.62, 18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: opts.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.03;
    this.contactShadow.scale.setScalar(this.avatar.getBodyWidth() / 0.48);
    this.root.add(this.contactShadow);

    this.root.position.set(opts.x, opts.y, opts.z);
    this.targetPos.set(opts.x, opts.y, opts.z);
    this.targetYaw = opts.yaw;
    this.currentYaw = opts.yaw;
    this.avatar.root.rotation.y = opts.yaw;
  }

  public setTargetState(state: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    grounded: boolean;
  }): void {
    this.targetPos.set(state.x, state.y, state.z);
    this.targetVx = state.vx;
    this.targetVy = state.vy;
    this.targetVz = state.vz;
    this.targetYaw = state.yaw;
    this.targetGrounded = state.grounded;
  }

  public setAvatarConfig(config: AvatarConfig): void {
    this.avatar.setConfig(config);
    this.nameplate.position.y = this.avatar.getTotalHeight() + 0.55;
    this.contactShadow.scale.setScalar(this.avatar.getBodyWidth() / 0.48);
  }

  public getAnimationState(): string {
    return this.avatar.getAnimationState();
  }

  public getAvatarTotalHeight(): number {
    return this.avatar.getTotalHeight();
  }

  public triggerEmoteBounce(): void {
    this.emoteTimer = 1.1;
    this.avatar.triggerJumpSquash();
  }

  public update(dt: number, elapsed: number): void {
    // Smooth exponential snapshot interpolation (~100ms smoothing)
    const distSq = this.root.position.distanceToSquared(this.targetPos);
    if (distSq > 64) {
      // Snap immediately on huge respawn / room join jump
      this.root.position.copy(this.targetPos);
      this.smoothedHorizSpeed = 0;
    } else {
      const alpha = 1 - Math.exp(-12 * dt);
      this.root.position.lerp(this.targetPos, alpha);
    }

    const yawDiff = shortestAngleDelta(this.currentYaw, this.targetYaw);
    this.currentYaw += yawDiff * (1 - Math.exp(-14 * dt));
    this.avatar.root.rotation.y = this.currentYaw;

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      this.avatar.root.position.y = Math.abs(Math.sin(this.emoteTimer * 12)) * 0.25;
    } else {
      this.avatar.root.position.y = 0;
    }

    // Smooth remote horizontal speed and debounce brief airborne flickers so
    // Walk <-> Run <-> Jump transitions mirror the local character smoothly.
    const rawHorizSpeed = Math.hypot(this.targetVx, this.targetVz);
    this.smoothedHorizSpeed +=
      (rawHorizSpeed - this.smoothedHorizSpeed) * (1 - Math.exp(-14 * dt));
    if (this.targetGrounded) {
      if (!this.wasTargetGrounded && (this.airTimer >= 0.085 || Math.abs(this.targetVy) > 4.2)) {
        this.avatar.triggerLandSquash(Math.abs(this.targetVy));
      }
      this.airTimer = 0;
    } else {
      this.airTimer += dt;
    }
    this.wasTargetGrounded = this.targetGrounded;
    const animGrounded =
      this.targetGrounded || (this.airTimer < 0.085 && this.targetVy <= 0.5);

    this.avatar.updateAnimation(
      dt,
      this.smoothedHorizSpeed,
      animGrounded,
      this.targetVy,
      elapsed,
    );
  }

  public dispose(): void {
    this.avatar.dispose();
    if (this.nameplate.material.map) {
      this.nameplate.material.map.dispose();
    }
    this.nameplate.material.dispose();
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
  }
}
