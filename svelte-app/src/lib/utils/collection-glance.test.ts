import { describe, expect, it } from 'vitest';
import { artworks } from '#lib/data/artworks.js';
import type { IndexedArtwork } from '#lib/data/types.js';
import { glanceRows, glanceSummary } from './collection-glance';

const work = (id: number, country: string, status: 'located' | 'search') =>
	({ id, country, status }) as IndexedArtwork;

describe('glanceRows', () => {
	it('groups by country, fullest first, then by name, located works before the rest', () => {
		const rows = glanceRows([
			work(1, 'France', 'search'),
			work(2, 'Egypt', 'search'),
			work(3, 'Egypt', 'located'),
			work(4, 'Belgium', 'located')
		]);
		expect(rows.map((row) => row.country)).toEqual(['Egypt', 'Belgium', 'France']);
		expect(rows[0].works.map((w) => w.id)).toEqual([3, 2]);
	});

	it('places every work exactly once', () => {
		const rows = glanceRows(artworks);
		expect(rows.flatMap((row) => row.works)).toHaveLength(artworks.length);
		expect(new Set(rows.flatMap((row) => row.works))).toEqual(new Set(artworks));
	});
});

describe('glanceSummary', () => {
	it('counts works, countries and status from the data', () => {
		expect(glanceSummary([work(1, 'Egypt', 'located'), work(2, 'Egypt', 'search')])).toBe(
			'2 works in 1 country: 1 located, 1 still to be found.'
		);
		const located = artworks.filter((w) => w.status === 'located').length;
		const countries = new Set(artworks.map((w) => w.country)).size;
		expect(glanceSummary(artworks)).toBe(
			`${artworks.length} works in ${countries} countries: ${located} located, ${artworks.length - located} still to be found.`
		);
	});
});
