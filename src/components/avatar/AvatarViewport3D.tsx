import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ModularAvatar } from '../../client/avatar/modularRig';
import { AvatarAnimationState, AvatarConfig } from '../../client/avatar/schema';
import { useI18n } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme/ThemeProvider';

interface AvatarViewport3DProps {
  config: AvatarConfig;
  emote: AvatarAnimationState;
}

export function AvatarViewport3D({ config, emote }: AvatarViewport3DProps) {
  const { t } = useI18n();
  const { isDark } = useTheme();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<ModularAvatar | null>(null);
  const emoteRef = useRef<AvatarAnimationState>(emote);
  const yawRef = useRef(0.35);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    emoteRef.current = emote;
  }, [emote]);

  useEffect(() => {
    if (avatarRef.current) {
      avatarRef.current.setConfig(config);
    }
  }, [config]);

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

    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 340);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 1.35, 4.9);
    camera.lookAt(0, 1.05, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xc9d2de, 1.35));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xd9e8f5, 0.65);
    fillLight.position.set(-3, 2.5, -2.5);
    scene.add(fillLight);

    const avatar = new ModularAvatar(config);
    avatarRef.current = avatar;
    avatar.root.position.y = 0;
    scene.add(avatar.root);

    // Subtle soft neutral pedestal disc
    const pedestalGeo = new THREE.CylinderGeometry(0.95, 1.02, 0.08, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x2b2f3d : 0xdde2ea,
      roughness: 0.9,
      metalness: 0.02,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.04;
    scene.add(pedestal);

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const frame = (now: number) => {
      if (disposed || !renderer) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (!dragRef.current.active) {
        yawRef.current += dt * 0.2;
      }
      avatar.root.rotation.y = yawRef.current;

      const currentEmote = emoteRef.current;
      const speed = currentEmote === 'run' ? 12 : currentEmote === 'walk' ? 6 : 0;
      avatar.updateAnimation(dt, speed, currentEmote !== 'jump', 0, elapsed, currentEmote);
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      avatar.dispose();
      avatarRef.current = null;
      pedestalGeo.dispose();
      pedestalMat.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
    };
    // Rebuild renderer only when theme switches pedestal tone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDark]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { active: true, lastX: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    yawRef.current += dx * 0.012;
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  if (fallbackMode) {
    return (
      <div className="flex h-[360px] w-full flex-col items-center justify-center rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] p-6 text-center">
        <div
          className="h-24 w-16 rounded-[10px] border border-[var(--cb-border)] mb-3"
          style={{ backgroundColor: config.bodyColors.torso }}
        />
        <p className="cb-body-sm text-[var(--cb-text-secondary)]">
          {t('avatar.viewportFallback')}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[360px] sm:h-[420px] w-full overflow-hidden rounded-[12px] border border-[var(--cb-border)] bg-[#EFF1F5] dark:bg-[#242834] select-none touch-none cursor-grab active:cursor-grabbing">
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="h-full w-full"
      />
      <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center">
        <span className="cb-caption rounded-[6px] border border-[var(--cb-border)] bg-[var(--cb-surface)]/90 px-2.5 py-1 text-[var(--cb-text-secondary)]">
          {t('avatar.dragHint')}
        </span>
      </div>
    </div>
  );
}
