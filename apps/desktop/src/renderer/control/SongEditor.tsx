import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  describeArrangement,
  generateSongSlides,
  newId,
  parseArrangementText,
  sectionTextToSlides,
  SectionKindSchema,
  slideMayOverflow,
  slidesToSectionText,
  type SectionKind,
  type Song,
  type SongSection,
} from '@churchslide/core';
import type { ThemesSnapshot } from '../../shared/ipc';
import { Icon } from './Icon';
import { ItemView } from './ItemView';
import { SlideCard } from './SlideCard';
import { resolveStyle } from './use-themes';

const SAVE_DELAY_MS = 600;

const KIND_LABEL: Record<SectionKind, string> = {
  verse: 'Verse',
  'pre-chorus': 'Pre-chorus',
  chorus: 'Chorus',
  bridge: 'Bridge',
  intro: 'Intro',
  outro: 'Outro',
  tag: 'Tag',
  other: 'Other',
};

type SaveStatus = { kind: 'saved' } | { kind: 'saving' } | { kind: 'error'; message: string };

interface SongEditorProps {
  songId: string;
  themes: ThemesSnapshot;
  onSaved: () => void;
  onDeleted: () => void;
}

/** Sets an optional text field, removing it when empty. */
function withOptional(song: Song, key: 'ccliNumber' | 'copyright', value: string): Song {
  const next: Song = { ...song, [key]: value };
  if (!value) {
    if (key === 'ccliNumber') delete next.ccliNumber;
    else delete next.copyright;
  }
  return next;
}

/** Next label for a new section of a kind: "Verse 3" after "Verse 2". */
function nextLabel(sections: SongSection[], kind: SectionKind): string {
  const count = sections.filter((section) => section.kind === kind).length;
  const base = KIND_LABEL[kind];
  return kind === 'verse' || count > 0 ? `${base} ${count + 1}` : base;
}

/**
 * Song editor with autosave (R-REL-2: no "unsaved changes") and a preview of the slides
 * with an overflow warning (R-SONG-4).
 */
export function SongEditor({ songId, themes, onSaved, onDeleted }: SongEditorProps) {
  const [draft, setDraft] = useState<Song | null>(null);
  /** Raw section text as typed (blank lines are slide breaks). */
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [arrangementId, setArrangementId] = useState<string | null>(null);
  const [arrangementText, setArrangementText] = useState('');
  const [status, setStatus] = useState<SaveStatus>({ kind: 'saved' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const latest = useRef<Song | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const dirty = useRef(false);

  const applyLoaded = useCallback((song: Song | null) => {
    latest.current = song;
    setDraft(song);
    if (song) {
      setTexts(Object.fromEntries(song.sections.map((s) => [s.id, slidesToSectionText(s.slides)])));
      setArrangementId(song.defaultArrangementId);
      setArrangementText(describeArrangement(song, song.defaultArrangementId));
    }
  }, []);

  const reload = useCallback(() => {
    void window.churchslide.songs.get(songId).then(applyLoaded);
  }, [songId, applyLoaded]);

  useEffect(() => {
    let active = true;
    void window.churchslide.songs.get(songId).then((song) => {
      if (active) applyLoaded(song);
    });
    return () => {
      active = false;
    };
  }, [songId, applyLoaded]);

  const flushRef = useRef<() => Promise<void>>(async () => {});
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saving.current || !dirty.current || !latest.current) return;
    saving.current = true;
    dirty.current = false;
    const sent = latest.current;
    const result = await window.churchslide.songs.save(sent);
    saving.current = false;
    if (result.ok) {
      // Keep anything typed while saving; only take over the new rev.
      const current = latest.current;
      latest.current = { ...current, rev: result.song.rev, updatedAt: result.song.updatedAt };
      setDraft(latest.current);
      setStatus({ kind: dirty.current ? 'saving' : 'saved' });
      onSaved();
      if (dirty.current) void flushRef.current();
    } else {
      dirty.current = true;
      setStatus({ kind: 'error', message: result.error });
      if (result.conflict) {
        dirty.current = false;
        reload();
      }
    }
  }, [reload, onSaved]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Save what is left when the editor closes.
  useEffect(() => () => void flush(), [flush]);

  const update = (change: (song: Song) => Song) => {
    if (!latest.current) return;
    latest.current = change(latest.current);
    setDraft(latest.current);
    dirty.current = true;
    setStatus({ kind: 'saving' });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  const preview = useMemo(
    () => (draft ? generateSongSlides(draft, arrangementId ?? undefined) : []),
    [draft, arrangementId],
  );

  if (!draft) return <p className="muted">Loading…</p>;

  const arrangement =
    draft.arrangements.find((candidate) => candidate.id === arrangementId) ?? draft.arrangements[0];
  const unknownLabels = parseArrangementText(draft, arrangementText).unknown;

  const setSection = (id: string, patch: Partial<SongSection>) =>
    update((song) => ({
      ...song,
      sections: song.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));

  const setSectionText = (id: string, text: string) => {
    setTexts((current) => ({ ...current, [id]: text }));
    setSection(id, { slides: sectionTextToSlides(text) });
  };

  const addSection = (kind: SectionKind) => {
    const section: SongSection = {
      id: newId(),
      kind,
      label: nextLabel(draft.sections, kind),
      slides: [],
    };
    setTexts((current) => ({ ...current, [section.id]: '' }));
    update((song) => ({
      ...song,
      sections: [...song.sections, section],
      // A new section is sung at the end of the default arrangement until arranged otherwise.
      arrangements: song.arrangements.map((a) =>
        a.id === song.defaultArrangementId ? { ...a, sequence: [...a.sequence, section.id] } : a,
      ),
    }));
    if (arrangement && arrangement.id === draft.defaultArrangementId) {
      setArrangementText(
        `${arrangementText} ${describeArrangement({ ...draft, sections: [section] })}`.trim(),
      );
    }
  };

  const removeSection = (id: string) =>
    update((song) => ({
      ...song,
      sections: song.sections.filter((s) => s.id !== id),
      arrangements: song.arrangements.map((a) => ({
        ...a,
        sequence: a.sequence.filter((sectionId) => sectionId !== id),
      })),
    }));

  const moveSection = (id: string, delta: number) =>
    update((song) => {
      const sections = [...song.sections];
      const index = sections.findIndex((s) => s.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= sections.length) return song;
      const [moved] = sections.splice(index, 1);
      if (moved) sections.splice(target, 0, moved);
      return { ...song, sections };
    });

  const applyArrangementText = (text: string) => {
    setArrangementText(text);
    if (!arrangement) return;
    const { sequence } = parseArrangementText(draft, text);
    update((song) => ({
      ...song,
      arrangements: song.arrangements.map((a) =>
        a.id === arrangement.id ? { ...a, sequence } : a,
      ),
    }));
  };

  const chooseArrangement = (id: string) => {
    setArrangementId(id);
    setArrangementText(describeArrangement(draft, id));
  };

  const addArrangement = () => {
    const id = newId();
    const source = arrangement?.sequence ?? [];
    update((song) => ({
      ...song,
      arrangements: [
        ...song.arrangements,
        { id, name: `Arrangement ${song.arrangements.length + 1}`, sequence: [...source] },
      ],
    }));
    setArrangementId(id);
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    dirty.current = false;
    const result = await window.churchslide.songs.delete(draft.id);
    if (result.ok) onDeleted();
    else setStatus({ kind: 'error', message: result.error });
  };

  return (
    <ItemView
      title={draft.title}
      heading={
        <input
          className="title-input"
          aria-label="Title"
          value={draft.title}
          onChange={(event) => update((song) => ({ ...song, title: event.target.value }))}
        />
      }
      actions={
        <span className={`save-status ${status.kind}`} role="status">
          {status.kind === 'saved'
            ? 'Saved'
            : status.kind === 'saving'
              ? 'Saving…'
              : status.message}
        </span>
      }
      tools={
        <>
          <div className="add-section" role="toolbar" aria-label="Add a part">
            {(['verse', 'chorus', 'pre-chorus', 'bridge', 'tag', 'intro', 'outro'] as const).map(
              (kind) => (
                <button
                  key={kind}
                  className={`jump-button part-${kind}`}
                  onClick={() => addSection(kind)}
                >
                  + {KIND_LABEL[kind]}
                </button>
              ),
            )}
          </div>
          <span className="spacer" />
          <button className="icon-button danger-text delete-button" onClick={() => void remove()}>
            <Icon name="trash" size={16} />
            {confirmDelete ? 'Click again to delete' : 'Delete song'}
          </button>
        </>
      }
    >
      <div className="song-editor">
        <div className="editor-form">
          <section className="editor-card">
            <h2>Song info</h2>
            <div className="field-row">
              <label>
                Authors
                <input
                  value={draft.authors.join(', ')}
                  placeholder="Comma separated"
                  onChange={(event) =>
                    update((song) => ({
                      ...song,
                      authors: event.target.value
                        .split(',')
                        .map((author) => author.trim())
                        .filter(Boolean),
                    }))
                  }
                />
              </label>
              <label>
                CCLI number
                <input
                  value={draft.ccliNumber ?? ''}
                  inputMode="numeric"
                  onChange={(event) => {
                    const value = event.target.value.replace(/\D/g, '');
                    update((song) => withOptional(song, 'ccliNumber', value));
                  }}
                />
              </label>
              <label>
                Copyright
                <input
                  value={draft.copyright ?? ''}
                  onChange={(event) => {
                    const value = event.target.value;
                    update((song) => withOptional(song, 'copyright', value));
                  }}
                />
              </label>
            </div>

            <label className="arrangement-input">
              Theme
              <select
                aria-label="Theme"
                value={draft.themeId ?? ''}
                onChange={(event) => {
                  const value = event.target.value;
                  update((song) => {
                    const next: Song = { ...song, themeId: value };
                    if (!value) delete next.themeId;
                    return next;
                  });
                }}
              >
                <option value="">Default for songs</option>
                {themes.themes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.name}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="editor-card">
            <h2>Parts</h2>
            <p className="muted small">
              An empty line starts a new slide. Add parts in the bar below.
            </p>
            {draft.sections.map((section, index) => (
              <div className={`section-editor part-${section.kind}`} key={section.id}>
                <div className="section-head">
                  <select
                    aria-label="Section type"
                    value={section.kind}
                    onChange={(event) =>
                      setSection(section.id, { kind: SectionKindSchema.parse(event.target.value) })
                    }
                  >
                    {SectionKindSchema.options.map((kind) => (
                      <option key={kind} value={kind}>
                        {KIND_LABEL[kind]}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Section name"
                    value={section.label}
                    onChange={(event) => setSection(section.id, { label: event.target.value })}
                  />
                  <button
                    className="icon-button"
                    disabled={index === 0}
                    onClick={() => moveSection(section.id, -1)}
                    aria-label="Move up"
                    title="Move up"
                  >
                    <Icon name="up" size={16} />
                  </button>
                  <button
                    className="icon-button"
                    disabled={index === draft.sections.length - 1}
                    onClick={() => moveSection(section.id, 1)}
                    aria-label="Move down"
                    title="Move down"
                  >
                    <Icon name="down" size={16} />
                  </button>
                  <button
                    className="icon-button danger-text"
                    onClick={() => removeSection(section.id)}
                    aria-label={`Remove ${section.label}`}
                    title="Remove this part"
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <textarea
                  aria-label={`${section.label} lyrics`}
                  value={texts[section.id] ?? ''}
                  rows={Math.max(4, (texts[section.id] ?? '').split('\n').length + 1)}
                  onChange={(event) => setSectionText(section.id, event.target.value)}
                />
              </div>
            ))}
          </section>

          <section className="editor-card">
            <h2>Order</h2>
            <div className="field-row">
              <label>
                Arrangement
                <select
                  value={arrangement?.id}
                  onChange={(event) => chooseArrangement(event.target.value)}
                >
                  {draft.arrangements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.id === draft.defaultArrangementId ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {arrangement && (
                <label>
                  Name
                  <input
                    value={arrangement.name}
                    onChange={(event) =>
                      update((song) => ({
                        ...song,
                        arrangements: song.arrangements.map((a) =>
                          a.id === arrangement.id ? { ...a, name: event.target.value } : a,
                        ),
                      }))
                    }
                  />
                </label>
              )}
            </div>
            <label className="arrangement-input">
              Order of sections
              <input
                aria-label="Order of sections"
                value={arrangementText}
                placeholder="e.g. V1 C V2 C B C"
                onChange={(event) => applyArrangementText(event.target.value)}
                onBlur={() => setArrangementText(describeArrangement(draft, arrangement?.id))}
              />
            </label>
            {unknownLabels.length > 0 && (
              <p className="error small">Unknown: {unknownLabels.join(', ')}</p>
            )}
            <div className="actions">
              <button className="small-button" onClick={addArrangement}>
                Add arrangement
              </button>
              {arrangement && arrangement.id !== draft.defaultArrangementId && (
                <button
                  className="small-button"
                  onClick={() =>
                    update((song) => ({ ...song, defaultArrangementId: arrangement.id }))
                  }
                >
                  Make default
                </button>
              )}
            </div>
          </section>
        </div>

        <div className="editor-preview">
          <h2>Preview</h2>
          <div className="slide-grid compact">
            {preview.map((slide) => (
              <SlideCard
                key={slide.index}
                number={slide.index + 1}
                label={slide.sectionLabel}
                text={slide.text}
                style={resolveStyle(themes, draft?.themeId, 'song')}
                part={slide.sectionKind}
                warning={slideMayOverflow(slide.text) ? 'May not fit' : null}
              />
            ))}
          </div>
        </div>
      </div>
    </ItemView>
  );
}
