import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface MenuAction {
  label: string;
  icon?: IconName;
  danger?: boolean;
  /** Ask once more before running (the item changes to "Click again to …"). */
  confirm?: string;
  /** Indent level, for folder lists. */
  depth?: number;
  disabled?: boolean;
  run: () => void;
}

export interface MenuSection {
  title?: string;
  actions: MenuAction[];
}

interface RowMenuProps {
  label: string;
  sections: MenuSection[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A small "⋮" menu for list rows. Opens from the button or (via `open`) from a right-click. */
export function RowMenu({ label, sections, open, onOpenChange }: RowMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState<string | null>(null);

  // Forget a half-confirmed delete when the menu closes.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setArmed(null);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      if (event instanceof MouseEvent && ref.current?.contains(event.target as Node)) return;
      onOpenChange(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open, onOpenChange]);

  return (
    <div className="row-menu" ref={ref}>
      <button
        className="icon-button row-menu-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          onOpenChange(!open);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div className="menu" role="menu" aria-label={label}>
          {sections.map((section, index) => (
            <MenuGroup key={index} title={section.title}>
              {section.actions.map((action) => {
                const key = `${index}:${action.label}`;
                const asking = armed === key;
                return (
                  <button
                    key={key}
                    role="menuitem"
                    className={`menu-item${action.danger ? ' danger-text' : ''}`}
                    style={action.depth ? { paddingLeft: 12 + action.depth * 14 } : undefined}
                    disabled={action.disabled}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (action.confirm && !asking) {
                        setArmed(key);
                        return;
                      }
                      onOpenChange(false);
                      action.run();
                    }}
                  >
                    {action.icon && <Icon name={action.icon} size={16} />}
                    {asking ? action.confirm : action.label}
                  </button>
                );
              })}
            </MenuGroup>
          ))}
        </div>
      )}
    </div>
  );
}

function MenuGroup({ title, children }: { title?: string | undefined; children: ReactNode }) {
  return (
    <div className="menu-group">
      {title && <div className="menu-title">{title}</div>}
      {children}
    </div>
  );
}
