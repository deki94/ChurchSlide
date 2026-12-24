import type { Command, LiveState } from '@churchslide/core';
import { Icon, type IconName } from './Icon';

interface PanicBarProps {
  state: LiveState;
  send: (command: Command) => void;
}

interface TileProps {
  icon: IconName;
  caption: string;
  shortcut: string;
  label: string;
  className: string;
  pressed?: boolean;
  onClick: () => void;
}

function Tile({ icon, caption, shortcut, label, className, pressed, onClick }: TileProps) {
  return (
    <button
      className={`layer-button ${className}`}
      aria-label={label}
      title={`${label} (${shortcut})`}
      {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})}
      onClick={onClick}
    >
      <Icon name={icon} size={20} />
      <span className="layer-caption">{caption}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );
}

/**
 * Always-visible screen controls (R-OP-3). Clear buttons turn red while there is something to
 * clear (they always work); Black and Logo are amber toggles.
 */
export function PanicBar({ state, send }: PanicBarProps) {
  const { screenMode } = state;
  const { slide, background } = state.layers;
  const clearClass = (active: boolean) => (active ? 'danger' : 'danger idle');
  const toggle = (mode: 'black' | 'logo') =>
    send({ type: 'screen.setMode', mode: screenMode === mode ? 'normal' : mode });
  return (
    <div className="panic-bar" role="toolbar" aria-label="Screen controls">
      <button
        className={`clear-all ${clearClass(slide !== null || background !== null)}`}
        onClick={() => send({ type: 'layer.clear', layer: 'all' })}
        title="Clear all (F3)"
      >
        <Icon name="close" size={16} />
        Clear all
        <kbd>F3</kbd>
      </button>
      <div className="layer-buttons">
        <Tile
          icon="text"
          caption="Text"
          shortcut="F1"
          label="Clear text"
          className={clearClass(slide !== null)}
          onClick={() => send({ type: 'layer.clear', layer: 'slide' })}
        />
        <Tile
          icon="image"
          caption="Background"
          shortcut="F2"
          label="Clear background"
          className={clearClass(background !== null)}
          onClick={() => send({ type: 'layer.clear', layer: 'background' })}
        />
        <Tile
          icon="black"
          caption="Black"
          shortcut="F4"
          label="Black"
          className={screenMode === 'black' ? 'toggle active' : 'toggle'}
          pressed={screenMode === 'black'}
          onClick={() => toggle('black')}
        />
        <Tile
          icon="logo"
          caption="Logo"
          shortcut="F5"
          label="Logo"
          className={screenMode === 'logo' ? 'toggle active' : 'toggle'}
          pressed={screenMode === 'logo'}
          onClick={() => toggle('logo')}
        />
      </div>
    </div>
  );
}
