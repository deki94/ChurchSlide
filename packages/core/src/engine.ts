import { CommandSchema, type Command, type CommandSource } from './commands';
import { applyCommand, initialLiveState, type LiveState } from './live-state';

export type DispatchResult = { ok: true; state: LiveState } | { ok: false; error: string };

export type StateListener = (state: LiveState) => void;

/**
 * Events emitted by the Engine (ADR-0003). Adapters (IPC today; WebSocket, MIDI,
 * OSC/DMX later) subscribe to these instead of reaching into services.
 */
export type EngineEvent =
  | { type: 'command.accepted'; at: number; source: CommandSource; command: Command }
  | { type: 'command.rejected'; at: number; source: CommandSource; error: string }
  | { type: 'live.changed'; at: number; state: LiveState };

export type EventListener = (event: EngineEvent) => void;

export interface EngineOptions {
  initialState?: LiveState;
  /** Called when a listener throws (e.g. a destroyed window). */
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
  private readonly listeners = new Set<EventListener>();
  private readonly onListenerError: ((error: unknown) => void) | undefined;
  private readonly now: () => number;

  constructor(options: EngineOptions = {}) {
    this.state = options.initialState ?? initialLiveState;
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
      const error = parsed.error.message;
      this.emit({ type: 'command.rejected', at: this.now(), source, error });
      return { ok: false, error };
    }
    const command = parsed.data;
    this.emit({ type: 'command.accepted', at: this.now(), source, command });

    const next = applyCommand(this.state, command);
    if (next !== this.state) {
      this.state = next;
      this.emit({ type: 'live.changed', at: this.now(), state: next });
    }
    return { ok: true, state: this.state };
  }

  /** Subscribes to all engine events. Returns an unsubscribe function. */
  onEvent(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Convenience: subscribes to live state changes only. */
  subscribe(listener: StateListener): () => void {
    return this.onEvent((event) => {
      if (event.type === 'live.changed') listener(event.state);
    });
  }

  private emit(event: EngineEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        // A failing listener must never break the engine or other listeners.
        this.onListenerError?.(error);
      }
    }
  }
}
