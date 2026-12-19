import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { app, dialog, ipcMain, type IpcMainEvent } from 'electron';
import type { Engine } from '@churchslide/core';
import { IpcChannel, type BenchmarkInfo, type OutputFrameStats } from '../shared/ipc';
import { BENCHMARK_LYRICS, type BenchmarkConfig } from './benchmark-config';
import { BENCHMARK_CSV_HEADER, BenchmarkRecorder } from './benchmark-recorder';
import { SUPPORTED_VIDEO_EXTENSIONS } from './http-range';
import { registerMediaFile } from './media-protocol';

const REPORT_INTERVAL_MS = 5000;

export interface BenchmarkWindows {
  control: () => BrowserWindow | null;
  outputs: () => ReadonlyMap<string, BrowserWindow>;
  outputIdFor: (event: IpcMainEvent) => string | undefined;
}

function timestampForFile(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function isFrameStats(value: unknown): value is OutputFrameStats {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['fps'] === 'number' &&
    typeof v['videoFramesTotal'] === 'number' &&
    typeof v['videoFramesDropped'] === 'number' &&
    ['none', 'playing', 'paused', 'error'].includes(v['videoState'] as string)
  );
}

function setVideoBackground(engine: Engine, filePath: string): void {
  const mediaId = registerMediaFile(filePath);
  engine.dispatch(
    { type: 'background.set', background: { kind: 'video', mediaId, loop: true } },
    'automation',
  );
}

/**
 * Benchmark mode (ROADMAP 0.3): cycles lyrics on all outputs, plays a looping
 * video background, collects per-output frame stats and writes them to a CSV file.
 * Development tooling only; never active in normal use.
 */
export function registerBenchmarkIpc(
  config: BenchmarkConfig,
  engine: Engine,
  windows: BenchmarkWindows,
): void {
  const csvPath = config.enabled
    ? join(app.getPath('userData'), 'benchmarks', `benchmark-${timestampForFile(new Date())}.csv`)
    : null;

  ipcMain.handle(IpcChannel.benchmarkInfo, (): BenchmarkInfo => {
    const gpu = app.getGPUFeatureStatus() as unknown as Record<string, string>;
    return {
      enabled: config.enabled,
      outputCount: config.outputCount,
      textIntervalSeconds: config.textIntervalSeconds,
      csvPath,
      gpuFeatures: { ...gpu },
    };
  });

  ipcMain.handle(IpcChannel.benchmarkChooseVideo, async (event) => {
    const control = windows.control();
    if (!config.enabled || !control || event.sender !== control.webContents) return false;
    const result = await dialog.showOpenDialog(control, {
      title: 'Choose a video background',
      properties: ['openFile'],
      filters: [{ name: 'Videos', extensions: SUPPORTED_VIDEO_EXTENSIONS }],
    });
    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) return false;
    setVideoBackground(engine, filePath);
    return true;
  });

  if (!config.enabled || !csvPath) return;

  const recorder = new BenchmarkRecorder(Date.now());

  ipcMain.on(IpcChannel.benchmarkStats, (event, stats: unknown) => {
    const outputId = windows.outputIdFor(event);
    if (outputId && isFrameStats(stats)) recorder.addSample(outputId, stats);
  });

  void app.whenReady().then(async () => {
    await mkdir(join(app.getPath('userData'), 'benchmarks'), { recursive: true });
    const gpu = JSON.stringify(app.getGPUFeatureStatus());
    await writeFile(
      csvPath,
      `# ChurchSlide benchmark ${new Date().toISOString()} outputs=${config.outputCount} gpu=${gpu}\n${BENCHMARK_CSV_HEADER}\n`,
    );
    console.info(`[benchmark] writing ${csvPath}`);

    if (config.videoPath) setVideoBackground(engine, config.videoPath);

    let lyricIndex = 0;
    const showNextLyric = () => {
      const text = BENCHMARK_LYRICS[lyricIndex % BENCHMARK_LYRICS.length] ?? '';
      lyricIndex++;
      engine.dispatch({ type: 'slide.showText', text }, 'automation');
    };
    showNextLyric();
    setInterval(showNextLyric, config.textIntervalSeconds * 1000);

    setInterval(() => {
      const metrics = app.getAppMetrics();
      const memoryByPid = new Map(metrics.map((m) => [m.pid, m.memory.workingSetSize / 1024]));
      const memoryByOutput = new Map<string, number>();
      for (const [outputId, window] of windows.outputs()) {
        if (window.isDestroyed()) continue;
        const memory = memoryByPid.get(window.webContents.getOSProcessId());
        if (memory !== undefined) memoryByOutput.set(outputId, memory);
      }
      const browser = metrics.find((m) => m.type === 'Browser');
      const report = recorder.report(
        Date.now(),
        memoryByOutput,
        browser ? browser.memory.workingSetSize / 1024 : null,
      );
      const lines = BenchmarkRecorder.toCsvLines(report);
      if (lines.length > 0) void appendFile(csvPath, `${lines.join('\n')}\n`);
      const control = windows.control();
      if (control && !control.isDestroyed()) {
        control.webContents.send(IpcChannel.benchmarkReport, report);
      }
    }, REPORT_INTERVAL_MS);
  });
}
