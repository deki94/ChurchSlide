import type { ChurchSlideApi } from '../shared/ipc';

declare global {
  interface Window {
    churchslide: ChurchSlideApi;
  }
}

export {};
