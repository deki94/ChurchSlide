import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseSongText } from '@churchslide/core';

interface NewSongDialogProps {
  onCreate: (title: string, lyrics: string) => void;
  onClose: () => void;
}

const PLACEHOLDER = `Paste or type the lyrics.

[Verse 1]
Amazing grace, how sweet the sound
That saved a wretch like me

[Chorus]
…

An empty line starts a new slide.
Leave empty to write the song in Edit.`;

/** Popup for a new song: name + pasted lyrics with [Verse] / [Chorus] part names. */
export function NewSongDialog({ onCreate, onClose }: NewSongDialogProps) {
  const [title, setTitle] = useState('');
  const [lyrics, setLyrics] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const parsed = parseSongText(lyrics);
  const slideCount = parsed.sections.reduce((sum, s) => sum + s.slides.length, 0);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCreate(title.trim() || parsed.title || 'New song', lyrics);
  };

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label="New song"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2>New song</h2>
        <input
          aria-label="Song title"
          placeholder={parsed.title ?? 'Title'}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
        />
        <textarea
          aria-label="Lyrics"
          rows={14}
          placeholder={PLACEHOLDER}
          value={lyrics}
          onChange={(event) => setLyrics(event.target.value)}
        />
        <p className="muted small">
          {parsed.sections.length === 0
            ? 'Empty song – you can write it in Edit.'
            : `${parsed.sections.map((s) => s.label).join(' · ')} — ${slideCount} ${
                slideCount === 1 ? 'slide' : 'slides'
              }`}
        </p>
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Create
          </button>
        </div>
      </form>
    </dialog>
  );
}
