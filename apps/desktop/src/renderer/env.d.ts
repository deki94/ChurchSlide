import type { PresenterApi } from '../shared/ipc';

declare global {
  interface Window {
    presenter: PresenterApi;
  }
}

export {};
