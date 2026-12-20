import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import { newId } from '@churchslide/core';
import { MEDIA_SCHEME } from '../shared/media';
import { mimeTypeForPath, parseRangeHeader } from './http-range';

/**
 * Serves local media files to renderer windows as `csmedia://media/<mediaId>`.
 *
 * Renderers never see file paths and cannot read arbitrary files: only media
 * registered here (by the main process) can be loaded. Supports HTTP range
 * requests so video can seek and loop without re-reading the whole file.
 *
 * Two sources: library media (persistent ids, via `setLibraryMediaResolver`) and files
 * registered for this run only (logo, recovery, benchmark).
 * `csmedia://thumb/<mediaId>` serves the preview picture of a library item.
 */
const registry = new Map<string, string>();

type Resolver = (mediaId: string) => string | null;
let libraryResolver: Resolver = () => null;
let thumbnailResolver: Resolver = () => null;

/** Connects the protocol to the media library (ROADMAP M6). */
export function setLibraryMediaResolver(media: Resolver, thumbnails: Resolver): void {
  libraryResolver = media;
  thumbnailResolver = thumbnails;
}

/** Registers a local file and returns its media id. The same path gets the same id. */
export function registerMediaFile(filePath: string): string {
  for (const [id, path] of registry) {
    if (path === filePath) return id;
  }
  const id = newId();
  registry.set(id, filePath);
  return id;
}

/** File path of a registered media id, or null. */
export function pathForMediaId(mediaId: string): string | null {
  return registry.get(mediaId) ?? libraryResolver(mediaId);
}

/** Must be called before `app` is ready. */
export function registerMediaSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      // corsEnabled: the control window draws video frames into a canvas for thumbnails.
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
      },
    },
  ]);
}

/** Must be called after `app` is ready. */
export function handleMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const url = new URL(request.url);
    const mediaId = decodeURIComponent(url.pathname.replace(/^\//, ''));
    const filePath =
      url.hostname === 'media'
        ? pathForMediaId(mediaId)
        : url.hostname === 'thumb'
          ? thumbnailResolver(mediaId)
          : null;
    if (!filePath) return new Response('Not found', { status: 404 });

    let size: number;
    try {
      size = (await stat(filePath)).size;
    } catch {
      return new Response('Media file is missing', { status: 404 });
    }

    const headers = new Headers({
      'Content-Type': mimeTypeForPath(filePath),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    if (size === 0) return new Response(null, { status: 200, headers });

    const range = parseRangeHeader(request.headers.get('Range'), size);

    if (range === 'unsatisfiable') {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }

    const start = range?.start ?? 0;
    const end = range?.end ?? size - 1;
    headers.set('Content-Length', String(end - start + 1));
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`);

    const body = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream;
    return new Response(body, { status: range ? 206 : 200, headers });
  });
}
