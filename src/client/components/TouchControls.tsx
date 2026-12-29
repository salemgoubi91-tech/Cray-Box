import React, { useCallback, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { normalizeTouchVector } from '../movement';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onJump: (pressed: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
}

const MAX_RADIUS = 44;

export function TouchControls({ onMove, onJump, onLookDelta }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [jumpActive, setJumpActive] = useState(false);

  const updateStick = useCallback(
    (clientX: number, clientY: number) => {
      const pad = padRef.current;
      if (!pad) return;
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(MAX_RADIUS, dist);
      const angle = Math.atan2(dy, dx);
      const ox = dist > 0 ? Math.cos(angle) * clampedDist : 0;
      const oy = dist > 0 ? Math.sin(angle) * clampedDist : 0;
      setKnobOffset({ x: ox, y: oy });

      const normalized = normalizeTouchVector(ox / MAX_RADIUS, -oy / MAX_RADIUS, 0.08);
      onMove(normalized.x, normalized.z);
    },
    [onMove],
  );

  const releaseStick = useCallback(() => {
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  }, [onMove]);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (stickPointerId.current !== null) return;
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    releaseStick();
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>): void => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setJumpActive(true);
    onJump(true);
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>): void => {
    e.stopPropagation();
    setJumpActive(false);
    onJump(false);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div dir="ltr" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right-half transparent touch drag zone for camera orbit */}
      <div
        className="pointer-events-auto absolute right-0 top-16 bottom-28 w-1/2 touch-none"
        aria-label="منطقة تدوير الكاميرا باللمس"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Virtual Movement Thumbstick (bottom-left) */}
      <div
        ref={padRef}
        data-testid="touch-joystick"
        role="application"
        aria-label="عصا التحكم بالحركة"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto absolute bottom-6 left-6 flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-white/35 bg-[#102033]/55 shadow-lg"
      >
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/70 bg-[#f59e0b]/90 shadow-md transition-transform duration-75"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Jump Button (bottom-right) */}
      <button
        type="button"
        data-testid="touch-jump"
        aria-label="قفز"
        onPointerDown={handleJumpDown}
        onPointerUp={handleJumpUp}
        onPointerCancel={handleJumpUp}
        className={`pointer-events-auto absolute bottom-8 right-6 flex h-[74px] w-[74px] touch-none flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform duration-75 ${
          jumpActive
            ? 'scale-95 border-[#fff3d1] bg-[#d97706] text-[#102033]'
            : 'border-white/45 bg-[#102033]/70 text-white'
        }`}
      >
        <ArrowUp className="h-7 w-7" strokeWidth={2.6} />
        <span className="text-[11px] font-semibold leading-none">قفز</span>
      </button>
    </div>
  );
}
