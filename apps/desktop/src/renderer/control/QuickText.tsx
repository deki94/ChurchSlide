import { useState, type KeyboardEvent } from 'react';
import { applyCommand, initialLiveState, type Command, type SlideStyle } from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';

/** Free text that can be shown at any time (centre column when "Text" is selected). */
export function QuickText({
  send,
  style,
}: {
  send: (command: Command) => void;
  style: SlideStyle;
}) {
  const [draft, setDraft] = useState('');
  const preview = applyCommand(initialLiveState, { type: 'slide.showText', text: draft, style });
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
        placeholder="Type a short message, e.g. “Welcome! Please take a seat.”"
        rows={5}
      />
      <div className="actions">
        <button className="primary" onClick={show} disabled={draft.length === 0}>
          Show <kbd>Ctrl+Enter</kbd>
        </button>
      </div>
      {draft.trim() !== '' && (
        <div className="quick-text-preview" aria-label="How it will look">
          <span className="muted small">How it will look</span>
          <FittedCanvas>
            <SlideView state={preview} />
          </FittedCanvas>
        </div>
      )}
    </div>
  );
}
