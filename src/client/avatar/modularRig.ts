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
  CRAYBOX_AVATAR_METRICS,
  R15_PART_NAMES,
  R6_PART_NAMES,
} from './rigLayout';
import {
  AnimationRegistry,
  AnimationStateId,
  AvatarAnimationMixer,
  RigJointName,
} from './animationRegistry';
import {
  AvatarAnimationState,
  AvatarAttachmentSlot,
  AvatarConfig,
} from './schema';
import {
  buildSharedChestEmblem,
  buildSharedGloveGroup,
  buildSharedHeadAssembly,
  buildSharedLegSoleTrim,
  buildSharedLegStripe,
  buildSharedNeckMesh,
  getSharedStandardMaterial,
} from './sharedAssets';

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

  private currentTotalHeight: number = CRAYBOX_AVATAR_METRICS.totalHeight;
  private currentBodyWidth: number = CRAYBOX_AVATAR_METRICS.torso.x;
  private animState: AvatarAnimationState = 'idle';
  private readonly animMixer = new AvatarAnimationMixer();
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

  public getBodyWidth(): number {
    return this.currentBodyWidth;
  }

  public getAnimationState(): AvatarAnimationState {
    return this.animState;
  }

  public getAnimationRegistry(): AnimationRegistry {
    return this.animMixer.registry;
  }

  public getJointRotations(): Partial<Record<RigJointName, { x: number; y: number; z: number }>> {
    const j = this.joints;
    if (!j) return {};
    const snap = (g: THREE.Group | null) =>
      g ? { x: g.rotation.x, y: g.rotation.y, z: g.rotation.z } : undefined;
    return {
      waist: snap(j.waist),
      neck: snap(j.neck),
      leftShoulder: snap(j.leftShoulder),
      rightShoulder: snap(j.rightShoulder),
      leftElbow: snap(j.leftElbow),
      rightElbow: snap(j.rightElbow),
      leftHip: snap(j.leftHip),
      rightHip: snap(j.rightHip),
      leftKnee: snap(j.leftKnee),
      rightKnee: snap(j.rightKnee),
      leftAnkle: snap(j.leftAnkle),
      rightAnkle: snap(j.rightAnkle),
    };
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
    // Shared beveled head (0.40 x 0.44 x 0.38 canonical) with curved recessed visor,
    // 3D dimensional eyes & smile (no flat PlaneGeometry), and asymmetric cyan crest.
    const headMesh = buildSharedHeadAssembly(this.config.bodyColors.head);
    const { head: base } = CRAYBOX_AVATAR_METRICS;
    headMesh.scale.set(size.x / base.x, size.y / base.y, size.z / base.z);
    return headMesh;
  }

  private hasCustomTorsoClothing(): boolean {
    return this.config.shirtId !== 'none' || this.config.tshirtId !== 'none';
  }

  private hasCustomPantsClothing(): boolean {
    return this.config.pantsId !== 'none';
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
      const hasAnyLayer =
        layers.some((layer) => layer !== null) || (withTShirt && tshirtLayer !== null);
      if (!hasAnyLayer) {
        // Reuse module-level shared material across players with plain solid body parts
        return getSharedStandardMaterial(baseHex, 0.54, 0.04);
      }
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

    // Re-apply current mixer pose so rig switches never snap or leave stale joint angles
    this.applyMixerPose(this.animMixer.getCurrentPose());
    this.syncAccessories();
  }

  private buildR6(
    rig: THREE.Group,
    mats: ReturnType<ModularAvatar['buildClothingMaterials']>,
  ): void {
    const layout = computeR6Layout();
    this.currentTotalHeight = layout.totalHeight;
    this.currentBodyWidth = layout.torso.x;
    const showChestEmblem = !this.hasCustomTorsoClothing();
    const showLegStripes = !this.hasCustomPantsClothing();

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

    if (showChestEmblem) {
      const emblem = buildSharedChestEmblem();
      emblem.position.set(0, layout.torso.y * 0.09, -layout.torso.z / 2 - 0.004);
      torsoMesh.add(emblem);
    }

    // Neck cylinder + Head (2)
    const neck = new THREE.Group();
    neck.position.set(0, layout.torso.y, 0);
    waist.add(neck);
    const neckMesh = buildSharedNeckMesh();
    neckMesh.position.y = layout.neck.height / 2;
    neck.add(neckMesh);

    const headMesh = this.makeHeadWithFace(layout.head);
    headMesh.name = R6_PART_NAMES[0];
    headMesh.position.y = layout.neck.height + layout.head.y / 2;
    this.bodyPartMeshes.set(R6_PART_NAMES[0], headMesh);
    neck.add(headMesh);

    // LeftArm (3) — +X side in -Z forward coords
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(layout.shoulderX, layout.torso.y - 0.03, 0);
    waist.add(leftShoulder);
    const leftArmMesh = this.createPartBox(
      R6_PART_NAMES[2],
      layout.arm,
      mats.leftArm,
      CLASSIC_LEFT_LIMB_RECTS,
    );
    leftArmMesh.position.y = -layout.arm.y / 2 + 0.03;
    leftShoulder.add(leftArmMesh);
    const leftGlove = buildSharedGloveGroup(this.config.bodyColors.head, 1);
    leftGlove.position.set(0, -layout.arm.y / 2 - layout.hand.y / 2 + 0.015, 0);
    leftArmMesh.add(leftGlove);

    // RightArm (4) — -X side
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(-layout.shoulderX, layout.torso.y - 0.03, 0);
    waist.add(rightShoulder);
    const rightArmMesh = this.createPartBox(
      R6_PART_NAMES[3],
      layout.arm,
      mats.rightArm,
      CLASSIC_RIGHT_LIMB_RECTS,
    );
    rightArmMesh.position.y = -layout.arm.y / 2 + 0.03;
    rightShoulder.add(rightArmMesh);
    const rightGlove = buildSharedGloveGroup(this.config.bodyColors.head, -1);
    rightGlove.position.set(0, -layout.arm.y / 2 - layout.hand.y / 2 + 0.015, 0);
    rightArmMesh.add(rightGlove);

    // LeftLeg (5) — slightly spaced apart
    const leftHip = new THREE.Group();
    leftHip.position.set(layout.legOffsetX, layout.hipY, 0);
    rig.add(leftHip);
    const leftLegMesh = this.createPartBox(
      R6_PART_NAMES[4],
      layout.leg,
      mats.leftLeg,
      CLASSIC_LEFT_LIMB_RECTS,
    );
    leftLegMesh.position.y = -layout.leg.y / 2;
    leftHip.add(leftLegMesh);
    if (showLegStripes) {
      const lStripe = buildSharedLegStripe();
      lStripe.position.set(0, -layout.leg.y / 2 + 0.145, 0);
      leftLegMesh.add(lStripe);
      const lSole = buildSharedLegSoleTrim();
      lSole.position.set(0, -layout.leg.y / 2 + 0.016, -0.004);
      leftLegMesh.add(lSole);
    }

    // RightLeg (6) — slightly spaced apart
    const rightHip = new THREE.Group();
    rightHip.position.set(-layout.legOffsetX, layout.hipY, 0);
    rig.add(rightHip);
    const rightLegMesh = this.createPartBox(
      R6_PART_NAMES[5],
      layout.leg,
      mats.rightLeg,
      CLASSIC_RIGHT_LIMB_RECTS,
    );
    rightLegMesh.position.y = -layout.leg.y / 2;
    rightHip.add(rightLegMesh);
    if (showLegStripes) {
      const rStripe = buildSharedLegStripe();
      rStripe.position.set(0, -layout.leg.y / 2 + 0.145, 0);
      rightLegMesh.add(rStripe);
      const rSole = buildSharedLegSoleTrim();
      rSole.position.set(0, -layout.leg.y / 2 + 0.016, -0.004);
      rightLegMesh.add(rSole);
    }

    // Register all 5 Attachment anchors
    this.registerAnchor('Hat', neck, 0, layout.neck.height + layout.head.y + 0.01, 0);
    this.registerAnchor('Hair', neck, 0, layout.neck.height + layout.head.y - 0.035, 0);
    this.registerAnchor('Back', waist, 0, layout.torso.y * 0.56, layout.torso.z / 2);
    this.registerAnchor('Waist', waist, 0, 0.05, 0);
    this.registerAnchor('Grip', rightShoulder, 0, -layout.arm.y - layout.hand.y * 0.35, -0.05);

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
    this.currentBodyWidth = l.upperTorso.x;
    const base = CRAYBOX_AVATAR_METRICS;
    const showChestEmblem = !this.hasCustomTorsoClothing();
    const showLegStripes = !this.hasCustomPantsClothing();
    const wScale = l.upperTorso.x / base.torso.x;
    const dScale = l.upperTorso.z / base.torso.z;
    const hScale = l.upperTorso.y / 0.38;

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

    if (showChestEmblem) {
      const emblem = buildSharedChestEmblem();
      emblem.scale.set(
        Math.min(wScale, hScale),
        Math.min(wScale, hScale),
        Math.max(0.8, dScale),
      );
      emblem.position.set(0, l.upperTorso.y * 0.04, -l.upperTorso.z / 2 - 0.004);
      upperTorsoMesh.add(emblem);
    }

    // Neck cylinder + Head
    const neck = new THREE.Group();
    neck.position.set(0, l.upperTorso.y, 0);
    upperTorsoPivot.add(neck);
    const neckMesh = buildSharedNeckMesh();
    neckMesh.scale.set(
      l.neck.radius / base.neck.radius,
      l.neck.height / base.neck.height,
      l.neck.radius / base.neck.radius,
    );
    neckMesh.position.y = l.neck.height / 2;
    neck.add(neckMesh);

    const headMesh = this.makeHeadWithFace(l.head);
    headMesh.name = R15_PART_NAMES[0];
    headMesh.position.y = l.neck.height + l.head.y / 2;
    this.bodyPartMeshes.set(R15_PART_NAMES[0], headMesh);
    neck.add(headMesh);

    // Left Arm chain (+X)
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(l.shoulderX, l.upperTorso.y - 0.03 * hScale, 0);
    upperTorsoPivot.add(leftShoulder);
    const lUpperArm = this.createPartBox(
      R15_PART_NAMES[3],
      l.upperArm,
      mats.leftArm,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.0, 0.48),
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
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.48, 0.9),
    );
    lLowerArm.position.y = -l.lowerArm.y / 2;
    leftElbow.add(lLowerArm);

    const lGloveGroup = buildSharedGloveGroup(this.config.bodyColors.head, 1);
    lGloveGroup.scale.set(
      l.hand.x / base.hand.x,
      l.hand.y / base.hand.y,
      l.hand.z / base.hand.z,
    );
    lGloveGroup.position.set(0, -l.lowerArm.y - l.hand.y / 2 + 0.015 * hScale, 0);
    leftElbow.add(lGloveGroup);
    const lHandMesh = lGloveGroup.getObjectByName('GlovePalm') as THREE.Mesh;
    lHandMesh.name = R15_PART_NAMES[5];
    this.bodyPartMeshes.set(R15_PART_NAMES[5], lHandMesh);

    // Right Arm chain (-X)
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(-l.shoulderX, l.upperTorso.y - 0.03 * hScale, 0);
    upperTorsoPivot.add(rightShoulder);
    const rUpperArm = this.createPartBox(
      R15_PART_NAMES[6],
      l.upperArm,
      mats.rightArm,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.0, 0.48),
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
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.48, 0.9),
    );
    rLowerArm.position.y = -l.lowerArm.y / 2;
    rightElbow.add(rLowerArm);

    const rGloveGroup = buildSharedGloveGroup(this.config.bodyColors.head, -1);
    rGloveGroup.scale.set(
      l.hand.x / base.hand.x,
      l.hand.y / base.hand.y,
      l.hand.z / base.hand.z,
    );
    rGloveGroup.position.set(0, -l.lowerArm.y - l.hand.y / 2 + 0.015 * hScale, 0);
    rightElbow.add(rGloveGroup);
    const rHandMesh = rGloveGroup.getObjectByName('GlovePalm') as THREE.Mesh;
    rHandMesh.name = R15_PART_NAMES[8];
    this.bodyPartMeshes.set(R15_PART_NAMES[8], rHandMesh);

    // Left Leg chain (+X)
    const leftHip = new THREE.Group();
    leftHip.position.set(l.legOffsetX, l.hipY, 0);
    rig.add(leftHip);
    const lUpperLeg = this.createPartBox(
      R15_PART_NAMES[9],
      l.upperLeg,
      mats.leftLeg,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.0, 0.43),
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
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.43, 0.85),
    );
    lLowerLeg.position.y = -l.lowerLeg.y / 2;
    leftKnee.add(lLowerLeg);
    if (showLegStripes) {
      const lStripe = buildSharedLegStripe();
      lStripe.scale.set(l.lowerLeg.x / base.leg.x, hScale, l.lowerLeg.z / base.leg.z);
      lStripe.position.set(0, -l.lowerLeg.y / 2 + 0.055 * hScale, 0);
      lLowerLeg.add(lStripe);
    }

    const leftAnkle = new THREE.Group();
    leftAnkle.position.set(0, -l.lowerLeg.y, 0);
    leftKnee.add(leftAnkle);
    const lFoot = this.createPartBox(
      R15_PART_NAMES[11],
      l.foot,
      mats.leftLeg,
      sliceSixFaceRects(CLASSIC_LEFT_LIMB_RECTS, 0.85, 1.0),
    );
    lFoot.position.set(0, -l.foot.y / 2, 0);
    leftAnkle.add(lFoot);
    if (showLegStripes) {
      const lSole = buildSharedLegSoleTrim();
      lSole.scale.set(l.foot.x / base.leg.x, hScale, l.foot.z / base.leg.z);
      lSole.position.set(0, -l.foot.y / 2 + 0.016 * hScale, -0.004 * dScale);
      lFoot.add(lSole);
    }

    // Right Leg chain (-X)
    const rightHip = new THREE.Group();
    rightHip.position.set(-l.legOffsetX, l.hipY, 0);
    rig.add(rightHip);
    const rUpperLeg = this.createPartBox(
      R15_PART_NAMES[12],
      l.upperLeg,
      mats.rightLeg,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.0, 0.43),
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
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.43, 0.85),
    );
    rLowerLeg.position.y = -l.lowerLeg.y / 2;
    rightKnee.add(rLowerLeg);
    if (showLegStripes) {
      const rStripe = buildSharedLegStripe();
      rStripe.scale.set(l.lowerLeg.x / base.leg.x, hScale, l.lowerLeg.z / base.leg.z);
      rStripe.position.set(0, -l.lowerLeg.y / 2 + 0.055 * hScale, 0);
      rLowerLeg.add(rStripe);
    }

    const rightAnkle = new THREE.Group();
    rightAnkle.position.set(0, -l.lowerLeg.y, 0);
    rightKnee.add(rightAnkle);
    const rFoot = this.createPartBox(
      R15_PART_NAMES[14],
      l.foot,
      mats.rightLeg,
      sliceSixFaceRects(CLASSIC_RIGHT_LIMB_RECTS, 0.85, 1.0),
    );
    rFoot.position.set(0, -l.foot.y / 2, 0);
    rightAnkle.add(rFoot);
    if (showLegStripes) {
      const rSole = buildSharedLegSoleTrim();
      rSole.scale.set(l.foot.x / base.leg.x, hScale, l.foot.z / base.leg.z);
      rSole.position.set(0, -l.foot.y / 2 + 0.016 * hScale, -0.004 * dScale);
      rFoot.add(rSole);
    }

    // Register all 5 Attachment anchors flush to scaled sockets
    this.registerAnchor('Hat', neck, 0, l.neck.height + l.head.y + 0.01, 0);
    this.registerAnchor('Hair', neck, 0, l.neck.height + l.head.y - 0.035 * this.config.scales.head, 0);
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

  private applyMixerPose(pose: ReturnType<AvatarAnimationMixer['getCurrentPose']>): void {
    const j = this.joints;
    if (!j) return;
    const setRot = (g: THREE.Group | null, r: { x: number; y: number; z: number }): void => {
      if (!g) return;
      g.rotation.set(r.x, r.y, r.z);
    };
    setRot(j.waist, pose.joints.waist);
    setRot(j.neck, pose.joints.neck);
    setRot(j.leftShoulder, pose.joints.leftShoulder);
    setRot(j.rightShoulder, pose.joints.rightShoulder);
    setRot(j.leftElbow, pose.joints.leftElbow);
    setRot(j.rightElbow, pose.joints.rightElbow);
    setRot(j.leftHip, pose.joints.leftHip);
    setRot(j.rightHip, pose.joints.rightHip);
    setRot(j.leftKnee, pose.joints.leftKnee);
    setRot(j.rightKnee, pose.joints.rightKnee);
    setRot(j.leftAnkle, pose.joints.leftAnkle);
    setRot(j.rightAnkle, pose.joints.rightAnkle);
    this.bodyGroup.position.y = pose.bodyOffsetY;
  }

  public updateAnimation(
    dt: number,
    horizontalSpeed: number,
    grounded: boolean,
    verticalVelocity: number,
    elapsed: number,
    previewAnim?: AvatarAnimationState | null,
    extraCandidates?: readonly AnimationStateId[],
  ): void {
    const j = this.joints;
    if (!j) return;

    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0.016));
    const k = 1 - Math.exp(-14 * safeDt);
    this.scaleX += (1 - this.scaleX) * k;
    this.scaleY += (1 - this.scaleY) * k;
    this.scaleZ += (1 - this.scaleZ) * k;
    if (!Number.isFinite(this.scaleX)) this.scaleX = 1;
    if (!Number.isFinite(this.scaleY)) this.scaleY = 1;
    if (!Number.isFinite(this.scaleZ)) this.scaleZ = 1;
    this.bodyGroup.scale.set(this.scaleX, this.scaleY, this.scaleZ);

    const { stateId, pose } = this.animMixer.step({
      dt: safeDt,
      horizontalSpeed,
      grounded,
      verticalVelocity,
      elapsed,
      rigType: this.config.rigType,
      previewAnim,
      extraCandidates,
    });
    if (stateId === 'idle' || stateId === 'walk' || stateId === 'run' || stateId === 'jump') {
      this.animState = stateId;
    }
    this.applyMixerPose(pose);
  }

  public dispose(): void {
    this.clearRig();
    for (const custom of Object.values(this.customGlbGroups)) {
      if (custom) disposeObject3D(custom);
    }
    this.customGlbGroups = {};
  }
}
