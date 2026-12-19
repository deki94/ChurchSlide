import { useEffect, useState } from 'react';
import type { OutputAdjustment } from '@churchslide/core';
import type { OutputsSnapshot, OutputStatusInfo, OutputPatch } from '../../shared/ipc';

const STATUS_TEXT: Record<OutputStatusInfo['status'], string> = {
  ok: 'On screen',
  'no-display': 'Screen not connected',
  disabled: 'Off',
  restarting: 'Restarting…',
};

function statusText(output: OutputStatusInfo): string {
  if (output.status === 'no-display' && output.windowed) return 'No screen · shown as window';
  return STATUS_TEXT[output.status];
}

interface OutputRowProps {
  output: OutputStatusInfo;
  snapshot: OutputsSnapshot;
  update: (patch: OutputPatch) => void;
}

function OutputRow({ output, snapshot, update }: OutputRowProps) {
  const [open, setOpen] = useState(false);
  const adjust = (patch: Partial<OutputAdjustment>) => update({ adjustment: patch });
  const { adjustment } = output;

  return (
    <li className="output-row">
      <div className="output-summary">
        <span className={`status-dot ${output.status}`} />
        <strong>{output.name}</strong>
        <span className="muted">
          {statusText(output)}
          {output.display &&
            ` · ${output.display.label} · ${output.display.width}×${output.display.height}` +
              (output.display.scaleFactor !== 1
                ? ` · ${Math.round(output.display.scaleFactor * 100)} %`
                : '')}
        </span>
        <button className="small-button" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Done' : 'Adjust'}
        </button>
      </div>
      {open && (
        <div className="output-adjust">
          {output.configurable && (
            <label>
              Screen
              <select
                value={output.display?.id ?? 'auto'}
                onChange={(event) =>
                  update({
                    displayId: event.target.value === 'auto' ? null : Number(event.target.value),
                  })
                }
              >
                <option value="auto">Automatic</option>
                {snapshot.displays.map((display) => (
                  <option key={display.id} value={display.id} disabled={display.isControl}>
                    {display.label} ({display.width}×{display.height})
                    {display.isControl ? ' – control screen' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Picture
            <select
              value={adjustment.fit}
              onChange={(event) => adjust({ fit: event.target.value as OutputAdjustment['fit'] })}
            >
              <option value="contain">Keep proportions (16:9)</option>
              <option value="stretch">Fill the whole screen</option>
            </select>
          </label>
          <label>
            Size {Math.round(adjustment.scale * 100)} %
            <input
              type="range"
              min={80}
              max={105}
              step={1}
              value={Math.round(adjustment.scale * 100)}
              onChange={(event) => adjust({ scale: Number(event.target.value) / 100 })}
            />
          </label>
          <div className="nudge">
            <span>
              Position {adjustment.offsetX}, {adjustment.offsetY}
            </span>
            <button
              className="small-button"
              onClick={() => adjust({ offsetX: adjustment.offsetX - 2 })}
            >
              ←
            </button>
            <button
              className="small-button"
              onClick={() => adjust({ offsetX: adjustment.offsetX + 2 })}
            >
              →
            </button>
            <button
              className="small-button"
              onClick={() => adjust({ offsetY: adjustment.offsetY - 2 })}
            >
              ↑
            </button>
            <button
              className="small-button"
              onClick={() => adjust({ offsetY: adjustment.offsetY + 2 })}
            >
              ↓
            </button>
            <button
              className="small-button"
              onClick={() => adjust({ fit: 'contain', scale: 1, offsetX: 0, offsetY: 0 })}
            >
              Reset
            </button>
          </div>
          <p className="muted small">
            If the picture is cut off at the edges (common on TVs), lower the size until the blue
            frame from “Identify screens” is fully visible.
          </p>
        </div>
      )}
    </li>
  );
}

/** Output status and picture adjustment (R-OUT-5, R-OUT-7). */
export function OutputsPanel() {
  const [snapshot, setSnapshot] = useState<OutputsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.churchslide.outputs.get().then(setSnapshot);
    return window.churchslide.outputs.onChanged(setSnapshot);
  }, []);

  const update = (outputId: string) => async (patch: OutputPatch) => {
    const result = await window.churchslide.outputs.update(outputId, patch);
    setError(result.ok ? null : result.error);
    setSnapshot(await window.churchslide.outputs.get());
  };

  return (
    <section className="outputs">
      <div className="section-header">
        <h2>Screens</h2>
        <button className="small-button" onClick={() => void window.churchslide.outputs.identify()}>
          Identify screens
        </button>
        <button className="small-button" onClick={() => void window.churchslide.logo.choose()}>
          Set logo…
        </button>
      </div>
      <ul className="output-list">
        {snapshot?.outputs.map((output) => (
          <OutputRow
            key={output.id}
            output={output}
            snapshot={snapshot}
            update={(p) => void update(output.id)(p)}
          />
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
