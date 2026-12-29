/**
 * Shared client-side device capability & rendering profile helpers.
 * Never alters physics, movement speed, collider size, or multiplayer rules.
 */

export function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePrimary = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;

  // True touch-first phones/tablets match coarse pointer (and usually hover: none).
  // Narrow desktop windows with a mouse MUST NOT trigger touch controls.
  if (coarsePrimary && noHover) return true;
  if (coarsePrimary && maxTouchPoints > 0) return true;
  return false;
}

export function isMobileRenderProfile(): boolean {
  if (typeof window === 'undefined') return false;
  if (isTouchCapableDevice()) {
    return true;
  }
  const ua = navigator.userAgent || '';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}
