import { useEffect, useState } from 'react';
import type { OutputsSnapshot } from '../../shared/ipc';
import appIcon from './assets/churchslide-icon.svg';

export type WorkMode = 'live' | 'edit';

interface TopBarProps {
  mode: WorkMode;
  setMode: (mode: WorkMode) => void;
}

/** Top bar: app name, LIVE / EDIT switch and one status pill per output. */
export function TopBar({ mode, setMode }: TopBarProps) {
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
      <img className="app-icon" src={appIcon} alt="" width={20} height={20} />
      <strong className="app-name">ChurchSlide</strong>
      <div className="mode-switch" role="radiogroup" aria-label="Mode">
        {(['live', 'edit'] as const).map((value) => (
          <button
            key={value}
            role="radio"
            aria-checked={mode === value}
            className={mode === value ? `mode-option active ${value}` : 'mode-option'}
            onClick={() => setMode(value)}
          >
            {value === 'live' ? 'Live' : 'Edit'}
          </button>
        ))}
      </div>
      <div className="output-pills">
        {snapshot?.outputs.map((output) => (
          <span key={output.id} className={`output-pill ${output.status}`}>
            {output.name}:{' '}
            {output.status === 'ok' ? 'on' : output.status === 'disabled' ? 'off' : 'check'}
          </span>
        ))}
      </div>
    </header>
  );
}
