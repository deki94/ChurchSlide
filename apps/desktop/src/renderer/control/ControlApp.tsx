import { useCallback, useState, type KeyboardEvent } from 'react';
import type { Command } from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BackupsPanel } from './BackupsPanel';
import { BenchmarkPanel } from './BenchmarkPanel';
import { OutputsPanel } from './OutputsPanel';
import { PanicBar } from './PanicBar';
import { StartupBanner } from './StartupBanner';
import { useShortcuts } from './use-shortcuts';

export function ControlApp() {
  const state = useLiveState();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const send = useCallback((command: Command) => {
    void window.churchslide.dispatch(command).then((result) => {
      setError(result.ok ? null : result.error);
    });
  }, []);
  useShortcuts(state, send);

  const show = () => send({ type: 'slide.showText', text: draft });

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      show();
    }
  };

  const copyDiagnostics = async () => {
    await window.churchslide.diagnostics.copy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modeLabel =
    state.screenMode === 'black' ? 'BLACK' : state.screenMode === 'logo' ? 'LOGO' : null;

  return (
    <div className="app">
      <StartupBanner />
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
            <button className="primary" onClick={show} disabled={draft.length === 0}>
              Show <kbd>Ctrl+Enter</kbd>
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          <footer className="footer">
            <button className="link-button" onClick={() => void copyDiagnostics()}>
              {copied ? 'Copied to clipboard' : 'Copy diagnostics'}
            </button>
          </footer>
        </section>

        <section className="panel live">
          <h2>
            Live{' '}
            <span className={state.layers.slide || state.layers.background ? 'dot on' : 'dot'} />
            {modeLabel && <span className="mode-badge">{modeLabel}</span>}
          </h2>
          <div className="preview">
            <FittedCanvas>
              <SlideView state={state} resolveMediaUrl={mediaUrl} videoMode="placeholder" />
            </FittedCanvas>
          </div>
          <PanicBar state={state} send={send} />
          <OutputsPanel />
          {!isBenchmark && <BackupsPanel />}
          {isBenchmark && <BenchmarkPanel />}
        </section>
      </main>
    </div>
  );
}
