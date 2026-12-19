interface SlideCardProps {
  label: string;
  text: string;
  live?: boolean;
  warning?: string | null;
  onClick?: () => void;
}

/** One slide thumbnail in a grid: section label on top, text in the middle. */
export function SlideCard({ label, text, live = false, warning = null, onClick }: SlideCardProps) {
  const className = ['slide-card', live ? 'live' : '', onClick ? 'clickable' : ''].join(' ');
  const content = (
    <>
      <span className="slide-card-label">
        {label}
        {live && <span className="live-tag">LIVE</span>}
      </span>
      <span className="slide-card-text">{text}</span>
      {warning && <span className="slide-card-warning">{warning}</span>}
    </>
  );
  return onClick ? (
    <button className={className} onClick={onClick} aria-pressed={live}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
