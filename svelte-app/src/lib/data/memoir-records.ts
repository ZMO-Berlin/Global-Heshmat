/**
 * The names the autobiography uses for each collection record and People
 * profile, carrying only what a record page shows. Record pages read this
 * instead of `#lib/data/memoir`, which would put every extracted name into
 * their JavaScript.
 *
 * memoir-records.json is derived from memoir.json; memoir-records.test.ts
 * fails when it is out of date and explains how to regenerate it.
 */
import type { MemoirName } from './memoir-text';
import index from './memoir-records.json';

/** Title, year and open-access DOI of the autobiography. */
export const memoirBookRef: { title: string; year: number; doi: string } = index.book;

const records = index.records as Partial<Record<string, MemoirName[]>>;

/**
 * The book's names for a record ("artwork:3", "residence:4", "person:<slug>"):
 * names of the work itself first, then of its site, each most mentioned first.
 */
export function memoirNamesFor(key: string): MemoirName[] {
	return records[key] ?? [];
}
