/** Custom URL scheme for local media, served by the main process (see main/media-protocol.ts). */
export const MEDIA_SCHEME = 'csmedia';

/** URL a renderer window uses to load a registered media item. */
export function mediaUrl(mediaId: string): string {
  return `${MEDIA_SCHEME}://media/${encodeURIComponent(mediaId)}`;
}

/** Preview picture of a library media item (may be missing: show a placeholder). */
export function thumbnailUrl(mediaId: string): string {
  return `${MEDIA_SCHEME}://thumb/${encodeURIComponent(mediaId)}`;
}
