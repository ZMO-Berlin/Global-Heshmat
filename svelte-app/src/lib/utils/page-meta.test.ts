import { describe, expect, it } from 'vitest';
import { entries } from '#lib/data/entries.js';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '#lib/config.js';
import { entryImages, entryPath } from './collection';
import { pageMeta } from './page-meta';

describe('pageMeta', () => {
	it('describes every record by its name, place and first photograph', () => {
		for (const entry of entries) {
			const meta = pageMeta({ entry });
			expect(meta.title).toBe(`${entry.name} — ${SITE_NAME}`);
			expect(meta.url).toBe(SITE_URL + entryPath(entry));
			expect(meta.type).toBe('article');
			expect(meta.description.length).toBeLessThanOrEqual(200);
			expect(meta.description).toContain(entry.country);
			expect(meta.description).not.toMatch(/<[a-z]/);
			expect(meta.image.alt).not.toBe('');
			expect(meta.image.width).toBeGreaterThan(0);
			expect(meta.image.url.includes('/images/web/')).toBe(entryImages(entry).length > 0);
		}
	});
	it('describes another page by what it says of itself', () => {
		const subject = { '@type': 'Book' };
		expect(
			pageMeta({
				title: 'Memoir',
				description: 'A book',
				path: '/memoir/',
				structuredData: subject
			})
		).toMatchObject({
			title: 'Memoir',
			description: 'A book',
			url: `${SITE_URL}/memoir/`,
			type: 'website',
			jsonLd: subject
		});
	});
	it('falls back to the site itself', () => {
		const meta = pageMeta({});
		expect(meta.url).toBe(`${SITE_URL}/`);
		expect(meta.description).toBe(SITE_DESCRIPTION);
		expect(meta.jsonLd['@type']).toBe('WebSite');
		expect(meta.image.url).toBe(`${SITE_URL}/og-image.png`);
	});
});
