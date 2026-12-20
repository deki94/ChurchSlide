import { useEffect, useRef, useState, type FormEvent } from 'react';
import { textToSlides, type CustomSlide } from '@churchslide/core';

interface NewTextDialogProps {
  onCreate: (title: string, slides: CustomSlide[]) => void;
  onClose: () => void;
}

/** Popup for new text (announcements, messages): type or paste, an empty line = new slide. */
export function NewTextDialog({ onCreate, onClose }: NewTextDialogProps) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const slides = textToSlides(text);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (slides.length === 0) return;
    onCreate(title.trim() || 'Text', slides);
  };

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label="New text"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2>New text</h2>
        <input
          aria-label="Name"
          placeholder="Name, e.g. Announcements"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
        />
        <textarea
          aria-label="Text"
          rows={10}
          placeholder={'Type or paste text.\n\nAn empty line starts a new slide.'}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <p className="muted small">
          {slides.length === 1 ? '1 slide' : `${slides.length} slides`} · pictures can be added
          later in Edit
        </p>
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={slides.length === 0}>
            Create
          </button>
        </div>
      </form>
    </dialog>
  );
}
