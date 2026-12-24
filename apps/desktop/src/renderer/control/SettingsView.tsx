import { useState } from 'react';
import { BackupsPanel } from './BackupsPanel';
import { Icon, type IconName } from './Icon';
import { OutputsPanel } from './OutputsPanel';

type Section = 'screens' | 'backups' | 'help';

const SECTIONS: readonly { section: Section; label: string; icon: IconName }[] = [
  { section: 'screens', label: 'Screens', icon: 'screens' },
  { section: 'backups', label: 'Backups', icon: 'backups' },
  { section: 'help', label: 'Help', icon: 'settings' },
];

const SECTION_KEY = 'churchslide.settingsSection';

function savedSection(): Section {
  const saved = localStorage.getItem(SECTION_KEY);
  return saved === 'backups' || saved === 'help' ? saved : 'screens';
}

/** Settings page (Deki, 2026-12-24): sections on the left, the chosen one on the right. */
export function SettingsView() {
  const [section, setSection] = useState<Section>(savedSection);
  const [copied, setCopied] = useState(false);
  const choose = (next: Section) => {
    localStorage.setItem(SECTION_KEY, next);
    setSection(next);
  };
  const copyDiagnostics = async () => {
    await window.churchslide.diagnostics.copy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="settings">
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map((item) => (
          <button
            key={item.section}
            className={
              section === item.section ? 'settings-nav-item selected' : 'settings-nav-item'
            }
            aria-current={section === item.section ? 'page' : undefined}
            onClick={() => choose(item.section)}
          >
            <Icon name={item.icon} size={18} />
            {item.label}
          </button>
        ))}
      </nav>
      <section className="settings-body">
        {section === 'screens' && (
          <>
            <h1>Screens</h1>
            <p className="muted">
              Which screen shows what, the logo for “Logo” (F5), and picture adjustment for each
              screen.
            </p>
            <div className="settings-card">
              <OutputsPanel />
            </div>
          </>
        )}
        {section === 'backups' && (
          <>
            <h1>Backups</h1>
            <p className="muted">
              The library is saved at start, every 15 minutes and when you close the app.
            </p>
            <div className="settings-card">
              <BackupsPanel />
            </div>
          </>
        )}
        {section === 'help' && (
          <>
            <h1>Help</h1>
            <div className="settings-card">
              <p>
                If something goes wrong, copy the diagnostics and send them to the person who looks
                after ChurchSlide.
              </p>
              <button className="primary" onClick={() => void copyDiagnostics()}>
                {copied ? 'Copied to clipboard' : 'Copy diagnostics'}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
