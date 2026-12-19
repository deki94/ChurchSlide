import type { Command, DispatchResult, LiveState } from '@churchslide/core';

/** IPC channel names. The only contract between windows and the main process. */
export const IpcChannel = {
  dispatch: 'churchslide:dispatch',
  getState: 'churchslide:get-state',
  state: 'churchslide:state',
  benchmarkInfo: 'churchslide:benchmark-info',
  benchmarkChooseVideo: 'churchslide:benchmark-choose-video',
  benchmarkStats: 'churchslide:benchmark-stats',
  benchmarkReport: 'churchslide:benchmark-report',
} as const;

/** Per-output measurements reported by an output window in benchmark mode. */
export interface OutputFrameStats {
  /** Rendered frames per second over the last interval (requestAnimationFrame). */
  fps: number;
  /** Cumulative counters from HTMLVideoElement.getVideoPlaybackQuality(). */
  videoFramesTotal: number;
  videoFramesDropped: number;
  videoState: 'none' | 'playing' | 'paused' | 'error';
}

export interface BenchmarkReportRow extends OutputFrameStats {
  outputId: string;
  /** Working set of the output's renderer process. */
  memoryMb: number | null;
}

export interface BenchmarkReport {
  elapsedSeconds: number;
  rows: BenchmarkReportRow[];
  mainMemoryMb: number | null;
}

export interface BenchmarkInfo {
  enabled: boolean;
  outputCount: number;
  textIntervalSeconds: number;
  csvPath: string | null;
  /** Chromium GPU feature status, e.g. { video_decode: 'enabled' }. */
  gpuFeatures: Record<string, string>;
}

/** API exposed to renderer windows by the preload script as `window.churchslide`. */
export interface ChurchSlideApi {
  dispatch(command: Command): Promise<DispatchResult>;
  getState(): Promise<LiveState>;
  /** Subscribes to live state pushes. Returns an unsubscribe function. */
  onState(listener: (state: LiveState) => void): () => void;

  /** Benchmark mode (ROADMAP 0.3, dev tooling). */
  benchmark: {
    info(): Promise<BenchmarkInfo>;
    /** Opens a file dialog; sets the chosen video as background on all outputs. */
    chooseVideo(): Promise<boolean>;
    reportStats(stats: OutputFrameStats): void;
    onReport(listener: (report: BenchmarkReport) => void): () => void;
  };
}
