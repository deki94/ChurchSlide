import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { Command, LiveState } from '@churchslide/core';
import { IpcChannel, type ChurchSlideApi } from '../shared/ipc';

// Minimal, typed bridge. Renderers never get direct access to ipcRenderer or Node.
const api: ChurchSlideApi = {
  dispatch: (command: Command) => ipcRenderer.invoke(IpcChannel.dispatch, command),
  getState: () => ipcRenderer.invoke(IpcChannel.getState),
  onState: (listener) => {
    const handler = (_event: IpcRendererEvent, state: LiveState) => listener(state);
    ipcRenderer.on(IpcChannel.state, handler);
    return () => {
      ipcRenderer.removeListener(IpcChannel.state, handler);
    };
  },
};

contextBridge.exposeInMainWorld('churchslide', api);
