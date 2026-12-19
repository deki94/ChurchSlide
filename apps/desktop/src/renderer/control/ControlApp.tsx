import { useCallback, useState } from 'react';
import type { Command } from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BackupsPanel } from './BackupsPanel';
import { BenchmarkPanel } from './BenchmarkPanel';
import { LibraryPanel, type Selection } from './LibraryPanel';
import { OutputsPanel } from './OutputsPanel';
import { PanicBar } from './PanicBar';
import { QuickText } from './QuickText';
import { SongEditor } from './SongEditor';
import { SongSlides } from './SongSlides';
import { StartupBanner } from './StartupBanner';
import { StatusBar } from './StatusBar';
import { TopBar, type WorkMode } from './TopBar';
import { useShortcuts } from './use-shortcuts';
import { ThemeEditor } from './ThemeEditor';
import { resolveStyle, useThemes } from './use-themes';

/** Operator window (layout: docs/ui/operator-window.md). */
export function ControlApp() {
  const state = useLiveState();
  const [mode, setMode] = useState<WorkMode>('live');
  const [selection, setSelection] = useState<Selection>({ kind: 'text' });
  const [songsVersion, setSongsVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const send = useCallback((command: Command) => {
    void window.churchslide.dispatch(command).then((result) => {
      setError(result.ok ? null : result.error);
    });
  }, []);
  useShortcuts(state, send);

  const songsChanged = useCallback(() => setSongsVersion((v) => v + 1), []);
  const { snapshot: themes, reload: reloadThemes } = useThemes();

  const createTheme = async () => {
    const from = selection.kind === 'theme' ? selection.id : themes.defaults.song;
    const result = await window.churchslide.themes.create(from);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    reloadThemes();
    setSelection({ kind: 'theme', id: result.theme.id });
  };

  const createSong = async () => {
    const result = await window.churchslide.songs.create('New song');
    if (!result.ok) {
      setError(result.error);
      return;
    }
    songsChanged();
    setSelection({ kind: 'song', id: result.song.id });
    setMode('edit');
  };

  const copyDiagnostics = async () => {
    await window.churchslide.diagnostics.copy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modeLabel =
    state.screenMode === 'black' ? 'BLACK' : state.screenMode === 'logo' ? 'LOGO' : null;

  let centre;
  if (selection.kind === 'text') {
    centre = <QuickText send={send} style={resolveStyle(themes, undefined, 'text')} />;
  } else if (selection.kind === 'theme') {
    const exists = themes.themes.some((theme) => theme.id === selection.id);
    centre = !exists ? (
      <p className="muted">Loading…</p>
    ) : (
      <ThemeEditor
        key={selection.id}
        themeId={selection.id}
        snapshot={themes}
        onChanged={reloadThemes}
        onDeleted={() => {
          reloadThemes();
          setSelection({ kind: 'text' });
        }}
      />
    );
  } else if (mode === 'edit') {
    centre = (
      <SongEditor
        key={selection.id}
        songId={selection.id}
        themes={themes}
        onSaved={songsChanged}
        onDeleted={() => {
          songsChanged();
          setSelection({ kind: 'text' });
        }}
      />
    );
  } else {
    centre = (
      <SongSlides
        key={selection.id}
        songId={selection.id}
        state={state}
        send={send}
        refreshKey={songsVersion}
        themes={themes}
      />
    );
  }

  return (
    <div className={`app mode-${mode}`}>
      <StartupBanner />
      <TopBar mode={mode} setMode={setMode} />
      <main className="workspace">
        <aside className="panel left">
          <LibraryPanel
            selection={selection}
            onSelect={setSelection}
            refreshKey={songsVersion}
            onCreateSong={() => void createSong()}
            themes={themes}
            onCreateTheme={() => void createTheme()}
            onSongsChanged={songsChanged}
          />
        </aside>

        <section className="panel centre">
          {centre}
          {error && <p className="error">{error}</p>}
        </section>

        <aside className="panel right">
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
          <footer className="footer">
            <button className="link-button" onClick={() => void copyDiagnostics()}>
              {copied ? 'Copied to clipboard' : 'Copy diagnostics'}
            </button>
          </footer>
        </aside>
      </main>
      <StatusBar />
    </div>
  );
}
