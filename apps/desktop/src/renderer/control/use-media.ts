import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MediaAsset } from '@churchslide/core';

export interface MediaApi {
  assets: MediaAsset[];
  byId: ReadonlyMap<string, MediaAsset>;
  reload: () => void;
}

/** Media library list, shared by the Media tab, the service order and video items. */
export function useMedia(): MediaApi {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void window.churchslide.media.list().then((list) => {
      if (active) setAssets(list);
    });
    return () => {
      active = false;
    };
  }, [version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  return { assets, byId, reload };
}
