export interface ByteRange {
  start: number;
  /** Inclusive. */
  end: number;
}

/**
 * Parses a single HTTP `Range: bytes=...` header for a resource of `size` bytes.
 * Returns:
 * - `null` when there is no usable range header (serve the whole file),
 * - `'unsatisfiable'` when the range is outside the file (HTTP 416),
 * - the resolved inclusive byte range otherwise.
 * Multi-range requests are answered with the first range only, which browsers accept.
 */
export function parseRangeHeader(
  header: string | null | undefined,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)/.exec(header.trim());
  if (!match) return null;
  const [, rawStart = '', rawEnd = ''] = match;
  if (rawStart === '' && rawEnd === '') return null;
  if (size <= 0) return 'unsatisfiable';

  if (rawStart === '') {
    // Suffix range: the last N bytes.
    const length = Number(rawEnd);
    if (length === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - length), end: size - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  if (start >= size || end < start) return 'unsatisfiable';
  return { start, end };
}

const VIDEO_MIME_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
};

const IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};

export function mimeTypeForPath(path: string): string {
  const dot = path.lastIndexOf('.');
  const extension = dot >= 0 ? path.slice(dot).toLowerCase() : '';
  return VIDEO_MIME_TYPES[extension] ?? IMAGE_MIME_TYPES[extension] ?? 'application/octet-stream';
}

const withoutDot = (types: Record<string, string>) => Object.keys(types).map((ext) => ext.slice(1));
export const SUPPORTED_VIDEO_EXTENSIONS = withoutDot(VIDEO_MIME_TYPES);
export const SUPPORTED_IMAGE_EXTENSIONS = withoutDot(IMAGE_MIME_TYPES);
