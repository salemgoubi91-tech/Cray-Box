import { clamp } from '../shared/math';

/**
 * Client-only camera framing calculations derived strictly from avatar dimensions.
 * Never imported by server code.
 */
export interface AvatarCameraMetrics {
  /** Total height of the visual avatar in meters (feet Y=0 to crown). */
  height: number;
  /** Torso/body width of the avatar in meters. */
  width: number;
  /** Vertical perspective FOV in degrees. */
  fovDeg: number;
  /** Narrow/mobile viewport flag. */
  isNarrow: boolean;
}

export interface CameraFraming {
  /** Target look-at height above feet (near mid-chest / shoulders, never above head). */
  playTargetY: number;
  /** Target look-at height for the avatar editor preview view. */
  editorTargetY: number;
  /** Default orbit distance proportional to avatar height. */
  defaultDistance: number;
  /** Minimum allowed zoom distance guaranteed not to clip the head. */
  minDistance: number;
  /** Maximum allowed zoom distance proportional to avatar height. */
  maxDistance: number;
  /** Shift-lock over-the-shoulder side offset derived from body width. */
  shiftLockSideOffset: number;
  /** Editor side offset for wide vs narrow screens. */
  editorSideOffset: number;
  /** Editor orbit distance proportional to avatar height so full body fits cleanly. */
  editorDistance: number;
  /** Safe minimum camera height above feet/ground plane. */
  minCameraYAboveFeet: number;
}

export function computeAvatarCameraFraming(metrics: AvatarCameraMetrics): CameraFraming {
  const safeHeight = Number.isFinite(metrics.height) ? clamp(metrics.height, 0.8, 3.2) : 1.75;
  const safeWidth = Number.isFinite(metrics.width) ? clamp(metrics.width, 0.3, 1.4) : 0.48;
  const fovDeg = Number.isFinite(metrics.fovDeg) ? clamp(metrics.fovDeg, 30, 95) : 58;
  const tanHalfFov = Math.tan(((fovDeg * Math.PI) / 180) / 2);

  // Mid-chest / shoulder anchor (~66% of height): for 1.75 m => 1.155 m (inside torso 0.72..1.26)
  const playTargetY = Number((safeHeight * 0.66).toFixed(4));
  // Editor aims near center of figure so feet through asymmetric crest stay framed
  const editorTargetY = Number(
    (safeHeight * 0.52 + (metrics.isNarrow ? -safeHeight * 0.14 : 0)).toFixed(4),
  );

  // Minimum distance ensures head top (+0.34*H + ~0.08*H crest allowance) fits within 68% of half-height
  const headroomAboveTarget = safeHeight * 0.44;
  const minNoClipDist = headroomAboveTarget / (tanHalfFov * 0.68);
  const minDistance = Number(Math.max(2.4, Math.min(4.8, Math.max(minNoClipDist, safeHeight * 1.65))).toFixed(4));
  const defaultDistance = Number(clamp(safeHeight * 4.2, minDistance + 1.5, 16).toFixed(4));
  const maxDistance = Number(clamp(safeHeight * 14, defaultDistance + 6, 32).toFixed(4));

  // Shoulder offset scales gently with avatar width so shift-lock reticle clears the head cleanly
  const shiftLockSideOffset = Number(clamp(safeWidth * 1.65, 0.62, 1.35).toFixed(4));
  const editorSideOffset = metrics.isNarrow ? 0 : Number(clamp(safeWidth * 1.1, 0.48, 0.85).toFixed(4));
  const editorDistance = Number(
    clamp(safeHeight * (metrics.isNarrow ? 3.9 : 2.75), minDistance + 0.8, 12).toFixed(4),
  );

  return {
    playTargetY,
    editorTargetY,
    defaultDistance,
    minDistance,
    maxDistance,
    shiftLockSideOffset,
    editorSideOffset,
    editorDistance,
    minCameraYAboveFeet: Number(clamp(safeHeight * 0.25, 0.32, 0.72).toFixed(4)),
  };
}
