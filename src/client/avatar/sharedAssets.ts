import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CRAYBOX_AVATAR_METRICS, CRAYBOX_AVATAR_PALETTE } from './rigLayout';

/**
 * Shared reusable geometry and material pool for CRAY BOX avatars.
 * Module-level cached resources are NEVER disposed when an individual avatar unmounts.
 * Calling avatars scale these unit/canonical geometries cleanly per rig scale instead
 * of allocating duplicate BufferGeometries or MeshStandardMaterials per player.
 */

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export function getSharedStandardMaterial(
  hex: string,
  roughness = 0.58,
  metalness = 0.04,
  emissiveHex?: string,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  const key = `${hex.toLowerCase()}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${(emissiveHex ?? '').toLowerCase()}|${emissiveIntensity.toFixed(2)}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
  });
  if (emissiveHex && emissiveIntensity > 0) {
    mat.emissive = new THREE.Color(emissiveHex);
    mat.emissiveIntensity = emissiveIntensity;
  }
  materialCache.set(key, mat);
  return mat;
}

interface SharedAvatarGeometries {
  headShell: THREE.BufferGeometry;
  visorBezel: THREE.BufferGeometry;
  visorPlate: THREE.BufferGeometry;
  eyePill: THREE.BufferGeometry;
  eyeHighlight: THREE.BufferGeometry;
  smileArc: THREE.BufferGeometry;
  sideCrest: THREE.BufferGeometry;
  neckCylinder: THREE.BufferGeometry;
  glovePalm: THREE.BufferGeometry;
  gloveThumb: THREE.BufferGeometry;
  gloveCuff: THREE.BufferGeometry;
  gloveTrim: THREE.BufferGeometry;
  chestBackPlate: THREE.BufferGeometry;
  chestOuterFrame: THREE.BufferGeometry;
  chestInnerSlash: THREE.BufferGeometry;
  legStripeBand: THREE.BufferGeometry;
  legSoleTrim: THREE.BufferGeometry;
}

let cachedGeometries: SharedAvatarGeometries | null = null;

function createBeveledCrestGeometry(): THREE.BufferGeometry {
  // Original asymmetric swept side fin/crest mounted off-center on the head silhouette.
  // Extruded in X-Y then rotated so it sweeps neatly back toward +Z.
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.055, 0.015);
  shape.lineTo(0.115, 0.095);
  shape.lineTo(0.05, 0.13);
  shape.lineTo(-0.085, 0.072);
  shape.lineTo(-0.14, 0.018);
  shape.lineTo(-0.105, -0.01);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  // Rotate so fin runs front-to-back (-Z -> +Z) and sweeps upward along +Y
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function createCurvedVisorGeometry(
  width: number,
  height: number,
  radius: number,
): THREE.BufferGeometry {
  // Curved cylindrical arc segment so the face reads with genuine 3D contour from the side.
  const thetaLength = width / radius;
  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    20,
    1,
    true,
    Math.PI - thetaLength / 2,
    thetaLength,
  );
  // Shift so the center apex of the curved arc sits cleanly at local z = 0 facing -Z
  geo.translate(0, 0, radius);
  return geo;
}

function createVisorBezelGeometry(
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  // Slightly recessed chamfered outer frame around the curved visor cavity
  const outer = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = 0.048;
  outer.moveTo(-hw + r, -hh);
  outer.lineTo(hw - r, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + r);
  outer.lineTo(hw, hh - r);
  outer.quadraticCurveTo(hw, hh, hw - r, hh);
  outer.lineTo(-hw + r, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - r);
  outer.lineTo(-hw, -hh + r);
  outer.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const hole = new THREE.Path();
  const ihw = hw - 0.018;
  const ihh = hh - 0.018;
  const ir = 0.036;
  hole.moveTo(-ihw + ir, -ihh);
  hole.lineTo(ihw - ir, -ihh);
  hole.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  hole.lineTo(ihw, ihh - ir);
  hole.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  hole.lineTo(-ihw + ir, ihh);
  hole.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  hole.lineTo(-ihw, -ihh + ir);
  hole.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createChestFrameGeometry(): THREE.BufferGeometry {
  // Original CRAY BOX open chamfered hexagonal frame emblem (distinct from Roblox tilted square)
  const outer = new THREE.Shape();
  outer.moveTo(0, 0.095);
  outer.lineTo(0.088, 0.044);
  outer.lineTo(0.088, -0.044);
  outer.lineTo(0, -0.095);
  outer.lineTo(-0.088, -0.044);
  outer.lineTo(-0.088, 0.044);
  outer.closePath();

  const inner = new THREE.Path();
  inner.moveTo(0, 0.062);
  inner.lineTo(0.057, 0.028);
  inner.lineTo(0.057, -0.028);
  inner.lineTo(0, -0.062);
  inner.lineTo(-0.057, -0.028);
  inner.lineTo(-0.057, 0.028);
  inner.closePath();
  outer.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

function createChestSlashGeometry(): THREE.BufferGeometry {
  // Crisp cyan geometric chevron/core slash inside the chest frame
  const shape = new THREE.Shape();
  shape.moveTo(-0.036, 0.01);
  shape.lineTo(0.005, 0.046);
  shape.lineTo(0.038, 0.016);
  shape.lineTo(0.01, -0.042);
  shape.lineTo(-0.026, -0.042);
  shape.lineTo(0.006, 0.006);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.013,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

function createChestBackPlateGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.098);
  shape.lineTo(0.092, 0.046);
  shape.lineTo(0.092, -0.046);
  shape.lineTo(0, -0.098);
  shape.lineTo(-0.092, -0.046);
  shape.lineTo(-0.092, 0.046);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: false,
  });
  geo.center();
  return geo;
}

export function getSharedAvatarGeometries(): SharedAvatarGeometries {
  if (cachedGeometries) return cachedGeometries;

  const { head, neck, hand, leg } = CRAYBOX_AVATAR_METRICS;

  cachedGeometries = {
    // Exact canonical head size: 0.40 (X) × 0.44 (Y) × 0.38 (Z), smoothly beveled
    headShell: new RoundedBoxGeometry(head.x, head.y, head.z, 3, 0.068),
    visorBezel: createVisorBezelGeometry(head.x * 0.78, head.y * 0.56, 0.016),
    visorPlate: createCurvedVisorGeometry(head.x * 0.74, head.y * 0.49, 0.56),
    eyePill: new THREE.CapsuleGeometry(0.024, 0.036, 6, 12),
    eyeHighlight: new THREE.SphereGeometry(0.008, 8, 8),
    smileArc: new THREE.TorusGeometry(0.042, 0.0075, 8, 16, Math.PI * 0.68),
    sideCrest: createBeveledCrestGeometry(),
    neckCylinder: new THREE.CylinderGeometry(neck.radius, neck.radius, neck.height, 16),
    // Custom sculpted CRAY BOX glove/mitten (~0.16 m total height) — NOT a LEGO C-claw
    glovePalm: new RoundedBoxGeometry(hand.x * 0.9, hand.y * 0.66, hand.z * 0.78, 3, 0.034),
    gloveThumb: new THREE.CapsuleGeometry(0.024, 0.046, 6, 10),
    gloveCuff: new RoundedBoxGeometry(hand.x * 1.0, hand.y * 0.25, hand.z * 0.96, 2, 0.014),
    gloveTrim: new THREE.BoxGeometry(hand.x * 1.03, 0.014, hand.z * 0.99),
    chestBackPlate: createChestBackPlateGeometry(),
    chestOuterFrame: createChestFrameGeometry(),
    chestInnerSlash: createChestSlashGeometry(),
    // Lower leg cyan stripe collar (wraps leg snugly without altering ground contact)
    legStripeBand: new RoundedBoxGeometry(leg.x + 0.012, 0.056, leg.z + 0.012, 2, 0.008),
    legSoleTrim: new RoundedBoxGeometry(leg.x + 0.008, 0.032, leg.z + 0.016, 2, 0.006),
  };

  return cachedGeometries;
}

/**
 * Builds the default CRAY BOX beveled head assembly with a curved, slightly recessed
 * visor surface, 3D dimensional eyes & smile (never a flat PlaneGeometry sticker),
 * and the asymmetric cyan side crest.
 * Returns the head Mesh as root so R6/R15 part registration and shadow flags stay intact.
 */
export function buildSharedHeadAssembly(headHex: string): THREE.Mesh {
  const geos = getSharedAvatarGeometries();
  const { head } = CRAYBOX_AVATAR_METRICS;

  const headMat = getSharedStandardMaterial(headHex, 0.56, 0.03);
  const headMesh = new THREE.Mesh(geos.headShell, headMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;

  // Slightly recessed curved visor cavity on the front (-Z)
  const visorMat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.visor, 0.28, 0.2);
  const bezelMat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.legs, 0.44, 0.12);
  const eyeMat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.visorGlow,
    0.2,
    0.0,
    CRAYBOX_AVATAR_PALETTE.crest,
    0.45,
  );
  const highlightMat = getSharedStandardMaterial('#ffffff', 0.15, 0.0, '#ffffff', 0.35);
  const smileMat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.crest,
    0.24,
    0.08,
    CRAYBOX_AVATAR_PALETTE.crest,
    0.45,
  );
  const crestMat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.crest,
    0.32,
    0.16,
    CRAYBOX_AVATAR_PALETTE.crest,
    0.18,
  );

  // Outer chamfered visor bezel hugging the curved visor contour (front face is at z = -0.190)
  const bezel = new THREE.Mesh(geos.visorBezel, bezelMat);
  bezel.name = 'VisorBezel';
  bezel.position.set(0, -head.y * 0.02, -head.z / 2 - 0.001);
  headMesh.add(bezel);

  // Curved cylindrical visor plate: apex curves forward to -0.201, edges tuck back inside head shell
  const visor = new THREE.Mesh(geos.visorPlate, visorMat);
  visor.name = 'CurvedVisor';
  visor.position.set(0, -head.y * 0.02, -head.z / 2 - 0.011);
  headMesh.add(visor);

  // 3D dimensional eyes seated along the curved visor arc (flattened slightly in Z so they stay sleek)
  const leftEye = new THREE.Mesh(geos.eyePill, eyeMat);
  leftEye.name = 'EyeLeft';
  leftEye.scale.set(1, 1, 0.45);
  leftEye.position.set(0.064, 0.008, -head.z / 2 - 0.006);
  leftEye.rotation.y = -0.14;
  headMesh.add(leftEye);

  const rightEye = new THREE.Mesh(geos.eyePill, eyeMat);
  rightEye.name = 'EyeRight';
  rightEye.scale.set(1, 1, 0.45);
  rightEye.position.set(-0.064, 0.008, -head.z / 2 - 0.006);
  rightEye.rotation.y = 0.14;
  headMesh.add(rightEye);

  const leftHi = new THREE.Mesh(geos.eyeHighlight, highlightMat);
  leftHi.position.set(0.056, 0.024, -head.z / 2 - 0.015);
  headMesh.add(leftHi);

  const rightHi = new THREE.Mesh(geos.eyeHighlight, highlightMat);
  rightHi.position.set(-0.072, 0.024, -head.z / 2 - 0.015);
  headMesh.add(rightHi);

  // Curved 3D smile accent nestled on the lower curve of the visor
  const smile = new THREE.Mesh(geos.smileArc, smileMat);
  smile.name = 'VisorSmile';
  smile.position.set(0, -0.04, -head.z / 2 - 0.01);
  smile.rotation.z = Math.PI + (Math.PI - Math.PI * 0.68) / 2;
  headMesh.add(smile);

  // Original asymmetric cyan side crest on +X top-edge (makes small silhouettes recognizable)
  const crest = new THREE.Mesh(geos.sideCrest, crestMat);
  crest.name = 'CyanSideCrest';
  crest.position.set(head.x * 0.34, head.y * 0.42, 0.03);
  crest.rotation.set(0.08, 0, -0.32);
  crest.castShadow = true;
  headMesh.add(crest);

  return headMesh;
}

/**
 * Builds the custom CRAY BOX ivory glove/mitten (~0.16 m tall) as a Group
 * anchored at center of the hand slot (local Y spans [-0.08, +0.08]).
 * `side`: +1 for LeftHand (+X side), -1 for RightHand (-X side).
 */
export function buildSharedGloveGroup(handHex: string, side: 1 | -1): THREE.Group {
  const geos = getSharedAvatarGeometries();
  const { hand } = CRAYBOX_AVATAR_METRICS;

  const group = new THREE.Group();
  group.name = side === 1 ? 'CrayGloveLeft' : 'CrayGloveRight';

  const gloveMat = getSharedStandardMaterial(handHex, 0.48, 0.04);
  const cuffMat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.legs, 0.52, 0.1);
  const trimMat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.34,
    0.15,
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.12,
  );

  // Cuff collar at the top wrist seam (+Y)
  const cuff = new THREE.Mesh(geos.gloveCuff, gloveMat);
  cuff.position.set(0, hand.y * 0.36, 0);
  cuff.castShadow = true;
  cuff.receiveShadow = true;
  group.add(cuff);

  // Dark cuff seam accent band + tiny cyan stripe for crisp material break
  const band = new THREE.Mesh(geos.gloveTrim, side === 1 ? trimMat : cuffMat);
  band.position.set(0, hand.y * 0.25, 0);
  group.add(band);

  // Rounded mitten palm tapering down to fingertips
  const palm = new THREE.Mesh(geos.glovePalm, gloveMat);
  palm.name = 'GlovePalm';
  palm.position.set(0, -hand.y * 0.14, -0.004);
  palm.castShadow = true;
  palm.receiveShadow = true;
  group.add(palm);

  // Sculpted angled thumb pointing toward front (-Z) & inward toward torso
  const thumb = new THREE.Mesh(geos.gloveThumb, gloveMat);
  thumb.position.set(-side * (hand.x * 0.38), -hand.y * 0.04, -hand.z * 0.28);
  thumb.rotation.set(0.45, 0, side * 0.58);
  thumb.castShadow = true;
  group.add(thumb);

  return group;
}

/**
 * Builds the small original CRAY BOX geometric chest emblem mounted on torso front (-Z).
 */
export function buildSharedChestEmblem(): THREE.Group {
  const geos = getSharedAvatarGeometries();
  const group = new THREE.Group();
  group.name = 'CrayChestEmblem';

  const plateMat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.legs, 0.45, 0.14);
  const frameMat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.headAndHands, 0.42, 0.06);
  const slashMat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.28,
    0.16,
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.28,
  );

  const plate = new THREE.Mesh(geos.chestBackPlate, plateMat);
  plate.position.set(0, 0, 0.002);
  group.add(plate);

  const frame = new THREE.Mesh(geos.chestOuterFrame, frameMat);
  frame.position.set(0, 0, -0.004);
  frame.castShadow = true;
  group.add(frame);

  const slash = new THREE.Mesh(geos.chestInnerSlash, slashMat);
  slash.position.set(0, 0, -0.008);
  group.add(slash);

  return group;
}

export function buildSharedNeckMesh(): THREE.Mesh {
  const geos = getSharedAvatarGeometries();
  const mat = getSharedStandardMaterial(CRAYBOX_AVATAR_PALETTE.legs, 0.54, 0.12);
  const mesh = new THREE.Mesh(geos.neckCylinder, mat);
  mesh.name = 'Neck';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildSharedLegStripe(): THREE.Mesh {
  const geos = getSharedAvatarGeometries();
  const mat = getSharedStandardMaterial(
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.34,
    0.14,
    CRAYBOX_AVATAR_PALETTE.legStripe,
    0.18,
  );
  const stripe = new THREE.Mesh(geos.legStripeBand, mat);
  stripe.name = 'LegCyanStripe';
  stripe.castShadow = false;
  stripe.receiveShadow = true;
  return stripe;
}

export function buildSharedLegSoleTrim(): THREE.Mesh {
  const geos = getSharedAvatarGeometries();
  const mat = getSharedStandardMaterial('#11141b', 0.72, 0.05);
  const sole = new THREE.Mesh(geos.legSoleTrim, mat);
  sole.name = 'LegSoleTrim';
  sole.receiveShadow = true;
  return sole;
}

export function getSharedPoolStats(): { materialCount: number; geometryCount: number } {
  const geos = getSharedAvatarGeometries();
  return {
    materialCount: materialCache.size,
    geometryCount: Object.keys(geos).length,
  };
}
