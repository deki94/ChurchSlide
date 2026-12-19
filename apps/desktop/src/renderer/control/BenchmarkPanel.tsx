import { useEffect, useState } from 'react';
import type { BenchmarkInfo, BenchmarkReport } from '../../shared/ipc';

/** Developer panel shown only in benchmark mode (ROADMAP 0.3). */
export function BenchmarkPanel() {
  const [info, setInfo] = useState<BenchmarkInfo | null>(null);
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  useEffect(() => {
    void window.churchslide.benchmark.info().then(setInfo);
    return window.churchslide.benchmark.onReport(setReport);
  }, []);

  const videoDecode = info?.gpuFeatures['video_decode'] ?? 'unknown';

  return (
    <section className="panel benchmark">
      <h2>Benchmark</h2>
      <p className="muted">
        {info?.outputCount ?? '…'} outputs · new text every {info?.textIntervalSeconds ?? '…'} s ·
        GPU video decode: <strong>{videoDecode}</strong>
      </p>
      <div className="actions">
        <button className="primary" onClick={() => void window.churchslide.benchmark.chooseVideo()}>
          Choose video…
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Output</th>
            <th>FPS</th>
            <th>Video</th>
            <th>Dropped / total frames</th>
            <th>Memory</th>
          </tr>
        </thead>
        <tbody>
          {report?.rows.map((row) => (
            <tr key={row.outputId}>
              <td>{row.outputId}</td>
              <td className={row.fps < 50 ? 'bad' : undefined}>{row.fps.toFixed(1)}</td>
              <td>{row.videoState}</td>
              <td>
                {row.videoFramesDropped} / {row.videoFramesTotal}
              </td>
              <td>{row.memoryMb === null ? '–' : `${Math.round(row.memoryMb)} MB`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        {report
          ? `Running ${Math.floor(report.elapsedSeconds / 60)} min ${report.elapsedSeconds % 60} s · main process ${report.mainMemoryMb === null ? '–' : `${Math.round(report.mainMemoryMb)} MB`}`
          : 'Waiting for first report…'}
      </p>
      {info?.csvPath && <p className="muted small">Log: {info.csvPath}</p>}
    </section>
  );
}
