import * as THREE from 'three';
import {
  buildProceduralAccessory,
  disposeObject3D,
} from './accessories';
import {
  applyClassicFaceUVs,
  CLASSIC_LEFT_LIMB_RECTS,
  CLASSIC_RIGHT_LIMB_RECTS,
  CLASSIC_TORSO_RECTS,
  compositeClothingTexture,
  generatePantsCanvas,
  generateShirtCanvas,
  generateTShirtCanvas,
  sliceSixFaceRects,
} from './clothingTemplates';
import {
  computeR15Layout,
  computeR6Layout,
  R15_PART_NAMES,
  R6_PART_NAMES,
} from './rigLayout';
import {
  AvatarAnimationState,
  AvatarAttachmentSlot,
  AvatarConfig,
} from './schema';

export interface CustomClothingImages {
  shirt: HTMLImageElement | null;
  pants: HTMLImageElement | null;
  tshirt: HTMLImageElement | null;
}

interface JointHandles {
  waist: THREE.Group;
  neck: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group | null;
  rightElbow: THREE.Group | null;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group | null;
  rightKnee: THREE.Group | null;
  leftAnkle: THREE.Group | null;
  rightAnkle: THREE.Group | null;
}

export class ModularAvatar {
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;

  private config: AvatarConfig;
  private customClothing: CustomClothingImages = { shirt: null, pants: null, tshirt: null };
  private customGlbGroups: Partial<Record<AvatarAttachmentSlot, THREE.Group>> = {};

  private rigRoot: THREE.Group | null = null;
  private joints: JointHandles | null = null;
  private attachmentAnchors = new Map<AvatarAttachmentSlot, THREE.Group>();
  private mountedAccessories = new Map<AvatarAttachmentSlot, THREE.Group>();
  private bodyPartMeshes = new Map<string, THREE.Mesh>();
  private ownedDisposables: Array<{ dispose: () => void }> = [];

  private currentTotalHeight = 2.2;
  private animState: AvatarAnimationState = 'idle';
  private walkPhase = 0;
  private scaleX = 1;
  private scaleY = 1;
  private scaleZ = 1;

  constructor(initialConfig: AvatarConfig) {
    this.root = new THREE.Group();
    this.root.name = 'ModularAvatar';
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);
    this.config = structuredClone(initialConfig);
    this.rebuild();
  }

  public getConfig(): AvatarConfig {
    return this.config;
  }

  public getTotalHeight(): number {
    return this.currentTotalHeight;
  }

  public getAnimationState(): AvatarAnimationState {
    return this.animState;
  }

  public getBodyPartNames(): string[] {
    return Array.from(this.bodyPartMeshes.keys());
  }

  public getAttachmentAnchor(slot: AvatarAttachmentSlot): THREE.Group | undefined {
    return this.attachmentAnchors.get(slot);
  }

  public setConfig(next: AvatarConfig): void {
    this.config = structuredClone(next);
    this.rebuild();
  }

  public setCustomClothing(
    slot: 'shirt' | 'pants' | 'tshirt',
    image: HTMLImageElement | null,
  ): void {
    this.customClothing[slot] = image;
    this.rebuild();
  }

  public setCustomGlbAccessory(slot: AvatarAttachmentSlot, group: THREE.Group | null): void {
    const prev = this.customGlbGroups[slot];
    if (prev && prev !== group) {
      disposeObject3D(prev);
    }
    if (group) {
      this.customGlbGroups[slot] = group;
    } else {
      delete this.customGlbGroups[slot];
    }
    this.syncAccessories();
  }

  public triggerJumpSquash(): void {
    this.scaleX = 0.86;
    this.scaleY = 1.16;
    this.scaleZ = 0.86;
  }

  public triggerLandSquash(strength: number): void {
    const s = Math.min(0.22, 0.08 + strength * 0.008);
    this.scaleX = 1 + s;
    this.scaleY = 1 - s;
    this.scaleZ = 1 + s;
  }

  private clearRig(): void {
    this.mountedAccessories.clear();
    this.attachmentAnchors.clear();
    this.bodyPartMeshes.clear();
    if (this.rigRoot) {
      // Detach custom GLB groups before disposing rig so user uploads survive rig switches
      for (const custom of Object.values(this.customGlbGroups)) {
        if (custom && custom.parent) custom.parent.remove(custom);
      }
      this.bodyGroup.remove(this.rigRoot);
      this.rigRoot = null;
    }
    for (const r of this.ownedDisposables) {
      r.dispose();
    }
    this.ownedDisposables = [];
    this.joints = null;
  }

  private track<T extends { dispose: () => void }>(res: T): T {
    this.ownedDisposables.push(res);
    return res;
  }

  private makeHeadWithFace(size: { x: number; y: number; z: number }): THREE.Mesh {
    const geo = this.track(new THREE.BoxGeometry(size.x, size.y, size.z));
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.config.bodyColors.head),
        roughness: 0.62,
        metalness: 0.02,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Stylized front face decal facing -Z
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    const ctx = faceCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillStyle = '#17202b';
      ctx.beginPath();
      ctx.arc(44, 52, 7.5, 0, Math.PI * 2);
      ctx.arc(84, 52, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(42, 49, 2.6, 0, Math.PI * 2);
      ctx.arc(82, 49, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#17202b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 68, 22, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
    const faceTex = this.track(new THREE.CanvasTexture(faceCanvas));
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceGeo = this.track(new THREE.PlaneGeometry(size.x * 0.82, size.y * 0.82));
    const faceMat = this.track(
      new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
    );
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.rotation.y = Math.PI; // faces -Z
    faceMesh.position.set(0, -size.y * 0.02, -size.z / 2 - 0.006);
    mesh.add(faceMesh);

    return mesh;
  }

  private buildClothingMaterials(): {
    torso: THREE.MeshStandardMaterial;
    leftArm: THREE.MeshStandardMaterial;
    rightArm: THREE.MeshStandardMaterial;
    leftLeg: THREE.MeshStandardMaterial;
    rightLeg: THREE.MeshStandardMaterial;
  } {
    const shirtLayer =
      this.config.shirtId === 'custom' && this.customClothing.shirt
        ? this.customClothing.shirt
        : this.config.shirtId !== 'none' && this.config.shirtId !== 'custom'
          ? generateShirtCanvas(this.config.shirtId)
          : null;

    const pantsLayer =
      this.config.pantsId === 'custom' && this.customClothing.pants
        ? this.customClothing.pants
        : this.config.pantsId !== 'none' && this.config.pantsId !== 'custom'
          ? generatePantsCanvas(this.config.pantsId)
          : null;

    const tshirtLayer =
      this.config.tshirtId === 'custom' && this.customClothing.tshirt
        ? this.customClothing.tshirt
        : this.config.tshirtId !== 'none' && this.config.tshirtId !== 'custom'
          ? generateTShirtCanvas(this.config.tshirtId)
          : null;

    const makeMat = (
      baseHex: string,
      layers: Array<HTMLImageElement | HTMLCanvasElement | null>,
      withTShirt: boolean,
    ): THREE.MeshStandardMaterial => {
      const tex = this.track(
        compositeClothingTexture(baseHex, layers, tshirtLayer, withTShirt),
      );
      return this.track(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.62,
          metalness: 0.02,
        }),
      );
    };

    return {
      torso: makeMat(this.config.bodyColors.torso, [pantsLayer, shirtLayer], true),
      leftArm: makeMat(this.config.bodyColors.leftArm, [shirtLayer], false),
      rightArm: makeMat(this.config.bodyColors.rightArm, [shirtLayer], false),
      leftLeg: makeMat(this.config.bodyColors.leftLeg, [pantsLayer], false),
      rightLeg: makeMat(this.config.bodyColors.rightLeg, [pantsLayer], false),
    };
  }

  private createPartBox(
    name: string,
    size: { x: number; y: number; z: number },
    material: THREE.Material,
    rects: typeof CLASSIC_TORSO_RECTS,
  ): THREE.Mesh {
    const geo = this.track(new THREE.BoxGeometry(size.x, size.y, size.z));
    applyClassicFaceUVs(geo, rects);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.bodyPartMeshes.set(name, mesh);
    return mesh;
  }

  private rebuild(): void {
    this.clearRig();

    const rig = new THREE.Group();
    rig.name = this.config.rigType;
    this.rigRoot = rig;
    this.bodyGroup.add(rig);

    const mats = this.buildClothingMaterials();

    if (this.config.rigType === 'R6') {
      this.buildR6(rig, mats);
    } else {
      this.buildR15(rig, mats);
    }

    this.syncAccessories();
  }

  private buildR6(
    rig: THREE.Group,
    mats: ReturnType<ModularAvatar['buildClothingMaterials']>,
  ): void {
    const layout = computeR6Layout();
    this.currentTotalHeight = layout.totalHeight;

    const waist = new THREE.Group();
    waist.position.set(0, layout.hipY, 0);
    rig.add(waist);

    // Torso (1)
    const torsoMesh = this.createPartBox(
      R6_PART_NAMES[1],
      layout.torso,
      mats.torso,
      CLASSIC_TORSO_RECTS,
    );
    torsoMesh.position.y = layout.torso.y / 2;
    waist.add(torsoMesh);

    // Head (2)
    const neck = new THREE.Group();
    neck.position.set(0, layout.torso.y, 0);
    waist.add(neck);
    const headMesh = this.makeHeadWithFace(layout.head);
    headMesh.name = R6_PART_NAMES[0];
    headMesh.position.y = layout.head.y / 2;
    this.bodyPartMeshes.set(R6_PART_NAMES[0], headMesh);
    neck.add(headMesh);

    // LeftArm (3) — +X side in -Z forward coords
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(layout.shoulderX, layout.torso.y - 0.04, 0);
    waist.add(leftShoulder);
    const leftArmMesh = this.createPartBox(
      R6_PART_NAMES[2],
      layout.arm,
      mats.leftArm,
      CLASSIC_LEFT_LIMB_RECTS,
    );
    leftArmMesh.position.y = -layout.arm.y / 2 + 0.04;
    leftShoulder.add(leftArmMesh);

    // RightArm (4) — -X side
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(-layout.shoulderX, layout.torso.y - 0.04, 0);
    waist.add(rightShoulder);
    const rightArmMesh = this.createPartBox(
      R6_PART_NAMES[3],
      layout.arm,
      mats.rightArm,
      CLASSIC_RIGHT_LIMB_RECTS,
    );
    rightArmMesh.position.y = -layout.arm.y / 2 + 0.04;
    rightShoulder.add(rightArmMesh);

    // LeftLeg (5)
    const leftHip = new THREE.Group();
    leftHip.position.set(layout.leg.x / 2 + 0.01, layout.hipY, 0);
    rig.add(leftHip);
    const leftLegMesh = this.createPartBox(
      R6_PART_NAMES[4],
      layout.leg,
      mats.leftLeg,
      CLASSIC_LEFT_LIMB_RECTS,
    );
    leftLegMesh.position.y = -layout.leg.y / 2;
    leftHip.add(leftLegMesh);

    // RightLeg (6)
    const rightHip = new THREE.Group();
    rightHip.position.set(-layout.leg.x / 2 - 0.01, layout.hipY, 0);
    rig.add(rightHip);
    const rightLegMesh = this.createPartBox(
      R6_PART_NAMES[5],
      layout.leg,
      mats.rightLeg,
      CLASSIC_RIGHT_LIMB_RECTS,
    );
    rightLegMesh.position.y = -layout.leg.y / 2;
    rightHip.add(rightLegMesh);

    // Register all 5 Attachment anchors
    this.registerAnchor('Hat', neck, 0, layout.head.y + 0.02, 0);
    this.registerAnchor('Hair', neck, 0, layout.head.y - 0.04, 0);
    this.registerAnchor('Back', waist, 0, layout.torso.y * 0.56, layout.torso.z / 2);
    this.registerAnchor('Waist', waist, 0, 0.05, 0);
    this.registerAnchor('Grip', rightShoulder, 0, -layout.arm.y + 0.14, -0.06);

    this.joints = {
      waist,
      neck,
      leftShoulder,
      rightShoulder,
      leftElbow: null,
      rightElbow: null,
      leftHip,
      rightHip,
      leftKnee: null,
      rightKnee: null,
      leftAnkle: null,
      rightAnkle: null,
    };
  }

  private buildR15(
    rig: THREE.Group,
    mats: ReturnType<ModularAvatar['buildClothingMaterials']>,
  ): void {
    const l = computeR15Layout(this.config.scales);
    this.currentTotalHeight = l.totalHeight;

    // LowerTorso pivoted at hipY
    const waist = new THREE.Group();
    waist.position.set(0, l.hipY, 0);
    rig.add(waist);

    const lowerTorsoMesh = this.createPartBox(
      R15_PART_NAMES[2],
      l.lowerTorso,
      mats.torso,
      sliceSixFaceRects(CLASSIC_TORSO_RECTS, 0.72, 1.0),
    );
    lowerTorsoMesh.position.y = l.lowerTorso.y / 2;
    waist.add(lowerTorsoMesh);

    // UpperTorso pivoted at waist seam
    const upperTorsoPivot = new THREE.Group();
    upperTorsoPivot.position.set(0, l.lowerTorso.y, 0);
    waist.add(upperTorsoPivot);

    const upperTorsoMesh = this.createPartBox(
      R15_PART_NAMES[1],
      l.upperTorso,
      mats.torso,
      sliceSixFaceRects(CLASSIC_TORSO_RECTS, 0.0, 0.72),
    );
    upperTorsoMesh.position.y = l.upperTorso.y / 2;
    upperTorsoPivot.add(upperTorsoMesh);

    // Head
    const neck = new THREE.Group();
    neck.position.set(0, l.upperTorso.y, 0);
    upperTorsoPivot.add(neck);
    const headMesh = this.makeHeadWithFace(l.head);
    headMesh.name = R15_PART_NAMES[0];
    headMesh.position.y = l.head.y / 2;
    this.bodyPartMeshes.set(R15_PART_NAMES[0], headMesh);
    neck.add(headMesh);

    // Left Arm chain (+X)
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(l.shoulderX, l.upperTorso.y - 0.04, 0);
    upperTorsoPivot.add(leftShoulder);
    const lUpperArm = this.createPartBox(
      R15_PART_NAMES[3],
      l.upperArm,
      mats.leftArm,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.0, 0.4),
    );
    lUpperArm.position.y = -l.upperArm.y / 2;
    leftShoulder.add(lUpperArm);

    const leftElbow = new THREE.Group();
    leftElbow.position.set(0, -l.upperArm.y, 0);
    leftShoulder.add(leftElbow);
    const lLowerArm = this.createPartBox(
      R15_PART_NAMES[4],
      l.lowerArm,
      mats.leftArm,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.4, 0.78),
    );
    lLowerArm.position.y = -l.lowerArm.y / 2;
    leftElbow.add(lLowerArm);

    const lHand = this.createPartBox(
      R15_PART_NAMES[5],
      l.hand,
      mats.leftArm,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.78, 1.0),
    );
    lHand.position.y = -l.lowerArm.y - l.hand.y / 2;
    leftElbow.add(lHand);

    // Right Arm chain (-X)
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(-l.shoulderX, l.upperTorso.y - 0.04, 0);
    upperTorsoPivot.add(rightShoulder);
    const rUpperArm = this.createPartBox(
      R15_PART_NAMES[6],
      l.upperArm,
      mats.rightArm,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.0, 0.4),
    );
    rUpperArm.position.y = -l.upperArm.y / 2;
    rightShoulder.add(rUpperArm);

    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -l.upperArm.y, 0);
    rightShoulder.add(rightElbow);
    const rLowerArm = this.createPartBox(
      R15_PART_NAMES[7],
      l.lowerArm,
      mats.rightArm,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.4, 0.78),
    );
    rLowerArm.position.y = -l.lowerArm.y / 2;
    rightElbow.add(rLowerArm);

    const rHand = this.createPartBox(
      R15_PART_NAMES[8],
      l.hand,
      mats.rightArm,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.78, 1.0),
    );
    rHand.position.y = -l.lowerArm.y - l.hand.y / 2;
    rightElbow.add(rHand);

    // Left Leg chain (+X)
    const leftHip = new THREE.Group();
    leftHip.position.set(l.legOffsetX, l.hipY, 0);
    rig.add(leftHip);
    const lUpperLeg = this.createPartBox(
      R15_PART_NAMES[9],
      l.upperLeg,
      mats.leftLeg,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.0, 0.44),
    );
    lUpperLeg.position.y = -l.upperLeg.y / 2;
    leftHip.add(lUpperLeg);

    const leftKnee = new THREE.Group();
    leftKnee.position.set(0, -l.upperLeg.y, 0);
    leftHip.add(leftKnee);
    const lLowerLeg = this.createPartBox(
      R15_PART_NAMES[10],
      l.lowerLeg,
      mats.leftLeg,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.44, 0.84),
    );
    lLowerLeg.position.y = -l.lowerLeg.y / 2;
    leftKnee.add(lLowerLeg);

    const leftAnkle = new THREE.Group();
    leftAnkle.position.set(0, -l.lowerLeg.y, 0);
    leftKnee.add(leftAnkle);
    const lFoot = this.createPartBox(
      R15_PART_NAMES[11],
      l.foot,
      mats.leftLeg,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.84, 1.0),
    );
    lFoot.position.set(0, -l.foot.y / 2, -0.04 * this.config.scales.depth);
    leftAnkle.add(lFoot);

    // Right Leg chain (-X)
    const rightHip = new THREE.Group();
    rightHip.position.set(-l.legOffsetX, l.hipY, 0);
    rig.add(rightHip);
    const rUpperLeg = this.createPartBox(
      R15_PART_NAMES[12],
      l.upperLeg,
      mats.rightLeg,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.0, 0.44),
    );
    rUpperLeg.position.y = -l.upperLeg.y / 2;
    rightHip.add(rUpperLeg);

    const rightKnee = new THREE.Group();
    rightKnee.position.set(0, -l.upperLeg.y, 0);
    rightHip.add(rightKnee);
    const rLowerLeg = this.createPartBox(
      R15_PART_NAMES[13],
      l.lowerLeg,
      mats.rightLeg,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.44, 0.84),
    );
    rLowerLeg.position.y = -l.lowerLeg.y / 2;
    rightKnee.add(rLowerLeg);

    const rightAnkle = new THREE.Group();
    rightAnkle.position.set(0, -l.lowerLeg.y, 0);
    rightKnee.add(rightAnkle);
    const rFoot = this.createPartBox(
      R15_PART_NAMES[14],
      l.foot,
      mats.rightLeg,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.84, 1.0),
    );
    rFoot.position.set(0, -l.foot.y / 2, -0.04 * this.config.scales.depth);
    rightAnkle.add(rFoot);

    // Register all 5 Attachment anchors flush to scaled sockets
    this.registerAnchor('Hat', neck, 0, l.head.y + 0.01, 0);
    this.registerAnchor('Hair', neck, 0, l.head.y - 0.04 * this.config.scales.head, 0);
    this.registerAnchor('Back', upperTorsoPivot, 0, l.upperTorso.y * 0.52, l.upperTorso.z / 2);
    this.registerAnchor('Waist', waist, 0, l.lowerTorso.y * 0.45, 0);
    this.registerAnchor('Grip', rightElbow, 0, -l.lowerArm.y - l.hand.y * 0.55, -0.05);

    this.joints = {
      waist: upperTorsoPivot,
      neck,
      leftShoulder,
      rightShoulder,
      leftElbow,
      rightElbow,
      leftHip,
      rightHip,
      leftKnee,
      rightKnee,
      leftAnkle,
      rightAnkle,
    };
  }

  private registerAnchor(
    slot: AvatarAttachmentSlot,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): void {
    const anchor = new THREE.Group();
    anchor.name = `Attachment_${slot}`;
    anchor.position.set(x, y, z);
    parent.add(anchor);
    this.attachmentAnchors.set(slot, anchor);
  }

  private syncAccessories(): void {
    const slots: AvatarAttachmentSlot[] = ['Hat', 'Hair', 'Back', 'Waist', 'Grip'];
    for (const slot of slots) {
      const existing = this.mountedAccessories.get(slot);
      if (existing) {
        if (existing.parent) existing.parent.remove(existing);
        if (existing !== this.customGlbGroups[slot]) {
          disposeObject3D(existing);
        }
        this.mountedAccessories.delete(slot);
      }

      const id = this.config.accessories[slot];
      const anchor = this.attachmentAnchors.get(slot);
      if (!id || !anchor) continue;

      let accGroup: THREE.Group | null = null;
      if (id === 'custom' && this.customGlbGroups[slot]) {
        accGroup = this.customGlbGroups[slot] ?? null;
      } else if (id !== 'custom') {
        accGroup = buildProceduralAccessory(slot, id);
      }

      if (accGroup) {
        // Slightly scale Hat/Hair to follow head scale smoothly
        if ((slot === 'Hat' || slot === 'Hair') && this.config.rigType === 'R15') {
          accGroup.scale.setScalar(this.config.scales.head);
        } else {
          accGroup.scale.setScalar(1);
        }
        anchor.add(accGroup);
        this.mountedAccessories.set(slot, accGroup);
      }
    }
  }

  public updateAnimation(
    dt: number,
    horizontalSpeed: number,
    grounded: boolean,
    verticalVelocity: number,
    elapsed: number,
    previewAnim?: AvatarAnimationState | null,
  ): void {
    const j = this.joints;
    if (!j) return;

    const k = 1 - Math.exp(-14 * dt);
    this.scaleX += (1 - this.scaleX) * k;
    this.scaleY += (1 - this.scaleY) * k;
    this.scaleZ += (1 - this.scaleZ) * k;
    this.bodyGroup.scale.set(this.scaleX, this.scaleY, this.scaleZ);

    // Determine effective animation state
    let mode: AvatarAnimationState = 'idle';
    if (previewAnim) {
      mode = previewAnim;
    } else if (!grounded) {
      mode = 'jump';
    } else if (horizontalSpeed > 12.2) {
      mode = 'run';
    } else if (horizontalSpeed > 0.35) {
      mode = 'walk';
    }
    this.animState = mode;

    if (mode === 'jump') {
      const airPose = previewAnim ? 0.55 : Math.max(-1, Math.min(1, verticalVelocity / 12));
      j.leftHip.rotation.x += (-0.38 * airPose - j.leftHip.rotation.x) * k;
      j.rightHip.rotation.x += (0.35 * airPose - j.rightHip.rotation.x) * k;
      j.leftShoulder.rotation.x += (-0.75 - airPose * 0.3 - j.leftShoulder.rotation.x) * k;
      j.rightShoulder.rotation.x += (-0.75 - airPose * 0.3 - j.rightShoulder.rotation.x) * k;
      if (j.leftKnee) j.leftKnee.rotation.x += (0.52 - j.leftKnee.rotation.x) * k;
      if (j.rightKnee) j.rightKnee.rotation.x += (0.28 - j.rightKnee.rotation.x) * k;
      if (j.leftElbow) j.leftElbow.rotation.x += (-0.45 - j.leftElbow.rotation.x) * k;
      if (j.rightElbow) j.rightElbow.rotation.x += (-0.45 - j.rightElbow.rotation.x) * k;
      j.waist.rotation.x += (0.06 - j.waist.rotation.x) * k;
      this.bodyGroup.position.y += (0 - this.bodyGroup.position.y) * k;
      return;
    }

    const animBlend = 1 - Math.exp(-24 * dt);
    const bobBlend = 1 - Math.exp(-20 * dt);

    if (mode === 'run') {
      const speedRef = previewAnim ? 15.5 : horizontalSpeed;
      this.walkPhase += dt * (speedRef * 0.92);
      const swing = Math.sin(this.walkPhase) * 0.95;
      const targetLeftKnee = Math.max(0, -Math.sin(this.walkPhase)) * 0.95;
      const targetRightKnee = Math.max(0, Math.sin(this.walkPhase)) * 0.95;
      j.leftHip.rotation.x += (swing - j.leftHip.rotation.x) * animBlend;
      j.rightHip.rotation.x += (-swing - j.rightHip.rotation.x) * animBlend;
      j.leftShoulder.rotation.x += (-swing * 0.9 - j.leftShoulder.rotation.x) * animBlend;
      j.rightShoulder.rotation.x += (swing * 0.9 - j.rightShoulder.rotation.x) * animBlend;
      if (j.leftKnee) j.leftKnee.rotation.x += (targetLeftKnee - j.leftKnee.rotation.x) * animBlend;
      if (j.rightKnee) j.rightKnee.rotation.x += (targetRightKnee - j.rightKnee.rotation.x) * animBlend;
      if (j.leftElbow) j.leftElbow.rotation.x += (-0.82 - j.leftElbow.rotation.x) * animBlend;
      if (j.rightElbow) j.rightElbow.rotation.x += (-0.82 - j.rightElbow.rotation.x) * animBlend;
      j.waist.rotation.x += (0.16 - j.waist.rotation.x) * k;
      const targetBob = Math.abs(Math.sin(this.walkPhase)) * 0.11;
      this.bodyGroup.position.y += (targetBob - this.bodyGroup.position.y) * bobBlend;
      j.neck.rotation.x += (Math.sin(this.walkPhase * 2) * 0.04 - j.neck.rotation.x) * animBlend;
      return;
    }

    if (mode === 'walk') {
      const speedRef = previewAnim ? 8.5 : horizontalSpeed;
      this.walkPhase += dt * (speedRef * 1.12);
      const stride = Math.min(1, speedRef / 9.5);
      const swing = Math.sin(this.walkPhase) * 0.68 * stride;
      const targetLeftKnee = Math.max(0, -Math.sin(this.walkPhase)) * 0.52 * stride;
      const targetRightKnee = Math.max(0, Math.sin(this.walkPhase)) * 0.52 * stride;
      j.leftHip.rotation.x += (swing - j.leftHip.rotation.x) * animBlend;
      j.rightHip.rotation.x += (-swing - j.rightHip.rotation.x) * animBlend;
      j.leftShoulder.rotation.x += (-swing * 0.8 - j.leftShoulder.rotation.x) * animBlend;
      j.rightShoulder.rotation.x += (swing * 0.8 - j.rightShoulder.rotation.x) * animBlend;
      if (j.leftKnee) j.leftKnee.rotation.x += (targetLeftKnee - j.leftKnee.rotation.x) * animBlend;
      if (j.rightKnee) j.rightKnee.rotation.x += (targetRightKnee - j.rightKnee.rotation.x) * animBlend;
      if (j.leftElbow) j.leftElbow.rotation.x += (-0.25 * stride - j.leftElbow.rotation.x) * animBlend;
      if (j.rightElbow) j.rightElbow.rotation.x += (-0.25 * stride - j.rightElbow.rotation.x) * animBlend;
      j.waist.rotation.x += (0.04 * stride - j.waist.rotation.x) * k;
      const targetBob = Math.abs(Math.sin(this.walkPhase)) * 0.055 * stride;
      this.bodyGroup.position.y += (targetBob - this.bodyGroup.position.y) * bobBlend;
      j.neck.rotation.x += (Math.sin(this.walkPhase * 2) * 0.025 * stride - j.neck.rotation.x) * animBlend;
      return;
    }

    // Idle
    const breath = Math.sin(elapsed * 2.1);
    j.leftHip.rotation.x += (0 - j.leftHip.rotation.x) * k;
    j.rightHip.rotation.x += (0 - j.rightHip.rotation.x) * k;
    j.leftShoulder.rotation.x += (breath * 0.04 - j.leftShoulder.rotation.x) * k;
    j.rightShoulder.rotation.x += (-breath * 0.04 - j.rightShoulder.rotation.x) * k;
    if (j.leftKnee) j.leftKnee.rotation.x += (0 - j.leftKnee.rotation.x) * k;
    if (j.rightKnee) j.rightKnee.rotation.x += (0 - j.rightKnee.rotation.x) * k;
    if (j.leftElbow) j.leftElbow.rotation.x += (-0.08 - j.leftElbow.rotation.x) * k;
    if (j.rightElbow) j.rightElbow.rotation.x += (-0.08 - j.rightElbow.rotation.x) * k;
    j.waist.rotation.x += (breath * 0.02 - j.waist.rotation.x) * k;
    this.bodyGroup.position.y += (breath * 0.015 - this.bodyGroup.position.y) * k;
    j.neck.rotation.x += (breath * 0.025 - j.neck.rotation.x) * k;
  }

  public dispose(): void {
    this.clearRig();
    for (const custom of Object.values(this.customGlbGroups)) {
      if (custom) disposeObject3D(custom);
    }
    this.customGlbGroups = {};
  }
}
