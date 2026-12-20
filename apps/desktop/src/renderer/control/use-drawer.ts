import { useCallback, useEffect, useState, type PointerEvent } from 'react';

const KEY = 'churchslide.drawer';
const MIN_HEIGHT = 140;

interface DrawerState {
  open: boolean;
  height: number;
}

function load(): DrawerState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<DrawerState>;
    return {
      open: saved.open ?? true,
      height: typeof saved.height === 'number' ? saved.height : 240,
    };
  } catch {
    return { open: true, height: 240 };
  }
}

/** Library drawer at the bottom: open/closed and its height, remembered between starts. */
export function useDrawer() {
  const [state, setState] = useState<DrawerState>(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  const toggle = useCallback(() => setState((s) => ({ ...s, open: !s.open })), []);
  const openDrawer = useCallback(() => setState((s) => (s.open ? s : { ...s, open: true })), []);

  /** Drag the top edge to resize. */
  const startResize = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = state.height;
      const move = (e: globalThis.PointerEvent) => {
        const max = Math.round(window.innerHeight * 0.65);
        const height = Math.min(max, Math.max(MIN_HEIGHT, startHeight + startY - e.clientY));
        setState((s) => ({ ...s, open: true, height }));
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [state.height],
  );

  return { ...state, toggle, openDrawer, startResize };
}
