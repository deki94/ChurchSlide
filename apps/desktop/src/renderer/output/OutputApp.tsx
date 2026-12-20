import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BenchmarkOverlay } from './BenchmarkOverlay';
import { useOutputConfig } from './use-output-config';

/** Fullscreen output: a pure view of live state. No controls, no dialogs. */
export function OutputApp() {
  const state = useLiveState();
  const config = useOutputConfig();
  return (
    <>
      <FittedCanvas {...(config ? { adjustment: config.adjustment } : {})}>
        <SlideView
          state={state}
          resolveMediaUrl={mediaUrl}
          videoMode="play"
          allowAudio={config?.role === 'main'}
          onProblem={(message) => console.warn(message)}
        />
      </FittedCanvas>
      {config?.identify && (
        <div className="identify">
          <span>{config.name}</span>
        </div>
      )}
      {isBenchmark && <BenchmarkOverlay />}
    </>
  );
}
