import type { Command, LiveState } from '@churchslide/core';

interface PanicBarProps {
  state: LiveState;
  send: (command: Command) => void;
}

/** Always-visible panic actions (R-OP-3). Black and Logo are toggles. */
export function PanicBar({ state, send }: PanicBarProps) {
  const { screenMode } = state;
  const { slide, background } = state.layers;
  // Red only while there is something to clear; the buttons always work.
  const clearClass = (active: boolean) => (active ? 'danger' : 'danger idle');
  return (
    <div className="panic-bar" role="toolbar" aria-label="Screen controls">
      <button
        className={clearClass(slide !== null)}
        onClick={() => send({ type: 'layer.clear', layer: 'slide' })}
      >
        Clear text <kbd>F1</kbd>
      </button>
      <button
        className={clearClass(background !== null)}
        onClick={() => send({ type: 'layer.clear', layer: 'background' })}
      >
        Clear background <kbd>F2</kbd>
      </button>
      <button
        className={clearClass(slide !== null || background !== null)}
        onClick={() => send({ type: 'layer.clear', layer: 'all' })}
      >
        Clear all <kbd>F3</kbd>
      </button>
      <button
        className={screenMode === 'black' ? 'toggle active' : 'toggle'}
        aria-pressed={screenMode === 'black'}
        onClick={() =>
          send({ type: 'screen.setMode', mode: screenMode === 'black' ? 'normal' : 'black' })
        }
      >
        Black <kbd>F4 / B</kbd>
      </button>
      <button
        className={screenMode === 'logo' ? 'toggle active' : 'toggle'}
        aria-pressed={screenMode === 'logo'}
        onClick={() =>
          send({ type: 'screen.setMode', mode: screenMode === 'logo' ? 'normal' : 'logo' })
        }
      >
        Logo <kbd>F5 / L</kbd>
      </button>
    </div>
  );
}
