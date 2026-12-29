import * as THREE from 'three';
import { PartMaterial } from '../scene-format/schema';

export interface ProceduralTextureSet {
  studsBump: THREE.CanvasTexture;
  studsAlbedo: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for procedural textures');
  }
  return [canvas, ctx];
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  anisotropy: number,
  isColor: boolean,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Tactile toy-brick studs height/bump & subtle shading albedo
  const [studBumpCanvas, sbc] = makeCanvas(256, 256);
  const [studAlbedoCanvas, sac] = makeCanvas(256, 256);
  sbc.fillStyle = '#555555';
  sbc.fillRect(0, 0, 256, 256);
  sac.fillStyle = '#f2f2f2';
  sac.fillRect(0, 0, 256, 256);

  const cell = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const cx = gx * cell + cell / 2;
      const cy = gy * cell + cell / 2;

      // Subtle tile seam
      sac.strokeStyle = 'rgba(0,0,0,0.06)';
      sac.lineWidth = 2;
      sac.strokeRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2);

      // Raised stud bump
      const bg = sbc.createRadialGradient(cx, cy, 4, cx, cy, 20);
      bg.addColorStop(0, '#f5f5f5');
      bg.addColorStop(0.68, '#d4d4d4');
      bg.addColorStop(0.84, '#242424');
      bg.addColorStop(1, '#555555');
      sbc.fillStyle = bg;
      sbc.beginPath();
      sbc.arc(cx, cy, 20, 0, Math.PI * 2);
      sbc.fill();

      // Subtle albedo shadow ring around each stud
      sac.strokeStyle = 'rgba(0,0,0,0.09)';
      sac.lineWidth = 2.5;
      sac.beginPath();
      sac.arc(cx, cy + 1, 16, 0, Math.PI * 2);
      sac.stroke();
      sac.fillStyle = 'rgba(255,255,255,0.22)';
      sac.beginPath();
      sac.arc(cx - 2, cy - 2, 13, 0, Math.PI * 2);
      sac.fill();
    }
  }

  // 2. Concrete / sandstone micro-grain bump
  const [concreteCanvas, cc] = makeCanvas(256, 256);
  cc.fillStyle = '#808080';
  cc.fillRect(0, 0, 256, 256);
  const randC = seededRand(4049);
  for (let i = 0; i < 4500; i++) {
    const x = randC() * 256;
    const y = randC() * 256;
    const v = 105 + Math.floor(randC() * 48);
    cc.fillStyle = `rgb(${v},${v},${v})`;
    cc.fillRect(x, y, 2, 2);
  }
  cc.strokeStyle = 'rgba(40,40,40,0.35)';
  cc.lineWidth = 2;
  cc.strokeRect(0, 0, 128, 128);
  cc.strokeRect(128, 0, 128, 128);
  cc.strokeRect(0, 128, 128, 128);
  cc.strokeRect(128, 128, 128, 128);

  // 3. Wood planks albedo & bump
  const [woodCanvas, wc] = makeCanvas(256, 256);
  const [woodBumpCanvas, wbc] = makeCanvas(256, 256);
  wc.fillStyle = '#ead9c6';
  wc.fillRect(0, 0, 256, 256);
  wbc.fillStyle = '#808080';
  wbc.fillRect(0, 0, 256, 256);
  const randW = seededRand(8123);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    const shade = 225 + Math.floor(randW() * 22);
    wc.fillStyle = `rgb(${shade},${shade - 6},${shade - 12})`;
    wc.fillRect(0, y0, 256, 62);
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 2 + randW() * 58;
      wc.strokeStyle = `rgba(90, 58, 30, ${0.06 + randW() * 0.1})`;
      wc.lineWidth = 1 + randW() * 1.4;
      wc.beginPath();
      wc.moveTo(0, gy);
      wc.bezierCurveTo(85, gy + (randW() - 0.5) * 6, 170, gy + (randW() - 0.5) * 6, 256, gy);
      wc.stroke();

      wbc.strokeStyle = `rgba(200,200,200,0.22)`;
      wbc.beginPath();
      wbc.moveTo(0, gy);
      wbc.lineTo(256, gy);
      wbc.stroke();
    }
    wc.fillStyle = 'rgba(40,25,10,0.26)';
    wc.fillRect(0, y0 + 62, 256, 2);
    wbc.fillStyle = '#262626';
    wbc.fillRect(0, y0 + 62, 256, 2);
  }

  // 4. Mottled meadow grass albedo (neutral light tint multiplied by part color)
  const [grassCanvas, gc] = makeCanvas(256, 256);
  gc.fillStyle = '#ededed';
  gc.fillRect(0, 0, 256, 256);
  const randG = seededRand(9201);
  for (let i = 0; i < 3200; i++) {
    const x = randG() * 256;
    const y = randG() * 256;
    const r = 2 + randG() * 6;
    const v = 212 + Math.floor(randG() * 44);
    gc.fillStyle = `rgba(${v},${v},${v},0.35)`;
    gc.beginPath();
    gc.arc(x, y, r, 0, Math.PI * 2);
    gc.fill();
  }

  // 5. Soft radial contact shadow
  const [shadowCanvas, shc] = makeCanvas(128, 128);
  const sg = shc.createRadialGradient(64, 64, 8, 64, 64, 58);
  sg.addColorStop(0, 'rgba(15, 28, 42, 0.45)');
  sg.addColorStop(0.55, 'rgba(15, 28, 42, 0.18)');
  sg.addColorStop(1, 'rgba(15, 28, 42, 0)');
  shc.fillStyle = sg;
  shc.fillRect(0, 0, 128, 128);

  const studsBump = configureRepeat(new THREE.CanvasTexture(studBumpCanvas), aniso, false);
  const studsAlbedo = configureRepeat(new THREE.CanvasTexture(studAlbedoCanvas), aniso, true);
  const concreteBump = configureRepeat(new THREE.CanvasTexture(concreteCanvas), aniso, false);
  const woodAlbedo = configureRepeat(new THREE.CanvasTexture(woodCanvas), aniso, true);
  const woodBump = configureRepeat(new THREE.CanvasTexture(woodBumpCanvas), aniso, false);
  const grassAlbedo = configureRepeat(new THREE.CanvasTexture(grassCanvas), aniso, true);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    studsBump,
    studsAlbedo,
    concreteBump,
    woodAlbedo,
    woodBump,
    grassAlbedo,
    contactShadow,
    dispose: () => {
      studsBump.dispose();
      studsAlbedo.dispose();
      concreteBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      grassAlbedo.dispose();
      contactShadow.dispose();
    },
  };
}

export function buildPartMaterial(
  materialType: PartMaterial,
  colorHex: string,
  roughness: number,
  metalness: number,
  transparency: number,
  size: { x: number; y: number; z: number },
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): THREE.Material {
  const color = new THREE.Color(colorHex);
  const opacity = 1 - Math.max(0, Math.min(1, transparency));
  const isTransparent = transparency > 0.01;

  if (materialType === 'neon') {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.05,
      transparent: isTransparent,
      opacity,
    });
  }

  if (materialType === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: Math.min(0.2, roughness),
      metalness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.68,
      transparent: true,
      opacity: isSoftwareGl ? Math.min(opacity, 0.42) : Math.max(0.45, opacity),
      ior: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
    });
  }

  if (materialType === 'water') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: Math.min(0.72, opacity),
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      depthWrite: false,
    });
  }

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    transparent: isTransparent,
    opacity,
  });

  const repX = Math.max(1, Math.round(Math.max(size.x, size.z) / 2.5));
  const repZ = Math.max(1, Math.round(Math.max(size.y, Math.min(size.x, size.z)) / 2.5));

  if (materialType === 'studs') {
    const map = textures.studsAlbedo.clone();
    const bump = textures.studsBump.clone();
    map.repeat.set(Math.max(1, size.x / 2.2), Math.max(1, size.z / 2.2));
    bump.repeat.set(Math.max(1, size.x / 2.2), Math.max(1, size.z / 2.2));
    map.needsUpdate = true;
    bump.needsUpdate = true;
    mat.map = map;
    mat.bumpMap = bump;
    mat.bumpScale = 0.045;
  } else if (materialType === 'wood') {
    const map = textures.woodAlbedo.clone();
    const bump = textures.woodBump.clone();
    map.repeat.set(Math.max(1, size.x / 4), Math.max(1, size.z / 4));
    bump.repeat.set(Math.max(1, size.x / 4), Math.max(1, size.z / 4));
    map.needsUpdate = true;
    bump.needsUpdate = true;
    mat.map = map;
    mat.bumpMap = bump;
    mat.bumpScale = 0.05;
  } else if (materialType === 'concrete') {
    const bump = textures.concreteBump.clone();
    bump.repeat.set(repX, repZ);
    bump.needsUpdate = true;
    mat.bumpMap = bump;
    mat.bumpScale = 0.035;
  } else if (materialType === 'grass') {
    const map = textures.grassAlbedo.clone();
    map.repeat.set(Math.max(1, size.x / 8), Math.max(1, size.z / 8));
    map.needsUpdate = true;
    mat.map = map;
  }

  return mat;
}
