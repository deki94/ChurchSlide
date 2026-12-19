export interface BenchmarkConfig {
  enabled: boolean;
  outputCount: number;
  videoPath: string | null;
  textIntervalSeconds: number;
}

export const MAX_BENCHMARK_OUTPUTS = 6;

function readOption(argv: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function readNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = value === undefined ? Number.NaN : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/**
 * Reads benchmark options from the command line:
 *   --benchmark [--bench-outputs=3] [--bench-video=C:\\path\\loop.mp4] [--bench-text-interval=3]
 */
export function parseBenchmarkArgs(argv: readonly string[]): BenchmarkConfig {
  const enabled = argv.includes('--benchmark');
  const video = readOption(argv, 'bench-video');
  return {
    enabled,
    outputCount: enabled
      ? readNumber(readOption(argv, 'bench-outputs'), 3, 1, MAX_BENCHMARK_OUTPUTS)
      : 1,
    videoPath: enabled && video ? video : null,
    textIntervalSeconds: readNumber(readOption(argv, 'bench-text-interval'), 3, 1, 60),
  };
}

/** Sample lyrics cycled on the outputs during a benchmark (public domain hymn). */
export const BENCHMARK_LYRICS: readonly string[] = [
  'Amazing grace! How sweet the sound\nThat saved a wretch like me!',
  'I once was lost, but now am found;\nWas blind, but now I see.',
  "'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;",
  'How precious did that grace appear\nThe hour I first believed.',
  'Svätý, svätý, svätý,\nPán Boh všemohúci',
];
