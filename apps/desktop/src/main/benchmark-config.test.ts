import { describe, expect, it } from 'vitest';
import { parseBenchmarkArgs } from './benchmark-config';

describe('parseBenchmarkArgs', () => {
  it('is disabled by default with a single output', () => {
    expect(parseBenchmarkArgs(['electron', '.'])).toEqual({
      enabled: false,
      outputCount: 1,
      videoPath: null,
      textIntervalSeconds: 3,
    });
  });

  it('defaults to 3 outputs in benchmark mode', () => {
    expect(parseBenchmarkArgs(['--benchmark']).outputCount).toBe(3);
  });

  it('reads options including Windows paths with spaces', () => {
    const config = parseBenchmarkArgs([
      '--benchmark',
      '--bench-outputs=4',
      '--bench-video=C:\\Church Media\\Loop 1080p.mp4',
      '--bench-text-interval=2',
    ]);
    expect(config).toEqual({
      enabled: true,
      outputCount: 4,
      videoPath: 'C:\\Church Media\\Loop 1080p.mp4',
      textIntervalSeconds: 2,
    });
  });

  it('clamps out-of-range and invalid numbers', () => {
    expect(parseBenchmarkArgs(['--benchmark', '--bench-outputs=99']).outputCount).toBe(6);
    expect(parseBenchmarkArgs(['--benchmark', '--bench-outputs=0']).outputCount).toBe(1);
    expect(parseBenchmarkArgs(['--benchmark', '--bench-outputs=abc']).outputCount).toBe(3);
  });

  it('ignores benchmark options without --benchmark', () => {
    const config = parseBenchmarkArgs(['--bench-outputs=4', '--bench-video=x.mp4']);
    expect(config.outputCount).toBe(1);
    expect(config.videoPath).toBeNull();
  });
});
