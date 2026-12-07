import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { artworks } from './artworks';
import { residences } from './residences';
import { entries as allItems } from './entries';
import { themeTrails, placeTrails } from './trails';
import { trailsOf } from './trail-membership';
import { VARIANTS } from '#lib/media/variants.js';

/**
 * Cross-checks the hand-edited data files against the files actually on
 * disk, so a typo'd filename, a `.jpg`/`.jpeg` mismatch, or a forgotten
 * derivative run fails `npm test` instead of 404ing in production.
 *
 * Filenames are NFC-normalised on both sides: macOS stores umlauts in NFD,
 * so a file added there can otherwise mismatch the (NFC) string in the data
 * file even though they look identical.
 */

const STATIC_DIR = fileURLToPath(new URL('../../../static/', import.meta.url));
const ORIGINALS_DIR = fileURLToPath(new URL('../../../originals/', import.meta.url));

function fileSet(dir: string): Set<string> {
	return new Set(readdirSync(dir).map((f) => f.normalize('NFC')));
}

const originals = fileSet(ORIGINALS_DIR);
/** Every variant the pipeline writes (thumb, preview, web, full), from its own list. */
const derivatives = new Map(
	VARIANTS.map(({ dir }) => [dir, fileSet(`${STATIC_DIR}images/${dir}`)] as const)
);
const videos = fileSet(`${STATIC_DIR}videos`);

/** Mirror of the stem logic in src/lib/utils/image.ts. */
const stem = (file: string) => file.replace(/\.[^./\\]+$/, '');

interface ImageRef {
	owner: string;
	file: string;
}

function imageRefs(items: ReadonlyArray<(typeof artworks)[number] | (typeof residences)[number]>) {
	const refs: ImageRef[] = [];
	for (const item of items) {
		if (item.image) refs.push({ owner: item.name, file: item.image });
		for (const img of item.images ?? []) refs.push({ owner: item.name, file: img.src });
	}
	return refs;
}

function videoRefs(items: ReadonlyArray<(typeof artworks)[number]>) {
	return items
		.filter((item) => item.videoFile)
		.map((item) => ({ owner: item.name, file: item.videoFile! }));
}

const allImageRefs = [...imageRefs(artworks), ...imageRefs(residences)];
const allVideoRefs = videoRefs(artworks);

describe('image references', () => {
	it('every referenced image exists verbatim in originals/', () => {
		const missing = allImageRefs
			.filter((r) => !originals.has(r.file.normalize('NFC')))
			.map((r) => `${r.owner}: ${r.file}`);
		expect(missing).toEqual([]);
	});

	it('every referenced image has a WebP derivative in every variant', () => {
		const missing = allImageRefs
			.map((r) => ({ ...r, webp: `${stem(r.file)}.webp`.normalize('NFC') }))
			.flatMap((r) =>
				[...derivatives]
					.filter(([, files]) => !files.has(r.webp))
					.map(([dir]) => `${r.owner}: ${r.file} → ${dir}/${r.webp}`)
			);
		expect(missing).toEqual([]);
	});

	// The reverse direction: nothing accumulates unnoticed. Orphaned originals
	// once added up to >100 MB of never-served weight in the repo.
	it('every file in originals/ is referenced by a data file', () => {
		const referencedStems = new Set([
			...allImageRefs.map((r) => stem(r.file).normalize('NFC')),
			...allVideoRefs.map((r) => stem(r.file).normalize('NFC'))
		]);
		const orphans = [...originals].filter((f) => !referencedStems.has(stem(f)));
		expect(orphans).toEqual([]);
	});

	it('every derivative corresponds to a file in originals/ (no stale derivatives)', () => {
		const originalStems = new Set([...originals].map((f) => stem(f)));
		const stale = [...derivatives].flatMap(([dir, files]) =>
			[...files].filter((f) => !originalStems.has(stem(f))).map((f) => `${dir}/${f}`)
		);
		expect(stale).toEqual([]);
	});
});

describe('URL-safe filenames', () => {
	/**
	 * The derivatives are fetched over HTTP by their name, so the name has to
	 * survive that trip. Ten files arrived from macOS with decomposed umlauts
	 * ("a" + U+0308); percent-encoding that gives %CC%88, and a host resolving
	 * paths in NFC answers 404. Every other check passed regardless, because
	 * both sides of the comparison were normalised first — so the images simply
	 * disappeared from the site with nothing failing.
	 */
	it('every served derivative filename is already NFC', () => {
		const decomposed = VARIANTS.map(({ dir }) => dir)
			.flatMap((dir) => readdirSync(STATIC_DIR + 'images/' + dir))
			.filter((f) => f !== f.normalize('NFC'));
		expect(decomposed).toEqual([]);
	});

	it('every image reference in the data files is already NFC', () => {
		const decomposed = allImageRefs
			.filter((r) => r.file !== r.file.normalize('NFC'))
			.map((r) => `${r.owner}: ${r.file}`);
		expect(decomposed).toEqual([]);
	});

	it('every video reference is already NFC', () => {
		const decomposed = allVideoRefs
			.filter((r) => r.file !== r.file.normalize('NFC'))
			.map((r) => `${r.owner}: ${r.file}`);
		expect(decomposed).toEqual([]);
	});
});

describe('video references', () => {
	it('every referenced videoFile exists in static/videos/', () => {
		const missing = artworks
			.filter((a) => a.videoFile && !videos.has(a.videoFile.normalize('NFC')))
			.map((a) => `${a.name}: ${a.videoFile}`);
		expect(missing).toEqual([]);
	});
});

describe('identity and coordinates', () => {
	it('artwork ids are unique', () => {
		const seen = new Map<number, string>();
		for (const a of artworks) {
			expect(seen.has(a.id), `duplicate id ${a.id}: "${a.name}" vs "${seen.get(a.id)}"`).toBe(
				false
			);
			seen.set(a.id, a.name);
		}
	});

	it('residence ids are unique', () => {
		const seen = new Map<number, string>();
		for (const r of residences) {
			expect(seen.has(r.id), `duplicate id ${r.id}: "${r.name}" vs "${seen.get(r.id)}"`).toBe(
				false
			);
			seen.set(r.id, r.name);
		}
	});

	it('every item has a non-empty slug', () => {
		for (const item of allItems) {
			expect(item.slug, `"${item.name}" resolved to an empty slug`).toBeTruthy();
		}
	});

	it('coordinates are within valid ranges', () => {
		for (const item of allItems) {
			expect(item.lat, `${item.name} lat`).toBeGreaterThanOrEqual(-90);
			expect(item.lat, `${item.name} lat`).toBeLessThanOrEqual(90);
			expect(item.lng, `${item.name} lng`).toBeGreaterThanOrEqual(-180);
			expect(item.lng, `${item.name} lng`).toBeLessThanOrEqual(180);
		}
	});

	it('movement origin coordinates are within valid ranges', () => {
		for (const a of artworks) {
			if (!a.movement) continue;
			expect(a.movement.fromLat, `${a.name} fromLat`).toBeGreaterThanOrEqual(-90);
			expect(a.movement.fromLat, `${a.name} fromLat`).toBeLessThanOrEqual(90);
			expect(a.movement.fromLng, `${a.name} fromLng`).toBeGreaterThanOrEqual(-180);
			expect(a.movement.fromLng, `${a.name} fromLng`).toBeLessThanOrEqual(180);
		}
	});
});

describe('trails', () => {
	it('trail ids are unique (they are the page anchors)', () => {
		const ids = [...themeTrails, ...placeTrails].map((trail) => trail.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('every trail has at least one entry', () => {
		for (const trail of [...themeTrails, ...placeTrails]) {
			expect(trail.entries.length, trail.id).toBeGreaterThan(0);
		}
	});

	it('a record names exactly the trails that list it', () => {
		const trails = [...themeTrails, ...placeTrails];
		for (const item of allItems)
			expect(
				trailsOf(item).map((trail) => trail.id),
				item.name
			).toEqual(trails.filter((trail) => trail.entries.includes(item)).map((trail) => trail.id));
	});

	it('no entry lists the same theme twice', () => {
		for (const item of allItems) {
			const trails = item.trails ?? [];
			expect(new Set(trails).size, item.name).toBe(trails.length);
		}
	});
});
