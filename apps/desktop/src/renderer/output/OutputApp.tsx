import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BenchmarkOverlay } from './BenchmarkOverlay';

/** Fullscreen output: a pure view of live state. No controls, no dialogs. */
export function OutputApp() {
  const state = useLiveState();
  return (
    <>
      <FittedCanvas>
        <SlideView state={state} resolveMediaUrl={mediaUrl} videoMode="play" />
      </FittedCanvas>
      {isBenchmark && <BenchmarkOverlay />}
    </>
  );
}
