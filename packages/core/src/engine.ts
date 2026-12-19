import { CommandSchema, type Command, type CommandSource } from './commands';
import { applyCommand, initialLiveState, type LiveState } from './live-state';

export type DispatchResult = { ok: true; state: LiveState } | { ok: false; error: string };

export type StateListener = (state: LiveState) => void;

export interface CommandLogEntry {
  at: number;
  source: CommandSource;
  command: Command;
}

export interface EngineOptions {
  initialState?: LiveState;
  /** Called for every accepted command (diagnostic command log). */
  onCommand?: (entry: CommandLogEntry) => void;
  /** Called when a state listener throws (e.g. a destroyed window). */
  onListenerError?: (error: unknown) => void;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/**
 * The single source of truth for live state (ADR-0002).
 * All control paths (UI, keyboard, future remote/MIDI) go through `dispatch` (ADR-0003).
 */
export class Engine {
  private state: LiveState;
  private readonly listeners = new Set<StateListener>();
  private readonly onCommand: ((entry: CommandLogEntry) => void) | undefined;
  private readonly onListenerError: ((error: unknown) => void) | undefined;
  private readonly now: () => number;

  constructor(options: EngineOptions = {}) {
    this.state = options.initialState ?? initialLiveState;
    this.onCommand = options.onCommand;
    this.onListenerError = options.onListenerError;
    this.now = options.now ?? Date.now;
  }

  getState(): LiveState {
    return this.state;
  }

  /** Validates untrusted input and applies it. Never throws for bad input. */
  dispatch(input: unknown, source: CommandSource): DispatchResult {
    const parsed = CommandSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.message };
    }
    const command = parsed.data;
    this.onCommand?.({ at: this.now(), source, command });

    const next = applyCommand(this.state, command);
    if (next !== this.state) {
      this.state = next;
      this.notify();
    }
    return { ok: true, state: this.state };
  }

  /** Subscribes to state changes. Returns an unsubscribe function. */
  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (error) {
        // A failing listener must never break the engine or other listeners.
        this.onListenerError?.(error);
      }
    }
  }
}
