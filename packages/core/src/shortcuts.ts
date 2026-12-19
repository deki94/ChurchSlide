import type { Command } from './commands';
import type { LiveState } from './live-state';

/** A key press, independent of DOM or Electron types. */
export interface KeyPress {
  /** `KeyboardEvent.key`, e.g. "F1", "b", "Escape". */
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  /** True when focus is in a text field: single-letter shortcuts must not fire there. */
  inTextField: boolean;
}

export type ShortcutAction =
  | 'clearText'
  | 'clearBackground'
  | 'clearAll'
  | 'toggleBlack'
  | 'toggleLogo'
  | 'nextSlide'
  | 'previousSlide';

export interface ShortcutBinding {
  key: string;
  action: ShortcutAction;
  label: string;
}

/**
 * Default operator shortcuts. Function keys work everywhere; letters, Space, arrows and
 * Page Up/Down only when the focus is not in a text field (presentation remotes send Page Up/Down). Configurable bindings come later (R-OP-2).
 */
export const DEFAULT_SHORTCUTS: readonly ShortcutBinding[] = [
  { key: 'F1', action: 'clearText', label: 'Clear text' },
  { key: 'F2', action: 'clearBackground', label: 'Clear background' },
  { key: 'F3', action: 'clearAll', label: 'Clear all' },
  { key: 'F4', action: 'toggleBlack', label: 'Black' },
  { key: 'F5', action: 'toggleLogo', label: 'Logo' },
  { key: 'b', action: 'toggleBlack', label: 'Black' },
  { key: 'l', action: 'toggleLogo', label: 'Logo' },
  { key: ' ', action: 'nextSlide', label: 'Next slide' },
  { key: 'arrowright', action: 'nextSlide', label: 'Next slide' },
  { key: 'arrowdown', action: 'nextSlide', label: 'Next slide' },
  { key: 'pagedown', action: 'nextSlide', label: 'Next slide' },
  { key: 'arrowleft', action: 'previousSlide', label: 'Previous slide' },
  { key: 'arrowup', action: 'previousSlide', label: 'Previous slide' },
  { key: 'pageup', action: 'previousSlide', label: 'Previous slide' },
];

/** Turns an action into the command to dispatch, given the current state (for toggles). */
export function commandForAction(action: ShortcutAction, state: LiveState): Command {
  switch (action) {
    case 'clearText':
      return { type: 'layer.clear', layer: 'slide' };
    case 'clearBackground':
      return { type: 'layer.clear', layer: 'background' };
    case 'clearAll':
      return { type: 'layer.clear', layer: 'all' };
    case 'toggleBlack':
      return { type: 'screen.setMode', mode: state.screenMode === 'black' ? 'normal' : 'black' };
    case 'toggleLogo':
      return { type: 'screen.setMode', mode: state.screenMode === 'logo' ? 'normal' : 'logo' };
    case 'nextSlide':
      return { type: 'presentation.next' };
    case 'previousSlide':
      return { type: 'presentation.previous' };
  }
}

/** Resolves a key press to a command, or null when it is not a shortcut. */
export function commandForKey(
  press: KeyPress,
  state: LiveState,
  bindings: readonly ShortcutBinding[] = DEFAULT_SHORTCUTS,
): Command | null {
  if (press.ctrl || press.alt || press.meta) return null;
  const isFunctionKey = /^F\d{1,2}$/.test(press.key);
  if (press.inTextField && !isFunctionKey) return null;
  const key = isFunctionKey ? press.key : press.key.toLowerCase();
  const binding = bindings.find((b) => b.key === key);
  return binding ? commandForAction(binding.action, state) : null;
}
