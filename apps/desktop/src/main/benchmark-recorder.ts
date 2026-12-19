import type { BenchmarkReport, BenchmarkReportRow, OutputFrameStats } from '../shared/ipc';

export const BENCHMARK_CSV_HEADER =
  'elapsed_s,output,fps,video_frames_total,video_frames_dropped,video_state,output_memory_mb,main_memory_mb';

/**
 * Collects the latest stats per output and turns them into reports / CSV lines.
 * Pure logic, no Electron, so it can be unit tested.
 */
export class BenchmarkRecorder {
  private readonly latest = new Map<string, OutputFrameStats>();

  constructor(private readonly startedAt: number) {}

  addSample(outputId: string, stats: OutputFrameStats): void {
    this.latest.set(outputId, stats);
  }

  removeOutput(outputId: string): void {
    this.latest.delete(outputId);
  }

  report(
    now: number,
    memoryMbByOutput: ReadonlyMap<string, number>,
    mainMemoryMb: number | null,
  ): BenchmarkReport {
    const rows: BenchmarkReportRow[] = [...this.latest.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([outputId, stats]) => ({
        outputId,
        ...stats,
        memoryMb: memoryMbByOutput.get(outputId) ?? null,
      }));
    return { elapsedSeconds: Math.round((now - this.startedAt) / 1000), rows, mainMemoryMb };
  }

  static toCsvLines(report: BenchmarkReport): string[] {
    const fmt = (value: number | null) => (value === null ? '' : String(Math.round(value)));
    return report.rows.map((row) =>
      [
        report.elapsedSeconds,
        row.outputId,
        row.fps.toFixed(1),
        row.videoFramesTotal,
        row.videoFramesDropped,
        row.videoState,
        fmt(row.memoryMb),
        fmt(report.mainMemoryMb),
      ].join(','),
    );
  }
}
