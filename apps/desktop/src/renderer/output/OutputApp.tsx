import { FittedCanvas, SlideView } from '@presenter/render';
import { useLiveState } from '../use-live-state';

/** Fullscreen output: a pure view of live state. No controls, no dialogs. */
export function OutputApp() {
  const state = useLiveState();
  return (
    <FittedCanvas>
      <SlideView state={state} />
    </FittedCanvas>
  );
}
