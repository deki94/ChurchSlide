import { useState, type KeyboardEvent } from 'react';
import type { Command, SlideStyle } from '@churchslide/core';

/** Free text that can be shown at any time (centre column when "Text" is selected). */
export function QuickText({
  send,
  style,
}: {
  send: (command: Command) => void;
  style: SlideStyle;
}) {
  const [draft, setDraft] = useState('');
  const show = () => send({ type: 'slide.showText', text: draft, style });
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      show();
    }
  };
  return (
    <div className="quick-text">
      <h2>Text</h2>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Type text to show on the output…"
        autoFocus
      />
      <div className="actions">
        <button className="primary" onClick={show} disabled={draft.length === 0}>
          Show <kbd>Ctrl+Enter</kbd>
        </button>
      </div>
    </div>
  );
}
