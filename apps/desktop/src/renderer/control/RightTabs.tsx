import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';

const TAB_KEY = 'churchslide.rightTab';
type Tab = 'screens' | 'backups';

interface RightTabsProps {
  screens: ReactNode;
  backups: ReactNode;
  backupsLabel: string;
}

/** Bottom of the right column: Screens and Backups as two tabs. */
export function RightTabs({ screens, backups, backupsLabel }: RightTabsProps) {
  const [tab, setTab] = useState<Tab>(() =>
    localStorage.getItem(TAB_KEY) === 'backups' ? 'backups' : 'screens',
  );
  const choose = (next: Tab) => {
    localStorage.setItem(TAB_KEY, next);
    setTab(next);
  };
  return (
    <div className="right-tabs">
      <div className="tabs" role="tablist" aria-label="Settings">
        <button
          role="tab"
          aria-selected={tab === 'screens'}
          className={tab === 'screens' ? 'tab active' : 'tab'}
          onClick={() => choose('screens')}
        >
          <Icon name="screens" size={16} />
          Screens
        </button>
        <button
          role="tab"
          aria-selected={tab === 'backups'}
          className={tab === 'backups' ? 'tab active' : 'tab'}
          onClick={() => choose('backups')}
        >
          <Icon name="backups" size={16} />
          {backupsLabel}
        </button>
      </div>
      <div className="right-tab-body" role="tabpanel">
        {tab === 'screens' ? screens : backups}
      </div>
    </div>
  );
}
