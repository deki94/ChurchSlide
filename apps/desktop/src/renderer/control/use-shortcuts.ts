import { useEffect, useRef } from 'react';
import { commandForKey, type Command, type LiveState } from '@churchslide/core';

export function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLTextAreaElement ||
    // Arrow keys change the value of a drop-down.
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'range', 'button'].includes(target.type)) ||
    target.isContentEditable
  );
}

/** Global operator shortcuts (F1–F5, B, L, Space/arrows/Page Up/Down) for the control window. */
export function useShortcuts(state: LiveState, send: (command: Command) => void): void {
  // Keep the latest state without re-registering the listener on every change.
  const stateRef = useRef(state);
  const sendRef = useRef(send);
  useEffect(() => {
    stateRef.current = state;
    sendRef.current = send;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const command = commandForKey(
        {
          key: event.key,
          ctrl: event.ctrlKey,
          alt: event.altKey,
          shift: event.shiftKey,
          meta: event.metaKey,
          inTextField: isTextField(event.target),
        },
        stateRef.current,
      );
      if (command) {
        event.preventDefault();
        sendRef.current(command);
      }
    };
    // Space must not also "click" the focused button (that would re-show the clicked slide).
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ' && !isTextField(event.target)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);
}
