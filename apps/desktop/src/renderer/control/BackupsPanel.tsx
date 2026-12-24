import { useCallback, useEffect, useState } from 'react';
import type { BackupInfo } from '../../shared/ipc';

const REASON_TEXT: Record<string, string> = {
  startup: 'App start',
  exit: 'App closed',
  periodic: 'Automatic',
  manual: 'Manual',
  'pre-migration': 'Before update',
  'pre-restore': 'Before restore',
};

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Library backups: list, back up now, restore (R-REL-3). Lives in its own tab, so it starts open. */
export function BackupsPanel() {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBackups(await window.churchslide.backups.list());
  }, []);

  useEffect(() => {
    let active = true;
    void window.churchslide.backups.list().then((list) => {
      if (active) setBackups(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const backUpNow = async () => {
    const result = await window.churchslide.backups.create();
    setMessage(result.ok ? 'Backup saved.' : result.error);
    await refresh();
  };

  const restore = async (fileName: string) => {
    const result = await window.churchslide.backups.restore(fileName);
    if (!result.ok && result.error !== 'Cancelled') setMessage(result.error);
  };

  return (
    <div className="backups">
      <div className="section-header">
        <h2>Backups</h2>
        <button className="small-button" onClick={() => void backUpNow()}>
          Back up now
        </button>
      </div>
      {message && <p className="muted small">{message}</p>}
      {backups.length === 0 ? (
        <p className="muted small">No backups yet.</p>
      ) : (
        <ul className="backup-list">
          {backups.map((backup) => (
            <li key={backup.fileName} className="backup-row">
              <span>{new Date(backup.createdAt).toLocaleString()}</span>
              <span className="muted">
                {REASON_TEXT[backup.reason] ?? backup.reason} · {formatSize(backup.sizeBytes)}
              </span>
              <button className="small-button" onClick={() => void restore(backup.fileName)}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
