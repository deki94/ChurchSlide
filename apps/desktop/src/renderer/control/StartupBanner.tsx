import { useEffect, useState } from 'react';
import type { RecoveryOffer, StartupInfo } from '../../shared/ipc';

function describeOffer(offer: RecoveryOffer): string {
  const parts: string[] = [];
  if (offer.itemTitle) parts.push(`song “${offer.itemTitle}”`);
  if (offer.slideText) {
    const firstLine = offer.slideText.split('\n')[0] ?? '';
    parts.push(`text “${firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine}”`);
  }
  if (offer.background === 'video') parts.push('background video');
  if (offer.background === 'color') parts.push('background color');
  if (offer.background === 'image') parts.push('background picture');
  if (offer.screenMode === 'black') parts.push('Black screen');
  if (offer.screenMode === 'logo') parts.push('Logo screen');
  return parts.join(', ');
}

/** Resume offer after an unclean exit, and warnings from startup (library, settings). */
export function StartupBanner() {
  const [info, setInfo] = useState<StartupInfo>({ recovery: null, warnings: [] });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void window.churchslide.startup.get().then((value) => {
      if (active) setInfo(value);
    });
    const unsubscribe = window.churchslide.startup.onChanged(setInfo);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const resume = async () => {
    const result = await window.churchslide.startup.resume();
    setError(result.ok ? null : result.error);
  };

  if (!info.recovery && info.warnings.length === 0) return null;

  return (
    <div className="startup-banners">
      {info.recovery && (
        <div className="banner recovery" role="alert">
          <div className="banner-text">
            <strong>ChurchSlide did not close properly.</strong>
            <span>
              On screen at {new Date(info.recovery.savedAt).toLocaleTimeString()}:{' '}
              {describeOffer(info.recovery)}
            </span>
            {error && <span className="error">{error}</span>}
          </div>
          <button className="primary" onClick={() => void resume()}>
            Resume
          </button>
          <button
            className="small-button"
            onClick={() => void window.churchslide.startup.dismiss()}
          >
            Start fresh
          </button>
        </div>
      )}
      {info.warnings.map((warning, index) => (
        <div className="banner warning" role="status" key={`${index}-${warning}`}>
          <span className="banner-text">{warning}</span>
          <button
            className="small-button"
            onClick={() => void window.churchslide.startup.dismissWarning(index)}
          >
            OK
          </button>
        </div>
      ))}
    </div>
  );
}
