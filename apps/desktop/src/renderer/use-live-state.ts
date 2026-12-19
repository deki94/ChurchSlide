import { useEffect, useState } from 'react';
import { initialLiveState, type LiveState } from '@churchslide/core';

/** Mirrors the Engine's live state in a renderer window. */
export function useLiveState(): LiveState {
  const [state, setState] = useState<LiveState>(initialLiveState);

  useEffect(() => {
    let disposed = false;
    // Ignore updates older than what we already have (push and pull can race).
    const accept = (next: LiveState) => {
      if (disposed) return;
      setState((current) => (next.revision >= current.revision ? next : current));
    };
    const unsubscribe = window.churchslide.onState(accept);
    void window.churchslide.getState().then(accept);
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  return state;
}
