import type { IndexedArtwork } from '#lib/data/types.js';
import { countLabel } from './text';

export interface GlanceRow {
	country: string;
	/** Located works first, then those to be found; each in collection order. */
	works: IndexedArtwork[];
}

/**
 * The works grouped by the country of their recorded place: the countries with
 * the most works first, then by name. Inside a row, located works come before
 * those still to be found, so each row reads as a split rather than a mix.
 */
export function glanceRows(works: readonly IndexedArtwork[]): GlanceRow[] {
	const byCountry = new Map<string, IndexedArtwork[]>();
	for (const work of works) {
		const row = byCountry.get(work.country) ?? [];
		row.push(work);
		byCountry.set(work.country, row);
	}
	const rank = (work: IndexedArtwork) => (work.status === 'located' ? 0 : 1);
	return [...byCountry]
		.map(([country, row]) => ({ country, works: row.sort((a, b) => rank(a) - rank(b)) }))
		.sort((a, b) => b.works.length - a.works.length || a.country.localeCompare(b.country, 'en'));
}

/** "42 works in 10 countries: 29 located, 13 still to be found." */
export function glanceSummary(works: readonly IndexedArtwork[]): string {
	const countries = new Set(works.map((work) => work.country)).size;
	const located = works.filter((work) => work.status === 'located').length;
	return (
		`${countLabel(works.length, 'work')} in ${countLabel(countries, 'country', 'countries')}: ` +
		`${located} located, ${works.length - located} still to be found.`
	);
}
