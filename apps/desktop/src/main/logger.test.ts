import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createLogger } from './logger';

const dirs: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-log-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const fixedNow = () => new Date('2026-12-19T10:00:00.000Z');

describe('createLogger', () => {
  it('writes timestamped lines with level, scope and data', () => {
    const dir = tempDir();
    const log = createLogger({ dir, now: fixedNow });
    log.info('engine', 'started', { outputs: 2 });
    log.error('output', 'crashed', new Error('boom'));

    const lines = readFileSync(join(dir, 'main.log'), 'utf8').trimEnd().split('\n');
    expect(lines[0]).toBe('2026-12-19T10:00:00.000Z INFO  [engine] started {"outputs":2}');
    expect(lines[1]).toContain('ERROR [output] crashed {"error":"boom"');
  });

  it('rotates files and keeps only maxFiles old ones', () => {
    const dir = tempDir();
    const log = createLogger({ dir, maxBytes: 200, maxFiles: 2, now: fixedNow });
    for (let i = 0; i < 30; i++) log.info('test', `line ${i} ${'x'.repeat(40)}`);

    expect(readdirSync(dir).sort()).toEqual(['main.1.log', 'main.2.log', 'main.log']);
    expect(readFileSync(join(dir, 'main.log'), 'utf8')).toContain('line 29');
  });

  it('returns the tail of the current file', () => {
    const dir = tempDir();
    const log = createLogger({ dir, now: fixedNow });
    for (let i = 0; i < 5; i++) log.info('test', `line ${i}`);
    expect(log.tail(2).map((line) => line.split('] ')[1])).toEqual(['line 3', 'line 4']);
  });

  it('never throws, even when the directory cannot be used', () => {
    const dir = tempDir();
    const blockingFile = join(dir, 'not-a-dir');
    writeFileSync(blockingFile, 'x');
    const log = createLogger({ dir: join(blockingFile, 'logs'), now: fixedNow });
    expect(() => log.info('x', 'y')).not.toThrow();
    expect(log.tail(5)).toEqual([]);
  });
});
