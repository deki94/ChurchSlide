import { z } from 'zod';
import { newId } from './ids';

/** Fields every persisted entity carries (ARCHITECTURE §7). Ready for planner sync in 1.1. */
export const EntityBaseSchema = z.object({
  id: z.string().uuid(),
  /** ISO times. */
  createdAt: z.string(),
  updatedAt: z.string(),
  /** Increments on every change. */
  rev: z.number().int().min(1),
  /** Tombstone: set instead of deleting, so deletions can sync. */
  deletedAt: z.string().nullable().optional(),
});
export type EntityBase = z.infer<typeof EntityBaseSchema>;

export function newEntityBase(now: Date): EntityBase {
  const iso = now.toISOString();
  return { id: newId(now.getTime()), createdAt: iso, updatedAt: iso, rev: 1, deletedAt: null };
}

/** Returns a copy marked as changed: `rev + 1`, new `updatedAt`. */
export function touchEntity<T extends EntityBase>(entity: T, now: Date): T {
  return { ...entity, rev: entity.rev + 1, updatedAt: now.toISOString() };
}
