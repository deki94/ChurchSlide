import type { DisplayMatch, OutputConfig } from '@churchslide/core';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Minimal display description, decoupled from Electron for testability. */
export interface DisplayInfo {
  id: number;
  label: string;
  /** In device-independent pixels (DIP), as Electron reports them. */
  bounds: Rect;
  scaleFactor: number;
}

/** Physical resolution of a display, e.g. 1920x1080 on a 150 % scaled screen. */
export function physicalSize(display: DisplayInfo): { width: number; height: number } {
  return {
    width: Math.round(display.bounds.width * display.scaleFactor),
    height: Math.round(display.bounds.height * display.scaleFactor),
  };
}

export function toDisplayMatch(display: DisplayInfo): DisplayMatch {
  return {
    label: display.label,
    ...physicalSize(display),
    x: Math.round(display.bounds.x),
    y: Math.round(display.bounds.y),
  };
}

/** How well a display fits a saved fingerprint (0 = not at all). */
export function matchScore(match: DisplayMatch, display: DisplayInfo): number {
  const size = physicalSize(display);
  const sameLabel = match.label !== '' && match.label === display.label;
  const sameSize = match.width === size.width && match.height === size.height;
  const samePosition =
    match.x === Math.round(display.bounds.x) && match.y === Math.round(display.bounds.y);
  if (sameLabel && sameSize && samePosition) return 100;
  if (sameLabel && sameSize) return 80;
  if (sameLabel) return 60; // same screen, resolution changed
  if (sameSize && samePosition) return 50; // same place and size, name changed (driver, adapter)
  return 0;
}

/**
 * Finds the display that best matches a saved fingerprint (ADR-0006).
 * Ties (e.g. two identical projectors) go to the display closest to the saved position.
 */
export function findDisplay(
  match: DisplayMatch,
  displays: readonly DisplayInfo[],
): DisplayInfo | undefined {
  let best: { display: DisplayInfo; score: number; distance: number } | undefined;
  for (const display of displays) {
    const score = matchScore(match, display);
    if (score === 0) continue;
    const distance = Math.hypot(display.bounds.x - match.x, display.bounds.y - match.y);
    if (!best || score > best.score || (score === best.score && distance < best.distance)) {
      best = { display, score, distance };
    }
  }
  return best?.display;
}

export type OutputPlacement =
  | { kind: 'fullscreen'; display: DisplayInfo }
  | { kind: 'window'; bounds: Rect }
  | { kind: 'hidden' };

export type OutputPlanStatus =
  /** Fullscreen on its display. */
  | 'ok'
  /** Its display is not connected; shown as a window (development) or hidden. */
  | 'no-display'
  | 'disabled';

export interface OutputPlan {
  outputId: string;
  placement: OutputPlacement;
  status: OutputPlanStatus;
  /** Set when an unassigned output was given a display; the caller should save it. */
  assigned?: DisplayMatch;
}

export interface PlanOptions {
  /** Show outputs without a display as small windows on the control display. */
  windowedFallback: boolean;
}

const TILE_WIDTH = 640;
const TILE_HEIGHT = 360;
const TILE_MARGIN = 40;
const TILE_STEP = 60;

/**
 * Decides where each output goes (ARCHITECTURE §6):
 * 1. Outputs with a saved display get the best matching connected display.
 * 2. Unassigned outputs get the first free external display (left to right) and remember it.
 * 3. Outputs never go fullscreen on the control display (safety rule).
 * 4. Outputs without a display are hidden, or small windows when `windowedFallback` is on.
 */
export function planOutputs(
  outputs: readonly OutputConfig[],
  displays: readonly DisplayInfo[],
  controlDisplayId: number,
  options: PlanOptions,
): OutputPlan[] {
  const external = displays
    .filter((display) => display.id !== controlDisplayId)
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  const used = new Set<number>();
  const plans = new Map<string, OutputPlan>();

  // Pass 1: outputs that remember a display claim it first.
  for (const output of outputs) {
    if (!output.enabled) {
      plans.set(output.id, {
        outputId: output.id,
        placement: { kind: 'hidden' },
        status: 'disabled',
      });
      continue;
    }
    if (!output.display) continue;
    const display = findDisplay(
      output.display,
      external.filter((d) => !used.has(d.id)),
    );
    if (display) {
      used.add(display.id);
      plans.set(output.id, {
        outputId: output.id,
        placement: { kind: 'fullscreen', display },
        status: 'ok',
      });
    }
  }

  // Pass 2: unassigned outputs take free external displays.
  for (const output of outputs) {
    if (plans.has(output.id) || output.display) continue;
    const display = external.find((d) => !used.has(d.id));
    if (display) {
      used.add(display.id);
      plans.set(output.id, {
        outputId: output.id,
        placement: { kind: 'fullscreen', display },
        status: 'ok',
        assigned: toDisplayMatch(display),
      });
    }
  }

  // Pass 3: the rest have no display.
  const control = displays.find((display) => display.id === controlDisplayId);
  const origin = control?.bounds ?? { x: 0, y: 0 };
  let tile = 0;
  return outputs.map((output) => {
    const plan = plans.get(output.id);
    if (plan) return plan;
    if (!options.windowedFallback) {
      return { outputId: output.id, placement: { kind: 'hidden' }, status: 'no-display' };
    }
    const bounds = {
      x: origin.x + TILE_MARGIN + tile * TILE_STEP,
      y: origin.y + TILE_MARGIN + tile * TILE_STEP,
      width: TILE_WIDTH,
      height: TILE_HEIGHT,
    };
    tile++;
    return { outputId: output.id, placement: { kind: 'window', bounds }, status: 'no-display' };
  });
}

/** True when two placements put the window in the same place (no need to move it). */
export function samePlacement(a: OutputPlacement, b: OutputPlacement): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'hidden':
      return true;
    case 'window':
      return b.kind === 'window' && JSON.stringify(a.bounds) === JSON.stringify(b.bounds);
    case 'fullscreen':
      return (
        b.kind === 'fullscreen' &&
        a.display.id === b.display.id &&
        JSON.stringify(a.display.bounds) === JSON.stringify(b.display.bounds) &&
        a.display.scaleFactor === b.display.scaleFactor
      );
  }
}
