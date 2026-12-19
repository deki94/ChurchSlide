import { describe, expect, it } from 'vitest';
import { BENCHMARK_CSV_HEADER, BenchmarkRecorder } from './benchmark-recorder';

const stats = (fps: number, dropped = 0) => ({
  fps,
  videoFramesTotal: 1000,
  videoFramesDropped: dropped,
  videoState: 'playing' as const,
});

describe('BenchmarkRecorder', () => {
  it('reports the latest sample per output, sorted by output id', () => {
    const recorder = new BenchmarkRecorder(0);
    recorder.addSample('output-2', stats(59));
    recorder.addSample('output-1', stats(50));
    recorder.addSample('output-1', stats(60, 2));

    const report = recorder.report(12_400, new Map([['output-1', 180.4]]), 95);

    expect(report.elapsedSeconds).toBe(12);
    expect(report.mainMemoryMb).toBe(95);
    expect(report.rows.map((row) => [row.outputId, row.fps, row.memoryMb])).toEqual([
      ['output-1', 60, 180.4],
      ['output-2', 59, null],
    ]);
  });

  it('forgets removed outputs', () => {
    const recorder = new BenchmarkRecorder(0);
    recorder.addSample('output-1', stats(60));
    recorder.removeOutput('output-1');
    expect(recorder.report(0, new Map(), null).rows).toEqual([]);
  });

  it('formats CSV lines matching the header', () => {
    const recorder = new BenchmarkRecorder(0);
    recorder.addSample('output-1', stats(59.94, 3));
    const lines = BenchmarkRecorder.toCsvLines(
      recorder.report(5000, new Map([['output-1', 200.6]]), null),
    );
    expect(lines).toEqual(['5,output-1,59.9,1000,3,playing,201,']);
    expect(lines[0]?.split(',')).toHaveLength(BENCHMARK_CSV_HEADER.split(',').length);
  });
});
