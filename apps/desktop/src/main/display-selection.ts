/** Minimal display description, decoupled from Electron for testability. */
export interface DisplayInfo {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
}

export type OutputWindowPlan =
  | { kind: 'fullscreen'; display: DisplayInfo }
  | { kind: 'window'; bounds: { x: number; y: number; width: number; height: number } };

const TILE_WIDTH = 640;
const TILE_HEIGHT = 360;
const TILE_MARGIN = 40;
const TILE_STEP = 60;

/**
 * Plans where `count` output windows go: one per non-control display (fullscreen),
 * and any remaining outputs as small cascaded windows on the control display, so a
 * laptop alone can still run several outputs (development and benchmarks).
 * Outputs never go fullscreen on the control display.
 */
export function planOutputWindows(
  displays: readonly DisplayInfo[],
  controlDisplayId: number,
  count: number,
): OutputWindowPlan[] {
  const external = displays
    .filter((display) => display.id !== controlDisplayId)
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  const control = displays.find((display) => display.id === controlDisplayId);
  const origin = control?.bounds ?? { x: 0, y: 0 };

  const plans: OutputWindowPlan[] = [];
  for (let i = 0; i < count; i++) {
    const display = external[i];
    if (display) {
      plans.push({ kind: 'fullscreen', display });
    } else {
      const tile = i - external.length;
      plans.push({
        kind: 'window',
        bounds: {
          x: origin.x + TILE_MARGIN + tile * TILE_STEP,
          y: origin.y + TILE_MARGIN + tile * TILE_STEP,
          width: TILE_WIDTH,
          height: TILE_HEIGHT,
        },
      });
    }
  }
  return plans;
}
