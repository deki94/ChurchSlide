import type { Command, DispatchResult, LiveState } from '@presenter/core';

/** IPC channel names. The only contract between windows and the main process. */
export const IpcChannel = {
  dispatch: 'presenter:dispatch',
  getState: 'presenter:get-state',
  state: 'presenter:state',
} as const;

/** API exposed to renderer windows by the preload script as `window.presenter`. */
export interface PresenterApi {
  dispatch(command: Command): Promise<DispatchResult>;
  getState(): Promise<LiveState>;
  /** Subscribes to live state pushes. Returns an unsubscribe function. */
  onState(listener: (state: LiveState) => void): () => void;
}
