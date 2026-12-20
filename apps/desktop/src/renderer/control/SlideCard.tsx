import { useEffect, useRef } from 'react';

interface SlideCardProps {
  label: string;
  text: string;
  live?: boolean;
  /** Live slide whose text was cleared from the screen. */
  dimmed?: boolean;
  warning?: string | null;
  /** Picture behind the text (announcement slides). */
  image?: string;
  onClick?: () => void;
}

/** One slide thumbnail in a grid: section label on top, text in the middle. */
export function SlideCard({
  label,
  text,
  live = false,
  dimmed = false,
  warning = null,
  image,
  onClick,
}: SlideCardProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // Keep the live slide visible when moving with the keyboard.
  useEffect(() => {
    if (live) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [live]);
  const className = [
    'slide-card',
    live ? 'live' : '',
    dimmed ? 'dimmed' : '',
    onClick ? 'clickable' : '',
  ].join(' ');
  const content = (
    <>
      {image && <img className="slide-card-image" src={image} alt="" draggable={false} />}
      <span className="slide-card-label">
        {label}
        {live && <span className="live-tag">{dimmed ? 'CLEARED' : 'LIVE'}</span>}
      </span>
      <span className="slide-card-text">{text}</span>
      {warning && <span className="slide-card-warning">{warning}</span>}
    </>
  );
  return onClick ? (
    <button ref={ref} className={className} onClick={onClick} aria-pressed={live}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
