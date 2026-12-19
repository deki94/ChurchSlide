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
 * Temporary in-memory registry; replaced by the media library in ROADMAP M6.
 */
const registry = new Map<string, string>();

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
  return registry.get(mediaId) ?? null;
}

/** Must be called before `app` is ready. */
export function registerMediaSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
    },
  ]);
}

/** Must be called after `app` is ready. */
export function handleMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const url = new URL(request.url);
    const mediaId = decodeURIComponent(url.pathname.replace(/^\//, ''));
    const filePath = url.hostname === 'media' ? registry.get(mediaId) : undefined;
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
