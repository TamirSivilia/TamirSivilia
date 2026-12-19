import { one } from './db.ts';
import type { User } from './db.ts';
import { planFor } from './plans.ts';

/** Pages per scan allowed for the owner of a scheduled scan. */
export function pagesForUser(userId: number): number {
  return planFor(one<User>('SELECT * FROM users WHERE id = ?', userId)).pagesPerScan;
}
