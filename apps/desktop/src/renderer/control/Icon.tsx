/**
 * Small line icons drawn for ChurchSlide (24×24 grid, 2px stroke, currentColor).
 * Our own artwork: add new shapes here instead of pulling in icon files from other apps.
 */
const PATHS = {
  show: 'M3 5h18v11H3z M8 20h8 M12 16v4 M10 8.5v4l3.5-2z',
  edit: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  stage: 'M3 6h18v9H3z M7 19h10 M7 10h6',
  settings:
    'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1',
  plus: 'M12 5v14 M5 12h14',
  previous: 'M15 5l-7 7l7 7',
  next: 'M9 5l7 7l-7 7',
  close: 'M6 6l12 12 M18 6L6 18',
  song: 'M9 18V6l10-2v12 M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0z M19 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0z',
  video: 'M3 6h13v12H3z M16 10l5-3v10l-5-3',
  image: 'M3 5h18v14H3z M3 16l5-5l4 4l3-3l6 6 M15.5 8.5h.01',
  text: 'M5 6h14 M12 6v13 M9 19h6',
  header: 'M4 7h16 M4 12h10 M4 17h16',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13z M15.5 15.5L20 20',
  theme:
    'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z M7.5 11h.01 M10 7.5h.01 M14.5 7.5h.01',
  folder:
    'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z',
  service: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01',
  chevronRight: 'M10 7l5 5l-5 5',
  chevronDown: 'M7 10l5 5l5-5',
  more: 'M12 5h.01 M12 12h.01 M12 19h.01',
  back: 'M19 12H5 M11 6l-6 6l6 6',
  up: 'M12 19V5 M6 11l6-6l6 6',
  down: 'M12 5v14 M6 13l6 6l6-6',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  trash: 'M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3',
  rename: 'M4 20h4L19 9l-4-4L4 16z',
  move: 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z M10 13.5h6 M13.5 11l2.5 2.5l-2.5 2.5',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M12 7v5l3 2',
  play: 'M7 5v14l12-7z',
  section: 'M4 12h16 M4 7h8 M4 17h8',
  zoomIn: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13z M15.5 15.5L20 20 M10.5 7.5v6 M7.5 10.5h6',
  zoomOut: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13z M15.5 15.5L20 20 M7.5 10.5h6',
  black: 'M3 5h18v12H3z M8 21h8 M12 17v4 M4 6l16 10',
  logo: 'M12 3v18 M7 8h10 M5 21h14',
  screens: 'M2 6h13v9H2z M9 19h6 M17 9h5v7h-5',
  backups: 'M12 3a9 9 0 1 1-8.5 6 M3 4v5h5 M12 8v4l3 2',
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18 }: IconProps) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
