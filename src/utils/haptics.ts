/**
 * Lightweight, safe tactile haptic feedback helper for supported mobile browsers (Android Chrome/PWA).
 * Silently no-ops on desktop, iOS Safari (no Vibration API), or when user prefers reduced motion.
 */
export type HapticPattern = 'light' | 'medium' | 'success' | 'warning';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 22,
  success: [14, 36, 18],
  warning: [24, 30, 24],
};

export function triggerHaptic(kind: HapticPattern = 'light'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Ignore restricted/unsupported vibration contexts
  }
}
