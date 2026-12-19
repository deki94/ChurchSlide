import { useEffect, useState } from 'react';
import type { OutputWindowConfig } from '../../shared/ipc';

/** Configuration of this output window (picture adjustment, identify), pushed by the main process. */
export function useOutputConfig(): OutputWindowConfig | null {
  const [config, setConfig] = useState<OutputWindowConfig | null>(null);
  useEffect(() => {
    let disposed = false;
    const unsubscribe = window.churchslide.outputWindow.onConfig((next) => {
      if (!disposed) setConfig(next);
    });
    void window.churchslide.outputWindow.getConfig().then((initial) => {
      if (!disposed && initial) setConfig((current) => current ?? initial);
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);
  return config;
}
