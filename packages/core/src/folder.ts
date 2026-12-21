import { z } from 'zod';
import { EntityBaseSchema, newEntityBase } from './entity';
import type { PlaylistSummary } from './playlist';

/** A folder in the service list. Folders can hold services and other folders. */
export const FolderSchema = EntityBaseSchema.extend({
  name: z.string().trim().min(1).max(120),
  /** Parent folder; top level when left out. */
  parentId: z.string().min(1).max(64).optional(),
});
export type Folder = z.infer<typeof FolderSchema>;

export function createFolder(name: string, now: Date, parentId?: string): Folder {
  return FolderSchema.parse({
    ...newEntityBase(now),
    name,
    ...(parentId ? { parentId } : {}),
  });
}

export interface FolderNode {
  folder: Folder;
  folders: FolderNode[];
  services: PlaylistSummary[];
}

export interface ServiceTree {
  folders: FolderNode[];
  services: PlaylistSummary[];
}

const byName = (a: Folder, b: Folder) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

/**
 * Builds the folder tree for the service list. Folders come first (A–Z), then services in the
 * order given. Anything that points at a missing folder, or sits in a loop, lands at the top level,
 * so nothing ever disappears from the list.
 */
export function buildServiceTree(
  folders: readonly Folder[],
  services: readonly PlaylistSummary[],
): ServiceTree {
  const known = new Map(folders.map((folder) => [folder.id, folder]));
  const parentOf = (folder: Folder): string | null =>
    folder.parentId && known.has(folder.parentId) && !inLoop(folder, known)
      ? folder.parentId
      : null;

  const nodes = new Map<string, FolderNode>(
    folders.map((folder) => [folder.id, { folder, folders: [], services: [] }]),
  );
  const root: ServiceTree = { folders: [], services: [] };
  for (const folder of [...folders].sort(byName)) {
    const node = nodes.get(folder.id);
    if (!node) continue;
    const parent = parentOf(folder);
    (parent ? (nodes.get(parent)?.folders ?? root.folders) : root.folders).push(node);
  }
  for (const service of services) {
    const node = service.folderId ? nodes.get(service.folderId) : undefined;
    (node ? node.services : root.services).push(service);
  }
  return root;
}

function inLoop(folder: Folder, known: ReadonlyMap<string, Folder>): boolean {
  const seen = new Set<string>([folder.id]);
  let parentId = folder.parentId;
  while (parentId) {
    if (seen.has(parentId)) return true;
    seen.add(parentId);
    parentId = known.get(parentId)?.parentId;
  }
  return false;
}

/** True when `folderId` may move into `targetId` (not into itself or one of its own subfolders). */
export function canMoveFolder(
  folders: readonly Folder[],
  folderId: string,
  targetId: string | null,
): boolean {
  if (targetId === null) return true;
  const known = new Map(folders.map((folder) => [folder.id, folder]));
  let current: string | undefined = targetId;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    if (current === folderId) return false;
    seen.add(current);
    current = known.get(current)?.parentId;
  }
  return true;
}

/** Number of services in a folder, including its subfolders. */
export function countServices(node: FolderNode): number {
  return node.services.length + node.folders.reduce((sum, child) => sum + countServices(child), 0);
}
