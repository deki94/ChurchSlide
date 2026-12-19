import { useEffect, useRef } from 'react';
import { commandForKey, type Command, type LiveState } from '@churchslide/core';

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'range', 'button'].includes(target.type)) ||
    target.isContentEditable
  );
}

/** Global operator shortcuts (F1–F5, B, L) for the control window. */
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
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
