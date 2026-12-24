import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './Icon';

const COLUMNS_KEY = 'churchslide.gridColumns';
const MIN_COLUMNS = 2;
const MAX_COLUMNS = 8;
const DEFAULT_COLUMNS = 4;

interface ItemViewProps {
  title: string;
  /** Replaces the plain title, e.g. with a name field in the Edit view. */
  heading?: ReactNode;
  subtitle?: string | undefined;
  /** Controls on the right of the header (e.g. arrangement). */
  actions?: ReactNode;
  /** Left part of the bottom toolbar (e.g. jump buttons). */
  tools?: ReactNode;
  /** Show the slide size control in the toolbar. */
  zoom?: GridZoom;
  children: ReactNode;
}

/** Centre column frame: header strip with the item name, scrolling content, toolbar at the bottom. */
export function ItemView({
  title,
  heading,
  subtitle,
  actions,
  tools,
  zoom,
  children,
}: ItemViewProps) {
  return (
    <div className="item-view">
      <header className="view-header">
        {heading ?? <h1>{title}</h1>}
        {subtitle && <span className="muted view-subtitle">{subtitle}</span>}
        <span className="spacer" />
        {actions}
      </header>
      <div className="view-body" style={zoom ? zoom.style : undefined}>
        {children}
      </div>
      {(tools || zoom) && (
        <footer className="view-footer">
          {tools}
          {zoom && <span className="spacer" />}
          {zoom && <ZoomControl zoom={zoom} />}
        </footer>
      )}
    </div>
  );
}

export interface GridZoom {
  columns: number;
  setColumns: (columns: number) => void;
  style: CSSProperties;
}

function readColumns(): number {
  const value = Number(localStorage.getItem(COLUMNS_KEY));
  return Number.isInteger(value) && value >= MIN_COLUMNS && value <= MAX_COLUMNS
    ? value
    : DEFAULT_COLUMNS;
}

/** Slides per row in the grids, remembered between starts. */
export function useGridZoom(): GridZoom {
  const [columns, setState] = useState(readColumns);
  const setColumns = useCallback((value: number) => {
    const next = Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Math.round(value)));
    localStorage.setItem(COLUMNS_KEY, String(next));
    setState(next);
  }, []);
  return { columns, setColumns, style: { ['--columns' as string]: columns } as CSSProperties };
}

function ZoomControl({ zoom }: { zoom: GridZoom }) {
  return (
    <div className="zoom-control" role="group" aria-label="Slide size">
      <button
        className="icon-button"
        aria-label="Larger slides"
        title="Larger slides"
        disabled={zoom.columns <= MIN_COLUMNS}
        onClick={() => zoom.setColumns(zoom.columns - 1)}
      >
        <Icon name="zoomIn" size={16} />
      </button>
      <input
        type="range"
        aria-label="Slides per row"
        min={MIN_COLUMNS}
        max={MAX_COLUMNS}
        step={1}
        value={MAX_COLUMNS + MIN_COLUMNS - zoom.columns}
        onChange={(event) =>
          zoom.setColumns(MAX_COLUMNS + MIN_COLUMNS - Number(event.target.value))
        }
      />
      <button
        className="icon-button"
        aria-label="Smaller slides"
        title="Smaller slides"
        disabled={zoom.columns >= MAX_COLUMNS}
        onClick={() => zoom.setColumns(zoom.columns + 1)}
      >
        <Icon name="zoomOut" size={16} />
      </button>
    </div>
  );
}
