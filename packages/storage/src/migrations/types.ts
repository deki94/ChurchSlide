export interface Migration {
  /** Sequential, starting at 1. Never renumber or edit a released migration. */
  version: number;
  name: string;
  sql: string;
}
