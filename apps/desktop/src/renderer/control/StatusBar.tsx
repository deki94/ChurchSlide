import { useEffect, useState } from 'react';

/** Bottom status bar: clock and keyboard hints. */
export function StatusBar() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <footer className="statusbar">
      <span>{now.toLocaleTimeString()}</span>
      <span className="muted">
        F1 Clear text · F2 Clear background · F3 Clear all · F4 Black · F5 Logo
      </span>
    </footer>
  );
}
