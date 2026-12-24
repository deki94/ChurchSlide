import { useEffect, useState } from 'react';
import type { OutputsSnapshot } from '../../shared/ipc';
import appIcon from './assets/churchslide-icon.svg';
import { Icon, type IconName } from './Icon';

export type WorkMode = 'live' | 'edit';

interface TopBarProps {
  mode: WorkMode;
  setMode: (mode: WorkMode) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
}

const VIEWS: readonly { mode: WorkMode; label: string; icon: IconName }[] = [
  { mode: 'live', label: 'Show', icon: 'show' },
  { mode: 'edit', label: 'Edit', icon: 'edit' },
];

/** Top bar: app name, Show / Edit view tabs and one status light per output. */
export function TopBar({ mode, setMode, settingsOpen, setSettingsOpen }: TopBarProps) {
  const [snapshot, setSnapshot] = useState<OutputsSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    void window.churchslide.outputs.get().then((value) => {
      if (active) setSnapshot(value);
    });
    const unsubscribe = window.churchslide.outputs.onChanged(setSnapshot);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <header className="topbar">
      <div className="brand">
        <img className="app-icon" src={appIcon} alt="" width={20} height={20} />
        <strong className="app-name">ChurchSlide</strong>
      </div>
      <nav className="view-tabs" role="tablist" aria-label="View">
        {VIEWS.map((view) => (
          <button
            key={view.mode}
            role="tab"
            aria-selected={!settingsOpen && mode === view.mode}
            className="view-tab"
            onClick={() => {
              setSettingsOpen(false);
              setMode(view.mode);
            }}
          >
            <Icon name={view.icon} />
            {view.label}
          </button>
        ))}
        <button
          role="tab"
          aria-selected={settingsOpen}
          className="view-tab"
          onClick={() => setSettingsOpen(true)}
        >
          <Icon name="settings" />
          Settings
        </button>
      </nav>
      <div className="topbar-right">
        {snapshot?.outputs.map((output) => (
          <span
            key={output.id}
            className={`output-pill ${output.status}`}
            title={`${output.name}: ${statusText(output.status)}`}
          >
            {output.name}
          </span>
        ))}
      </div>
    </header>
  );
}

function statusText(status: string): string {
  if (status === 'ok') return 'on';
  if (status === 'disabled') return 'off';
  return 'check the connection';
}
