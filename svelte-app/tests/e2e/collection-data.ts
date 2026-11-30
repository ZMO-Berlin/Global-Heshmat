import { readFileSync } from 'node:fs';

/**
 * The built collection export, so tests take titles, slugs and photo counts from
 * the data editors change on main instead of hard-coding today's values. Record
 * keys ("artwork:3") are permanent; names, slugs and image counts are not.
 */
export interface ExportRecord {
	key: string;
	kind: 'artwork' | 'residence';
	id: number;
	country: string;
	status?: string;
	slug: string;
	name: string;
	displayTitle?: string;
	url: string;
	video?: string;
	updatedOn?: string;
	images: { caption?: string }[];
}

export const corpus: ExportRecord[] = JSON.parse(
	readFileSync(new URL('../../build/collection.json', import.meta.url), 'utf8')
).records;

export function record(key: string): ExportRecord {
	const found = corpus.find((item) => item.key === key);
	if (!found) throw new Error(`${key} is missing from the built collection.`);
	return found;
}

/** A record's page on this site, from its canonical URL. */
export const recordPath = (item: ExportRecord) => new URL(item.url).pathname;

/** The museum's album, used by the album, offline and citation tests. */
export const museumRecord = record('artwork:3');
export const museum = recordPath(museumRecord);
/** A residence with the same numeric id as an artwork. */
export const haude = record('residence:3');
