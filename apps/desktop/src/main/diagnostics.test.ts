import { describe, expect, it } from 'vitest';
import { buildDiagnosticsReport } from './diagnostics';

describe('buildDiagnosticsReport', () => {
  it('includes versions, displays, outputs and the log tail', () => {
    const report = buildDiagnosticsReport({
      appVersion: '0.0.1',
      versions: { electron: '45.8.2', chrome: '140', node: '22' },
      gpuFeatures: { video_decode: 'enabled' },
      outputs: {
        displays: [
          {
            id: 1,
            label: 'Built-in',
            width: 1920,
            height: 1200,
            scaleFactor: 1.5,
            isControl: true,
          },
          { id: 2, label: 'LG TV', width: 1920, height: 1080, scaleFactor: 1, isControl: false },
        ],
        outputs: [
          {
            id: 'main',
            name: 'Main',
            role: 'main',
            enabled: true,
            status: 'ok',
            windowed: false,
            display: { id: 2, label: 'LG TV', width: 1920, height: 1080, scaleFactor: 1 },
            adjustment: { fit: 'contain', scale: 1, offsetX: 0, offsetY: 0 },
            configurable: true,
          },
        ],
      },
      liveSummary: { screenMode: 'normal' },
      logPath: 'C:\\logs\\main.log',
      logTail: ['line a', 'line b'],
      now: new Date('2026-12-19T10:00:00Z'),
    });
    expect(report).toContain('Electron 45.8.2');
    expect(report).toContain('video_decode=enabled');
    expect(report).toContain('#1 Built-in 1920x1200 @1.5x (control)');
    expect(report).toContain('main "Main" main enabled status=ok display=LG TV 1920x1080');
    expect(report.trimEnd().endsWith('line a\nline b')).toBe(true);
  });
});
