import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { Command, LiveState } from '@churchslide/core';
import {
  IpcChannel,
  type BenchmarkReport,
  type ChurchSlideApi,
  type OutputFrameStats,
  type OutputPatch,
  type OutputsSnapshot,
  type OutputWindowConfig,
} from '../shared/ipc';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

// Minimal, typed bridge. Renderers never get direct access to ipcRenderer or Node.
const api: ChurchSlideApi = {
  dispatch: (command: Command) => ipcRenderer.invoke(IpcChannel.dispatch, command),
  getState: () => ipcRenderer.invoke(IpcChannel.getState),
  onState: (listener) => subscribe<LiveState>(IpcChannel.state, listener),
  outputs: {
    get: () => ipcRenderer.invoke(IpcChannel.outputsGet),
    update: (outputId: string, patch: OutputPatch) =>
      ipcRenderer.invoke(IpcChannel.outputsUpdate, outputId, patch),
    identify: () => ipcRenderer.invoke(IpcChannel.outputsIdentify),
    onChanged: (listener) => subscribe<OutputsSnapshot>(IpcChannel.outputsChanged, listener),
  },
  outputWindow: {
    getConfig: () => ipcRenderer.invoke(IpcChannel.outputWindowGetConfig),
    onConfig: (listener) => subscribe<OutputWindowConfig>(IpcChannel.outputWindowConfig, listener),
  },
  logo: {
    choose: () => ipcRenderer.invoke(IpcChannel.logoChoose),
    clear: () => ipcRenderer.invoke(IpcChannel.logoClear),
  },
  diagnostics: {
    copy: () => ipcRenderer.invoke(IpcChannel.diagnosticsCopy),
  },
  benchmark: {
    info: () => ipcRenderer.invoke(IpcChannel.benchmarkInfo),
    chooseVideo: () => ipcRenderer.invoke(IpcChannel.benchmarkChooseVideo),
    reportStats: (stats: OutputFrameStats) => ipcRenderer.send(IpcChannel.benchmarkStats, stats),
    onReport: (listener) => subscribe<BenchmarkReport>(IpcChannel.benchmarkReport, listener),
  },
};

contextBridge.exposeInMainWorld('churchslide', api);
