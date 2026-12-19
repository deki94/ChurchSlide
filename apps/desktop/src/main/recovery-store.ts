import { existsSync, readFileSync, rmSync } from 'node:fs';
import {
  isEmptySnapshot,
  RecoverySnapshotSchema,
  toRecoverySnapshot,
  type LiveState,
  type RecoverySnapshot,
} from '@churchslide/core';
import { writeJsonAtomic } from './json-file';
import type { Logger } from './logger';

const SAVE_DEBOUNCE_MS = 250;

/**
 * Keeps `recovery.json` in sync with what is live (R-REL-5). The file is deleted on a
 * clean exit, so finding it at startup means the app did not close properly.
 */
export class RecoveryStore {
  private timer: NodeJS.Timeout | null = null;
  private latest: LiveState | null = null;

  constructor(
    private readonly filePath: string,
    private readonly pathForMediaId: (mediaId: string) => string | null,
    private readonly logger: Logger,
  ) {}

  /** Snapshot left by an unclean exit, or null. Invalid or empty files count as none. */
  readPending(): RecoverySnapshot | null {
    if (!existsSync(this.filePath)) return null;
    try {
      const parsed = RecoverySnapshotSchema.safeParse(
        JSON.parse(readFileSync(this.filePath, 'utf8')),
      );
      if (!parsed.success) {
        this.logger.warn('recovery', 'ignoring invalid recovery file', {
          error: parsed.error.message,
        });
        return null;
      }
      return isEmptySnapshot(parsed.data) ? null : parsed.data;
    } catch (error) {
      this.logger.warn('recovery', 'could not read recovery file', error);
      return null;
    }
  }

  /** Schedules a save of the given live state (debounced). */
  update(state: LiveState): void {
    this.latest = state;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, SAVE_DEBOUNCE_MS);
  }

  flush(): void {
    if (!this.latest) return;
    try {
      writeJsonAtomic(
        this.filePath,
        toRecoverySnapshot(this.latest, this.pathForMediaId, new Date()),
      );
    } catch (error) {
      this.logger.error('recovery', 'could not save recovery file', error);
    }
  }

  /** Clean exit: nothing to recover next time. */
  markCleanExit(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    rmSync(this.filePath, { force: true });
  }
}
