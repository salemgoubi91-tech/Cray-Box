import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildProceduralAccessory, disposeObject3D } from '../client/avatar/accessories';
import {
  applyClassicFaceUVs,
  CLASSIC_LEFT_LIMB_RECTS,
  CLASSIC_RIGHT_LIMB_RECTS,
  CLASSIC_TORSO_RECTS,
  compositeClothingTexture,
  generatePantsCanvas,
  generateShirtCanvas,
  generateTShirtCanvas,
} from '../client/avatar/clothingTemplates';
import type { CatalogAsset } from '../shared/economySchemas';

interface AssetPreview3DProps {
  asset: CatalogAsset;
  className?: string;
}

function buildAssetPreviewMesh(asset: CatalogAsset): {
  root: THREE.Group;
  disposeExtra: () => void;
} {
  const root = new THREE.Group();
  const textures: THREE.Texture[] = [];

  if (
    asset.equipSlot === 'Hat' ||
    asset.equipSlot === 'Hair' ||
    asset.equipSlot === 'Back' ||
    asset.equipSlot === 'Waist' ||
    asset.equipSlot === 'Grip'
  ) {
    const model = buildProceduralAccessory(asset.equipSlot, asset.presetId ?? 'explorer_cap');
    // Normalize & center to fill preview frame cleanly
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.2);
    const scale = 1.45 / maxDim;
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    root.add(model);
  } else if (
    asset.equipSlot === 'shirt' ||
    asset.equipSlot === 'pants' ||
    asset.equipSlot === 'tshirt'
  ) {
    const shirtCanvas =
      asset.equipSlot === 'shirt'
        ? generateShirtCanvas(asset.presetId ?? 'none')
        : generateShirtCanvas('explorer_jacket');
    const pantsCanvas =
      asset.equipSlot === 'pants'
        ? generatePantsCanvas(asset.presetId ?? 'none')
        : generatePantsCanvas('slate_jeans');
    const tshirtCanvas =
      asset.equipSlot === 'tshirt' ? generateTShirtCanvas(asset.presetId ?? 'none') : null;

    const layers =
      asset.equipSlot === 'shirt'
        ? [shirtCanvas]
        : asset.equipSlot === 'pants'
          ? [pantsCanvas]
          : [shirtCanvas];

    const tex = compositeClothingTexture(
      '#f4c89a',
      layers,
      tshirtCanvas,
      asset.equipSlot === 'tshirt',
    );
    textures.push(tex);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.04 });

    // Classic mannequin matching Stage 2 proportions
    const torsoGeo = new THREE.BoxGeometry(0.86, 0.88, 0.44);
    applyClassicFaceUVs(torsoGeo, CLASSIC_TORSO_RECTS);
    const torso = new THREE.Mesh(torsoGeo, mat);
    torso.position.y = asset.equipSlot === 'pants' ? 0.34 : 0.1;
    root.add(torso);

    if (asset.equipSlot === 'pants') {
      const lGeo = new THREE.BoxGeometry(0.39, 0.88, 0.4);
      applyClassicFaceUVs(lGeo, CLASSIC_LEFT_LIMB_RECTS);
      const lLeg = new THREE.Mesh(lGeo, mat);
      lLeg.position.set(0.22, -0.54, 0);

      const rGeo = new THREE.BoxGeometry(0.39, 0.88, 0.4);
      applyClassicFaceUVs(rGeo, CLASSIC_RIGHT_LIMB_RECTS);
      const rLeg = new THREE.Mesh(rGeo, mat);
      rLeg.position.set(-0.22, -0.54, 0);
      root.add(lLeg, rLeg);
    } else {
      const lArmGeo = new THREE.BoxGeometry(0.36, 0.86, 0.38);
      applyClassicFaceUVs(lArmGeo, CLASSIC_LEFT_LIMB_RECTS);
      const lArm = new THREE.Mesh(lArmGeo, mat);
      lArm.position.set(0.64, 0.09, 0);

      const rArmGeo = new THREE.BoxGeometry(0.36, 0.86, 0.38);
      applyClassicFaceUVs(rArmGeo, CLASSIC_RIGHT_LIMB_RECTS);
      const rArm = new THREE.Mesh(rArmGeo, mat);
      rArm.position.set(-0.64, 0.09, 0);
      root.add(lArm, rArm);
    }

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xf4c89a, roughness: 0.7 }),
    );
    head.position.y = asset.equipSlot === 'pants' ? 1.04 : 0.8;
    root.add(head);

    root.scale.setScalar(0.88);
    root.position.y = asset.equipSlot === 'pants' ? 0.05 : -0.15;
  } else {
    // Game pass floating hexagonal emblem medallion
    const hexColor = new THREE.Color(asset.accentHex);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.14, 6),
      new THREE.MeshStandardMaterial({
        color: hexColor,
        roughness: 0.28,
        metalness: 0.72,
      }),
    );
    disc.rotation.x = Math.PI / 2;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32),
      new THREE.MeshStandardMaterial({
        color: 0xfff4d1,
        emissive: hexColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.5,
      }),
    );
    star.position.z = 0.14;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.045, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 }),
    );
    root.add(disc, star, ring);
  }

  return {
    root,
    disposeExtra: () => {
      for (const tex of textures) tex.dispose();
    },
  };
}

export function AssetPreview3D({ asset, className }: AssetPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 150);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0.45, 0.55, 3.1);
    camera.lookAt(0, 0.02, 0);

    scene.add(new THREE.HemisphereLight(0xfff9e6, 0x243b55, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x60a5fa, 0.65);
    rim.position.set(-2.5, 1.5, -2.5);
    scene.add(rim);

    const { root, disposeExtra } = buildAssetPreviewMesh(asset);
    scene.add(root);

    // Subtle pedestal shadow disc
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d3550, roughness: 0.78, metalness: 0.15 }),
    );
    base.position.y = -0.92;
    scene.add(base);

    let rafId = 0;
    let lastDraw = 0;
    let angle = 0.35;
    let disposed = false;

    const renderFrame = (time: number): void => {
      if (disposed || !renderer) return;
      // Throttle to ~20 fps in preview to keep software WebGL snappy
      if (time - lastDraw >= 48) {
        angle += 0.035;
        root.rotation.y = angle;
        renderer.render(scene, camera);
        lastDraw = time;
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    root.rotation.y = angle;
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      disposeObject3D(root);
      disposeObject3D(base);
      disposeExtra();
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, [asset]);

  if (fallbackMode) {
    return (
      <div
        className={`flex h-40 w-full items-center justify-center rounded-lg border border-white/10 bg-[#0b1829] text-xs text-[#9cb2c9] ${className ?? ''}`}
      >
        معاينة ثلاثية الأبعاد غير متاحة على هذا المتصفح
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="asset-preview-3d"
      className={`h-40 w-full overflow-hidden rounded-lg border border-white/10 bg-[#0b1829] ${className ?? ''}`}
    />
  );
}
