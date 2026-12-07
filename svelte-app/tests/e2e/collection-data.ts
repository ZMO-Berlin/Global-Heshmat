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
	desc: string;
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
/**
 * The opening words of the museum's description as the page shows them: tags
 * dropped and the few entities a description uses decoded.
 */
export const museumText = museumRecord.desc
	.replace(/<[^>]*>/g, '')
	.replace(/&nbsp;/g, ' ')
	.replace(/&amp;/g, '&')
	.split(/\s+/)
	.slice(0, 8)
	.join(' ');
/** A second album (several photographs), for the saved-album test. */
export const album = record('artwork:5');
/** Another record that no test visits first, for the "not offline yet" page. */
export const unvisited = record('artwork:32');
/** A residence with the same numeric id as an artwork. */
export const haude = record('residence:3');
