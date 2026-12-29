import React, { useCallback, useRef, useState } from 'react';
import { ArrowUp, Hand, Move } from 'lucide-react';
import { normalizeTouchVector } from '../../client/movement';
import { useI18n } from '../../i18n/I18nProvider';

interface MobileTouchHudProps {
  onMove: (x: number, y: number) => void;
  onJump: (pressed: boolean) => void;
  onInteract?: () => void;
  onLookDelta: (dx: number, dy: number) => void;
  onZoomDelta?: (delta: number) => void;
}

const STICK_RADIUS = 44;

interface ActivePointer {
  x: number;
  y: number;
}

export function MobileTouchHud({
  onMove,
  onJump,
  onInteract,
  onLookDelta,
  onZoomDelta,
}: MobileTouchHudProps) {
  const { t } = useI18n();

  // Dynamic thumbstick origin (follows user's first touch inside bottom-left zone)
  const stickPointerId = useRef<number | null>(null);
  const [stickOrigin, setStickOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [jumpActive, setJumpActive] = useState(false);
  const [interactActive, setInteractActive] = useState(false);

  // Camera orbit & 2-finger pinch-to-zoom tracking
  const lookPointers = useRef<Map<number, ActivePointer>>(new Map());
  const lastPinchDistance = useRef<number | null>(null);

  const updateStick = useCallback(
    (originX: number, originY: number, clientX: number, clientY: number) => {
      const dx = clientX - originX;
      const dy = clientY - originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(STICK_RADIUS, dist);
      const angle = Math.atan2(dy, dx);
      const ox = dist > 0 ? Math.cos(angle) * clamped : 0;
      const oy = dist > 0 ? Math.sin(angle) * clamped : 0;
      setKnobOffset({ x: ox, y: oy });

      const normalized = normalizeTouchVector(ox / STICK_RADIUS, -oy / STICK_RADIUS, 0.08);
      onMove(normalized.x, normalized.z);
    },
    [onMove],
  );

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    setStickOrigin({ x: ox, y: oy });
    setKnobOffset({ x: 0, y: 0 });
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId || !stickOrigin) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    updateStick(rect.left + stickOrigin.x, rect.top + stickOrigin.y, e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setStickOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setJumpActive(true);
    onJump(true);
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setJumpActive(false);
    onJump(false);
  };

  const handleInteractDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setInteractActive(true);
  };

  const handleInteractUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (interactActive && onInteract) {
      onInteract();
    }
    setInteractActive(false);
  };

  const getPinchDistance = (): number | null => {
    const pts = Array.from(lookPointers.current.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    lookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (lookPointers.current.size === 2) {
      lastPinchDistance.current = getPinchDistance();
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = lookPointers.current.get(e.pointerId);
    if (!prev) return;
    e.stopPropagation();

    if (lookPointers.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      lookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      onLookDelta(dx, dy);
      return;
    }

    lookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const nextDist = getPinchDistance();
    if (nextDist !== null && lastPinchDistance.current !== null && onZoomDelta) {
      const delta = (lastPinchDistance.current - nextDist) * 0.04;
      onZoomDelta(delta);
    }
    lastPinchDistance.current = nextDist;
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookPointers.current.has(e.pointerId)) return;
    lookPointers.current.delete(e.pointerId);
    if (lookPointers.current.size < 2) {
      lastPinchDistance.current = null;
    }
  };

  return (
    <div dir="ltr" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right-half camera orbit & 2-finger pinch-to-zoom zone */}
      <div
        role="application"
        aria-label={t('hud.lookZoneAria')}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto absolute right-0 top-[calc(env(safe-area-inset-top,0px)+64px)] bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] w-1/2 touch-none"
      >
        <div className="pointer-events-none absolute top-2 right-[max(12px,env(safe-area-inset-right,0px))] max-w-[calc(100%-24px)] rounded-[8px] border border-white/15 bg-[#13141A]/65 px-2.5 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm [@media(max-height:460px)]:hidden">
          {t('hud.pinchHint')}
        </div>
      </div>

      {/* Bottom-left dynamic thumbstick zone */}
      <div
        role="application"
        aria-label={t('hud.joystickAria')}
        data-testid="mobile-dynamic-joystick-zone"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto absolute bottom-0 left-0 top-[calc(env(safe-area-inset-top,0px)+64px)] w-[46%] touch-none"
      >
        {stickOrigin ? (
          <div
            className="pointer-events-none absolute flex h-24 w-24 sm:h-28 sm:w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/45 bg-[#13141A]/65 backdrop-blur-sm"
            style={{ left: stickOrigin.x, top: stickOrigin.y }}
          >
            <div
              className="h-11 w-11 sm:h-12 sm:w-12 rounded-full border border-white/80 bg-[#00A8E8]/85 shadow-sm"
              style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
            />
          </div>
        ) : (
          <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] left-[max(16px,env(safe-area-inset-left,0px))] flex h-[84px] w-[84px] [@media(max-height:460px)]:bottom-[calc(env(safe-area-inset-bottom,0px)+66px)] [@media(max-height:460px)]:h-[74px] [@media(max-height:460px)]:w-[74px] items-center justify-center rounded-full border border-dashed border-white/40 bg-[#13141A]/45 text-white/75">
            <Move size={22} aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Bottom-right action cluster: Interact + Jump (safe-area aware for portrait & landscape) */}
      <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] right-[max(16px,env(safe-area-inset-right,0px))] flex items-end gap-3 [@media(max-height:460px)]:bottom-[calc(env(safe-area-inset-bottom,0px)+66px)] [@media(max-height:460px)]:gap-2.5">
        {onInteract && (
          <button
            type="button"
            data-testid="mobile-interact-btn"
            aria-label={t('hud.interactAria')}
            onPointerDown={handleInteractDown}
            onPointerUp={handleInteractUp}
            onPointerCancel={() => setInteractActive(false)}
            className={`pointer-events-auto flex h-[56px] w-[56px] [@media(max-height:460px)]:h-[50px] [@media(max-height:460px)]:w-[50px] touch-none flex-col items-center justify-center gap-0.5 rounded-full border text-white transition-transform duration-75 cursor-pointer ${
              interactActive
                ? 'scale-95 border-white bg-[#00A8E8]'
                : 'border-white/40 bg-[#13141A]/75 backdrop-blur-sm'
            }`}
          >
            <Hand size={20} strokeWidth={2.2} aria-hidden="true" />
            <span className="text-[10px] font-semibold leading-none">{t('hud.interact')}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="mobile-jump-btn"
          aria-label={t('hud.jump')}
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
          className={`pointer-events-auto flex h-[68px] w-[68px] [@media(max-height:460px)]:h-[60px] [@media(max-height:460px)]:w-[60px] touch-none flex-col items-center justify-center gap-0.5 rounded-full border text-white transition-transform duration-75 cursor-pointer ${
            jumpActive
              ? 'scale-95 border-white bg-[#FF4D4D]'
              : 'border-white/40 bg-[#13141A]/75 backdrop-blur-sm'
          }`}
        >
          <ArrowUp size={24} strokeWidth={2.5} aria-hidden="true" />
          <span className="text-[11px] font-semibold leading-none">{t('hud.jump')}</span>
        </button>
      </div>
    </div>
  );
}
