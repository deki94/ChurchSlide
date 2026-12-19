/** Minimal display description, decoupled from Electron for testability. */
export interface DisplayInfo {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
}

/**
 * Picks the display for the first output: the first display that is not
 * the one hosting the control window. Returns null when only one display exists,
 * so an output never covers the control window (ARCHITECTURE §6 safety rule).
 *
 * Full fingerprint-based binding comes in ROADMAP 1.3.
 */
export function pickOutputDisplay(
  displays: readonly DisplayInfo[],
  controlDisplayId: number,
): DisplayInfo | null {
  const candidates = displays
    .filter((display) => display.id !== controlDisplayId)
    // Stable order: left to right, then top to bottom.
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  return candidates[0] ?? null;
}
