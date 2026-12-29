import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AvatarAttachmentSlot, validateGlbMagicBytes } from './schema';

export interface AccessoryPresetMeta {
  id: string;
  slot: AvatarAttachmentSlot;
  labelAr: string;
}

export const ACCESSORY_PRESETS: Record<AvatarAttachmentSlot, AccessoryPresetMeta[]> = {
  Hat: [
    { id: 'explorer_cap', slot: 'Hat', labelAr: 'قبعة المستكشف' },
    { id: 'golden_crown', slot: 'Hat', labelAr: 'تاج ذهبي' },
    { id: 'builder_helmet', slot: 'Hat', labelAr: 'خوذة البنّاء' },
  ],
  Hair: [
    { id: 'spiky_dark', slot: 'Hair', labelAr: 'شعر شائك داكن' },
    { id: 'copper_bob', slot: 'Hair', labelAr: 'شعر نحاسي' },
    { id: 'teal_quiff', slot: 'Hair', labelAr: 'تسريحة فيروزية' },
  ],
  Back: [
    { id: 'cray_backpack', slot: 'Back', labelAr: 'حقيبة كراي' },
    { id: 'jetpack', slot: 'Back', labelAr: 'حقيبة نفاثة' },
    { id: 'star_wings', slot: 'Back', labelAr: 'أجنحة سماوية' },
  ],
  Waist: [
    { id: 'utility_belt', slot: 'Waist', labelAr: 'حزام أدوات' },
    { id: 'gold_sash', slot: 'Waist', labelAr: 'وشاح ذهبي' },
  ],
  Grip: [
    { id: 'wood_sword', slot: 'Grip', labelAr: 'سيف خشبي' },
    { id: 'beacon_lantern', slot: 'Grip', labelAr: 'فانوس المنارة' },
    { id: 'spyglass', slot: 'Grip', labelAr: 'منظار نحاسي' },
  ],
};

function makePart(
  geo: THREE.BufferGeometry,
  color: number,
  roughness = 0.5,
  metalness = 0.05,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}

export function buildProceduralAccessory(
  slot: AvatarAttachmentSlot,
  presetId: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `Accessory_${slot}_${presetId}`;

  if (slot === 'Hat') {
    if (presetId === 'explorer_cap') {
      const crown = makePart(new THREE.BoxGeometry(0.58, 0.2, 0.58), 0x1d4ed8, 0.48);
      crown.position.y = 0.06;
      const brim = makePart(new THREE.BoxGeometry(0.5, 0.06, 0.24), 0xf59e0b, 0.35);
      brim.position.set(0, -0.02, -0.34);
      const button = makePart(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), 0xf59e0b, 0.3, 0.4);
      button.position.y = 0.17;
      group.add(crown, brim, button);
    } else if (presetId === 'golden_crown') {
      const band = makePart(new THREE.BoxGeometry(0.54, 0.12, 0.54), 0xf2b33d, 0.25, 0.85);
      band.position.y = 0.04;
      group.add(band);
      const spikeGeo = new THREE.ConeGeometry(0.08, 0.18, 4);
      const coords: Array<[number, number]> = [
        [-0.2, -0.2],
        [0, -0.22],
        [0.2, -0.2],
        [-0.2, 0.2],
        [0.2, 0.2],
      ];
      for (const [cx, cz] of coords) {
        const spike = makePart(spikeGeo.clone(), 0xffd166, 0.22, 0.88);
        spike.position.set(cx, 0.17, cz);
        group.add(spike);
      }
      spikeGeo.dispose();
      const gem = makePart(new THREE.OctahedronGeometry(0.065), 0xef4444, 0.15, 0.2);
      gem.position.set(0, 0.05, -0.29);
      group.add(gem);
    } else {
      // builder_helmet
      const dome = makePart(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xf59e0b, 0.32, 0.1);
      dome.position.y = -0.02;
      const rim = makePart(new THREE.CylinderGeometry(0.35, 0.37, 0.04, 18), 0xd97706, 0.36, 0.1);
      rim.position.y = -0.02;
      const ridge = makePart(new THREE.BoxGeometry(0.08, 0.08, 0.44), 0xfff3d1, 0.3, 0.1);
      ridge.position.y = 0.26;
      group.add(dome, rim, ridge);
    }
  } else if (slot === 'Hair') {
    const color =
      presetId === 'copper_bob' ? 0xb45309 : presetId === 'teal_quiff' ? 0x0f766e : 0x1e293b;
    const base = makePart(new THREE.BoxGeometry(0.57, 0.16, 0.57), color, 0.72);
    base.position.y = 0.02;
    group.add(base);

    if (presetId === 'spiky_dark') {
      const spikes: Array<[number, number, number, number]> = [
        [-0.14, 0.14, -0.1, -0.35],
        [0, 0.18, -0.14, -0.45],
        [0.14, 0.14, -0.08, -0.3],
        [0, 0.16, 0.12, 0.35],
        [-0.16, 0.12, 0.1, 0.3],
        [0.16, 0.12, 0.1, 0.3],
      ];
      for (const [x, y, z, rx] of spikes) {
        const s = makePart(new THREE.ConeGeometry(0.11, 0.22, 5), color, 0.7);
        s.position.set(x, y, z);
        s.rotation.x = rx;
        group.add(s);
      }
    } else if (presetId === 'copper_bob') {
      const left = makePart(new THREE.BoxGeometry(0.12, 0.4, 0.46), color, 0.65);
      left.position.set(-0.27, -0.14, 0.06);
      const right = makePart(new THREE.BoxGeometry(0.12, 0.4, 0.46), color, 0.65);
      right.position.set(0.27, -0.14, 0.06);
      const back = makePart(new THREE.BoxGeometry(0.58, 0.42, 0.14), color, 0.65);
      back.position.set(0, -0.15, 0.24);
      group.add(left, right, back);
    } else {
      const wave = makePart(new THREE.BoxGeometry(0.46, 0.2, 0.36), 0x14b8a6, 0.55);
      wave.position.set(0, 0.16, -0.12);
      wave.rotation.x = -0.35;
      const side = makePart(new THREE.BoxGeometry(0.56, 0.24, 0.14), color, 0.62);
      side.position.set(0, -0.05, 0.24);
      group.add(wave, side);
    }
  } else if (slot === 'Back') {
    if (presetId === 'cray_backpack') {
      const pack = makePart(new THREE.BoxGeometry(0.62, 0.56, 0.26), 0xdf5a47, 0.62);
      pack.position.set(0, 0, 0.13);
      const pocket = makePart(new THREE.BoxGeometry(0.48, 0.22, 0.08), 0xc24130, 0.68);
      pocket.position.set(0, -0.12, 0.28);
      const latch = makePart(new THREE.BoxGeometry(0.18, 0.1, 0.06), 0xf59e0b, 0.35, 0.4);
      latch.position.set(0, 0.08, 0.28);
      group.add(pack, pocket, latch);
    } else if (presetId === 'jetpack') {
      const frame = makePart(new THREE.BoxGeometry(0.58, 0.46, 0.14), 0x475569, 0.38, 0.72);
      frame.position.set(0, 0.04, 0.07);
      const tankGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.62, 14);
      const tankL = makePart(tankGeo.clone(), 0xe2e8f0, 0.28, 0.8);
      tankL.position.set(-0.2, 0.04, 0.22);
      const tankR = makePart(tankGeo.clone(), 0xe2e8f0, 0.28, 0.8);
      tankR.position.set(0.2, 0.04, 0.22);
      tankGeo.dispose();
      const nozzleL = makePart(new THREE.CylinderGeometry(0.08, 0.11, 0.16, 12), 0xf59e0b, 0.35, 0.75);
      nozzleL.position.set(-0.2, -0.32, 0.22);
      const nozzleR = makePart(new THREE.CylinderGeometry(0.08, 0.11, 0.16, 12), 0xf59e0b, 0.35, 0.75);
      nozzleR.position.set(0.2, -0.32, 0.22);
      group.add(frame, tankL, tankR, nozzleL, nozzleR);
    } else {
      // star_wings
      const mount = makePart(new THREE.BoxGeometry(0.22, 0.22, 0.12), 0xf59e0b, 0.3, 0.7);
      mount.position.set(0, 0.08, 0.06);
      const wingL = makePart(new THREE.BoxGeometry(0.75, 0.36, 0.06), 0x38bdf8, 0.32, 0.25);
      wingL.position.set(-0.46, 0.2, 0.14);
      wingL.rotation.set(0, 0.3, 0.32);
      const wingR = makePart(new THREE.BoxGeometry(0.75, 0.36, 0.06), 0x38bdf8, 0.32, 0.25);
      wingR.position.set(0.46, 0.2, 0.14);
      wingR.rotation.set(0, -0.3, -0.32);
      const tipL = makePart(new THREE.BoxGeometry(0.48, 0.16, 0.05), 0xfef08a, 0.28, 0.4);
      tipL.position.set(-0.62, 0.34, 0.17);
      tipL.rotation.set(0, 0.3, 0.44);
      const tipR = makePart(new THREE.BoxGeometry(0.48, 0.16, 0.05), 0xfef08a, 0.28, 0.4);
      tipR.position.set(0.62, 0.34, 0.17);
      tipR.rotation.set(0, -0.3, -0.44);
      group.add(mount, wingL, wingR, tipL, tipR);
    }
  } else if (slot === 'Waist') {
    if (presetId === 'utility_belt') {
      const belt = makePart(new THREE.BoxGeometry(0.88, 0.12, 0.49), 0x5a3e28, 0.75);
      const buckle = makePart(new THREE.BoxGeometry(0.2, 0.15, 0.07), 0xf59e0b, 0.25, 0.85);
      buckle.position.set(0, 0, -0.25);
      const pouchL = makePart(new THREE.BoxGeometry(0.16, 0.18, 0.16), 0x7c5335, 0.78);
      pouchL.position.set(-0.46, -0.02, -0.04);
      const pouchR = makePart(new THREE.BoxGeometry(0.16, 0.18, 0.16), 0x7c5335, 0.78);
      pouchR.position.set(0.46, -0.02, -0.04);
      group.add(belt, buckle, pouchL, pouchR);
    } else {
      // gold_sash
      const sash = makePart(new THREE.BoxGeometry(0.89, 0.16, 0.5), 0xf2b33d, 0.35, 0.65);
      const knot = makePart(new THREE.OctahedronGeometry(0.1), 0xdf5a47, 0.35);
      knot.position.set(0.4, -0.02, -0.18);
      const tail = makePart(new THREE.BoxGeometry(0.14, 0.32, 0.06), 0xf2b33d, 0.35, 0.65);
      tail.position.set(0.42, -0.2, -0.18);
      group.add(sash, knot, tail);
    }
  } else if (slot === 'Grip') {
    if (presetId === 'wood_sword') {
      const sword = new THREE.Group();
      sword.rotation.set(0.52, -0.25, 0.12);
      const handle = makePart(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), 0x6f4c2f, 0.8);
      handle.rotation.x = Math.PI / 2;
      handle.position.z = -0.04;
      const guard = makePart(new THREE.BoxGeometry(0.28, 0.06, 0.06), 0xf59e0b, 0.32, 0.75);
      guard.position.z = -0.18;
      const blade = makePart(new THREE.BoxGeometry(0.11, 0.035, 0.92), 0xdce6f2, 0.22, 0.85);
      blade.position.z = -0.66;
      sword.add(handle, guard, blade);
      group.add(sword);
    } else if (presetId === 'beacon_lantern') {
      const handle = makePart(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), 0x334155, 0.4, 0.7);
      handle.position.y = 0.04;
      const frame = makePart(new THREE.BoxGeometry(0.22, 0.26, 0.22), 0x1e293b, 0.45, 0.75);
      frame.position.set(0, -0.16, -0.14);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffb703,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), coreMat);
      core.position.set(0, -0.16, -0.14);
      group.add(handle, frame, core);
    } else {
      // spyglass
      const barrel = makePart(new THREE.CylinderGeometry(0.055, 0.04, 0.52, 14), 0xd97706, 0.28, 0.85);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.22;
      const lens = makePart(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 14), 0x38bdf8, 0.1, 0.2);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = -0.49;
      group.add(barrel, lens);
    }
  }

  return group;
}

const SLOT_TARGET_SIZE: Record<AvatarAttachmentSlot, number> = {
  Hat: 0.7,
  Hair: 0.7,
  Back: 0.82,
  Waist: 0.92,
  Grip: 0.95,
};

/**
 * Validates GLB binary magic bytes and parses via GLTFLoader,
 * normalizing scale and centering neatly onto the attachment anchor.
 */
export async function parseGlbAccessory(
  buffer: ArrayBuffer,
  slot: AvatarAttachmentSlot,
): Promise<{ group: THREE.Group; filenameHint?: string }> {
  const check = validateGlbMagicBytes(buffer);
  if (!check.ok) {
    throw new Error(check.reason ?? 'ملف GLB غير صالح.');
  }

  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  const root = gltf.scene;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Normalize bounding box to target slot size
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const target = SLOT_TARGET_SIZE[slot];
  const scaleFactor = target / maxDim;

  const wrapper = new THREE.Group();
  wrapper.name = `CustomGLB_${slot}`;
  root.scale.setScalar(scaleFactor);
  root.position.set(
    -center.x * scaleFactor,
    -center.y * scaleFactor,
    -center.z * scaleFactor,
  );
  wrapper.add(root);

  return { group: wrapper };
}
