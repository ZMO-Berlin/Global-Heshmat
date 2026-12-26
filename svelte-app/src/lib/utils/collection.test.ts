import { describe, it, expect } from 'vitest';
import { artworks } from '#lib/data/artworks.js';
import { residences } from '#lib/data/residences.js';
import { entries } from '#lib/data/entries.js';
import { people } from '#lib/data/people.js';
import {
	entryImages,
	entryKey,
	entryPath,
	entryStatus,
	isToBeFound,
	mediaId,
	coverImage
} from './collection';
import {
	DEFAULT_FILTERS,
	filterArtworks,
	filterResidences,
	legacyFilter
} from './collection-filter';
import { readFilters, writeFilters } from './url-facets';
import { buildGhostGeoJSON, buildRelocationGeoJSON } from './geojson';
import manifest from '#lib/data/image-manifest.json';
import { VARIANTS } from '#lib/media/variants.js';
import { imageDimensions } from './image';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

describe('collection browsing', () => {
	it('entries have unique, valid media references', () => {
		for (const item of entries) {
			const images = entryImages(item);
			expect(new Set(images.map(mediaId)).size, item.name).toBe(images.length);
			if (item.coverImage)
				expect(
					images.some(
						(image) => image.src === item.coverImage || mediaId(image) === item.coverImage
					),
					item.name
				).toBe(true);
			for (const image of images) expect(mediaId(image).trim(), item.name).not.toBe('');
		}
	});
	it('keeps artwork and residence identities separate', () => {
		expect(entryKey(artworks[2])).not.toBe(entryKey(residences[2]));
	});
	it('media identity survives album reordering', () => {
		const images = entryImages(artworks[2]);
		expect(mediaId(images[1])).toBe(
			mediaId([...images].reverse().find((img) => img.src === images[1].src)!)
		);
	});
	it('uses an explicit editorial cover without changing album order', () => {
		const item = artworks.find((a) => a.id === 5)!;
		expect(coverImage(item)?.src).toBe('Intilaqat_Misr_Ahmed_Kamel.jpg');
		expect(entryImages(item)[0].src).toBe('Intilaqat_Misr_Abbau.jpg');
	});
	it('combines country, status, kind and text without losing residence search', () => {
		const filter = {
			...DEFAULT_FILTERS,
			country: 'Egypt',
			status: 'search' as const,
			query: 'mosaic'
		};
		expect(filterArtworks(artworks, filter).length).toBeGreaterThan(0);
		expect(
			filterArtworks(artworks, filter).every((a) => a.country === 'Egypt' && a.status === 'search')
		).toBe(true);
		expect(filterResidences(residences, filter)).toHaveLength(0);
		expect(filterResidences(residences, { ...DEFAULT_FILTERS, query: 'Haude' })).toHaveLength(1);
	});
	it('round-trips combined filters and preserves unrelated parameters', () => {
		const filters = {
			country: 'Egypt',
			status: 'search' as const,
			type: 'artwork' as const,
			query: 'two fishermen'
		};
		const params = writeFilters(
			new URLSearchParams('photo=x&utm_source=mail&filter=Germany'),
			filters
		);
		expect(readFilters(params)).toEqual(filters);
		expect(params.get('photo')).toBe('x');
		expect(params.has('filter')).toBe(false);
	});
	it('keeps legacy filter links readable', () => {
		expect(readFilters(new URLSearchParams('filter=Germany')).country).toBe('Germany');
		expect(readFilters(new URLSearchParams('filter=search')).status).toBe('search');
	});
	it('excludes displacement context when its artwork is filtered out', () => {
		for (const f of ['Germany', 'search', 'residence']) {
			const selected = filterArtworks(artworks, legacyFilter(f));
			expect(buildGhostGeoJSON(selected).features).toHaveLength(0);
			expect(buildRelocationGeoJSON(selected).features).toHaveLength(0);
		}
		expect(
			buildRelocationGeoJSON(filterArtworks(artworks, legacyFilter('Egypt'))).features
		).toHaveLength(1);
	});
	it('all declared media dimensions match the decoded served images', async () => {
		const jobs = Object.keys(manifest).flatMap((stem) =>
			VARIANTS.map(({ dir }) => ({ stem, dir }))
		);
		for (let i = 0; i < jobs.length; i += 16) {
			await Promise.all(
				jobs.slice(i, i + 16).map(async ({ stem, dir }) => {
					const { width, height } = await sharp(
						fileURLToPath(new URL(`../../../static/images/${dir}/${stem}.webp`, import.meta.url))
					).metadata();
					expect(imageDimensions(`${stem}.jpg`, dir as 'web'), `${dir}/${stem}`).toEqual({
						width,
						height
					});
				})
			);
		}
	}, 20_000);
});

describe('entry kinds', () => {
	it('stamps every record with its kind at load time', () => {
		expect(new Set(artworks.map((a) => a.kind))).toEqual(new Set(['artwork']));
		expect(new Set(residences.map((r) => r.kind))).toEqual(new Set(['residence']));
		expect(new Set(people.map((p) => p.kind))).toEqual(new Set(['person']));
	});

	it('derives key, path and status from kind, not from which fields are present', () => {
		// A residence that gains a status-like field must stay a residence.
		const residence = { ...residences[0], status: 'located' };
		expect(entryKey(residence)).toBe(`residence:${residence.id}`);
		expect(entryPath(residence)).toBe(`/residences/${residence.slug}/`);
		expect(entryStatus(residence)).toBe('residence');
		expect(isToBeFound(residence)).toBe(false);
		const missing = artworks.find((a) => a.status === 'search')!;
		expect(entryStatus(missing)).toBe('search');
		expect(isToBeFound(missing)).toBe(true);
	});
});
