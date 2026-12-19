import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SLIDE_STYLE, type SlideStyle } from '@churchslide/core';
import type { ThemesSnapshot, ThemeUse } from '../../shared/ipc';

const EMPTY: ThemesSnapshot = { themes: [], defaults: { song: null, text: null } };

/** Themes and defaults for the control window; `reload` after changes. */
export function useThemes(): { snapshot: ThemesSnapshot; reload: () => void } {
  const [snapshot, setSnapshot] = useState<ThemesSnapshot>(EMPTY);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void window.churchslide.themes.list().then((value) => {
      if (active) setSnapshot(value);
    });
    return () => {
      active = false;
    };
  }, [version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { snapshot, reload };
}

/** Style for an item: its own theme, else the default for its use, else the built-in look. */
export function resolveStyle(
  snapshot: ThemesSnapshot,
  themeId: string | undefined,
  use: ThemeUse,
): SlideStyle {
  const byId = (id: string | null | undefined) =>
    id ? snapshot.themes.find((theme) => theme.id === id) : undefined;
  const theme = byId(themeId) ?? byId(snapshot.defaults[use]);
  return theme ? { ...theme.style, transition: theme.transition } : DEFAULT_SLIDE_STYLE;
}
