import { useState, type KeyboardEvent } from 'react';
import type { Command } from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BenchmarkPanel } from './BenchmarkPanel';

export function ControlApp() {
  const state = useLiveState();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const send = async (command: Command) => {
    const result = await window.churchslide.dispatch(command);
    setError(result.ok ? null : result.error);
  };

  const show = () => send({ type: 'slide.showText', text: draft });
  const clearText = () => send({ type: 'layer.clear', layer: 'slide' });
  const clearAll = () => send({ type: 'layer.clear', layer: 'all' });

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void show();
    }
  };

  return (
    <main className="control">
      <section className="panel editor">
        <h2>Text</h2>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type text to show on the output…"
          autoFocus
        />
        <div className="actions">
          <button className="primary" onClick={() => void show()} disabled={draft.length === 0}>
            Show <kbd>Ctrl+Enter</kbd>
          </button>
          <button className="danger" onClick={() => void clearText()}>
            Clear text
          </button>
          <button className="danger" onClick={() => void clearAll()}>
            Clear all
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="panel live">
        <h2>
          Live <span className={state.layers.slide ? 'dot on' : 'dot'} />
        </h2>
        <div className="preview">
          <FittedCanvas>
            <SlideView state={state} videoMode="placeholder" />
          </FittedCanvas>
        </div>
        {isBenchmark && <BenchmarkPanel />}
      </section>
    </main>
  );
}
