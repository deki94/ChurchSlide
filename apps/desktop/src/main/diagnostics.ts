import { arch, platform, release, totalmem } from 'node:os';
import type { OutputsSnapshot } from '../shared/ipc';

export interface DiagnosticsInput {
  appVersion: string;
  versions: { electron?: string; chrome?: string; node?: string };
  gpuFeatures: Record<string, string>;
  outputs: OutputsSnapshot;
  liveSummary: Record<string, unknown>;
  logPath: string;
  logTail: string[];
  now: Date;
}

/** Plain-text report the operator can paste into a message when something goes wrong. */
export function buildDiagnosticsReport(input: DiagnosticsInput): string {
  const lines: string[] = [
    `ChurchSlide diagnostics ${input.now.toISOString()}`,
    `App ${input.appVersion} · Electron ${input.versions.electron ?? '?'} · Chrome ${input.versions.chrome ?? '?'} · Node ${input.versions.node ?? '?'}`,
    `OS ${platform()} ${release()} ${arch()} · RAM ${Math.round(totalmem() / 1024 ** 3)} GB`,
    `GPU ${Object.entries(input.gpuFeatures)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ')}`,
    '',
    'Displays:',
    ...input.outputs.displays.map(
      (d) =>
        `  #${d.id} ${d.label} ${d.width}x${d.height} @${d.scaleFactor}x${d.isControl ? ' (control)' : ''}`,
    ),
    '',
    'Outputs:',
    ...input.outputs.outputs.map(
      (o) =>
        `  ${o.id} "${o.name}" ${o.role} ${o.enabled ? 'enabled' : 'disabled'} status=${o.status}` +
        `${o.windowed ? ' windowed' : ''} display=${o.display ? `${o.display.label} ${o.display.width}x${o.display.height}` : '-'}` +
        ` adjust=${JSON.stringify(o.adjustment)}`,
    ),
    '',
    `Live: ${JSON.stringify(input.liveSummary)}`,
    '',
    `Log (${input.logPath}), last ${input.logTail.length} lines:`,
    ...input.logTail,
  ];
  return `${lines.join('\n')}\n`;
}
