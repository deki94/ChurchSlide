import { z } from 'zod';

/** Maximum length of free text sent to an output in one command. */
export const MAX_SLIDE_TEXT_LENGTH = 10_000;

export const LayerSchema = z.enum(['background', 'slide', 'overlay']);
export type Layer = z.infer<typeof LayerSchema>;

/**
 * Every operator action is a Command (ADR-0003).
 * Commands are plain serializable objects, validated at the Engine boundary.
 */
export const CommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('slide.showText'),
    text: z.string().max(MAX_SLIDE_TEXT_LENGTH),
  }),
  z.object({
    type: z.literal('layer.clear'),
    layer: z.union([LayerSchema, z.literal('all')]),
  }),
]);

export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command['type'];

/** Where a command came from. Used for logging and, later, permissions. */
export type CommandSource = 'control-ui' | 'keyboard' | 'api' | 'test';
