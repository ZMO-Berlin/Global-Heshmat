import { describe, expect, it } from 'vitest';
import type { Entry } from './collection';
import { coverImage, matchesMediaId } from './collection';
import { leadImage } from './image';
import { citation, bibtex, ris, csv, csvCell, exportRecords, shortRevision } from './exports';
import { entryStructuredData } from './structured-data';
import { hasEvidence, locationZoom } from './evidence';
import {
	trackingParameter,
	validateContexts,
	validateEntry,
	validatePerson,
	validDate
} from '#lib/editorial/validate.js';
import { buildIndex } from './build-index';
import { artworks } from '#lib/data/artworks.js';
import { people, peopleContexts } from '#lib/data/people.js';
const fixture: Entry = {
	id: 1,
	name: 'Research & archive',
	slug: 'research-archive',
	kind: 'artwork',
	lat: 30,
	lng: 31,
	city: 'Cairo',
	country: 'Egypt',
	status: 'located',
	address: '',
	desc: '',
	images: []
};
describe('media resolution', () => {
	const images = [{ src: 'first.jpg' }, { src: 'second.jpg', id: 'permanent-second' }];
	it.each(['second.jpg', 'second', 'permanent-second'])(
		'shares the %s cover across cards and SEO',
		(cover) => {
			expect(coverImage({ images, coverImage: cover })?.src).toBe('second.jpg');
			expect(leadImage({ images, coverImage: cover })).toBe('second.jpg');
		}
	);
	it('falls back predictably and preserves filename-based shared links', () => {
		expect(leadImage({ images, coverImage: 'missing' })).toBe('first.jpg');
		expect(matchesMediaId(images[1], 'second')).toBe(true);
	});
});
describe('research exports and structured data', () => {
	it('cites a record without inventing a publication date or personal author', () => {
		expect(citation(fixture, '2026-09-29', 'abcdef1234567890', 'build1')).toContain('n.d.');
		expect(citation(fixture, '2026-09-29', 'abcdef1234567890', 'build1')).toContain(
			'Version abcdef123456 (build build1)'
		);
		expect(bibtex(fixture, '2026-09-29')).toContain('Research \\& archive');
		expect(bibtex(fixture, '2026-09-29')).toMatch(/^@misc\{global-heshmat-artwork-1,\n/);
		expect(ris({ ...fixture, name: 'Title\nUR  - forged' }, '2026-09-29')).toContain(
			'TI  - Title UR  - forged\r\n'
		);
	});
	it('gives the same short revision in the citation, BibTeX and RIS', () => {
		const version = `ersion ${shortRevision(__REVISION__)}`;
		expect(citation(fixture, '2026-09-29')).toContain(version);
		expect(bibtex(fixture, '2026-09-29')).toContain(`${version};`);
		expect(ris(fixture, '2026-09-29')).toContain(`${version};`);
	});
	it('keeps editorial and media rights separate', () => {
		const result = exportRecords([artworks[0]], '2026-09-29');
		expect(result.editorialLicense).toContain('creativecommons.org');
		expect(result.mediaRights).toContain('separately copyrighted');
		expect(result.records[0].images[0].rights).toContain('permission');
	});
	it.each(['=SUM(A1)', '+cmd', '-cmd', '@SUM(A1)', '\t=1'])(
		'neutralizes spreadsheet formula %s',
		(value) => expect(csvCell(value)).toMatch(/^"'/)
	);
	it('writes a western-hemisphere longitude as a plain negative number', () => {
		const record = artworks.find((item) => item.id === 32);
		expect(record?.lng).toBeLessThan(0);
		const row = csv([record!], '2026-09-29').split('\r\n')[1];
		expect(row).toContain(`,"${record!.lng}",`);
		expect(row).not.toContain(`"'-`);
	});
	it('escapes quoted CSV fields', () =>
		expect(csvCell('A "quoted", title')).toBe('"A ""quoted"", title"'));
	it('emits creation evidence only when provided, and does not credit an institution building to the artist', () => {
		expect(entryStructuredData(fixture)).not.toHaveProperty('locationCreated');
		expect(
			entryStructuredData({ ...fixture, creationPlace: { name: 'Verified studio' } })
		).toHaveProperty('locationCreated.name', 'Verified studio');
		const institution = entryStructuredData({ ...fixture, entryKind: 'institution' });
		expect(institution['@type']).toBe('Place');
		expect(institution).not.toHaveProperty('creator');
	});
	it('shows the evidence heading only when something is documented', () => {
		expect(hasEvidence(fixture)).toBe(false);
		expect(hasEvidence({ ...fixture, locationPrecision: 'city' })).toBe(true);
		expect(hasEvidence({ ...fixture, status: 'search' })).toBe(true);
		expect(hasEvidence({ ...fixture, updatedOn: '2026-11-01' })).toBe(true);
		expect(hasEvidence({ ...fixture, sources: [{ label: 'A source' }] })).toBe(true);
	});
	it('frames undocumented and city-level locations more broadly than exact locations', () => {
		expect(locationZoom({})).toBeLessThan(locationZoom({ locationPrecision: 'exact' }));
		expect(locationZoom({ locationPrecision: 'city' })).toBe(10);
	});
});
describe('editorial validation', () => {
	it('reports research gaps as warnings while allowing an existing record to build', () =>
		expect(validateEntry(fixture).filter((issue) => issue.severity === 'error')).toEqual([]));
	it('counts missing image metadata once per record and field', () => {
		const messages = validateEntry({
			...fixture,
			images: [{ src: 'a.jpg', credit: 'Photo: A' }, { src: 'b.jpg' }, { src: 'c.jpg', alt: 'C' }]
		})
			.filter((issue) => issue.severity === 'warning')
			.map((issue) => issue.message);
		const images = messages.filter((message) => /image/i.test(message));
		expect(images).toEqual([
			'2 of 3 images without alt',
			'2 of 3 images without credit',
			'All 3 images have no date',
			'All 3 images have no rights'
		]);
		expect(messages.some((message) => /\bid\b/.test(message))).toBe(false);
	});
	it.each(['2025-02-29', '2024-13', '2024-00-01', '2024-02-31'])(
		'rejects invalid date %s',
		(date) => expect(validDate(date)).toBe(false)
	);
	it('accepts calendar-valid partial dates', () => {
		for (const date of ['2024', '2024-02', '2024-02-29']) expect(validDate(date)).toBe(true);
	});
	it('rejects unsafe URLs, ambiguous media identities and false precision', () => {
		const issues = validateEntry({
			...fixture,
			status: 'search',
			locationPrecision: 'exact',
			sources: [{ label: 'Bad link', url: 'javascript:alert(1)' }],
			images: [{ src: 'first.jpg', id: 'second' }, { src: 'second.jpg' }]
		});
		expect(
			issues
				.filter((issue) => issue.severity === 'error')
				.map((issue) => issue.message)
				.join(' ')
		).toMatch(/Unsafe source.*exact current.*ambiguous/s);
	});
	it('rejects dangerous editorial HTML and invalid coordinates', () => {
		const issues = validateEntry({
			...fixture,
			lat: Number.NaN,
			desc: '<script>alert(1)</script><a href="jav&#x61;script:alert(1)">bad</a>'
		});
		expect(issues.filter((issue) => issue.severity === 'error')).toHaveLength(3);
	});
	it('rejects tracking parameters and citations left in People passages', () => {
		expect(trackingParameter('https://example.org/a/?utm_source=chatgpt.com')).toBe('utm_source');
		expect(trackingParameter('https://example.org/a/?page=2')).toBeUndefined();
		const issues = validatePerson({
			...people[0],
			paragraphs: ['A passage. (Source: https://example.org/?utm_source=chatgpt.com )'],
			notes: [],
			sources: [{ label: 'Article', url: 'https://example.org/?fbclid=1' }]
		});
		expect(issues.map((issue) => issue.message).join(' ')).toMatch(
			/Source: ….*"utm_source".*"fbclid"/s
		);
	});
	it('rejects tracking parameters in image sources, videos and description links', () => {
		const messages = validateEntry({
			...fixture,
			desc: '<a href="https://example.org/?utm_medium=x">link</a>',
			video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&fbclid=2',
			images: [{ src: 'a.jpg', sourceUrl: 'https://example.org/i?gclid=3' }]
		}).map((issue) => issue.message);
		for (const key of ['utm_medium', 'fbclid', 'gclid'])
			expect(messages.some((message) => message.includes(`"${key}"`))).toBe(true);
	});
	it('rejects a video link that is not a YouTube video', () => {
		const messages = (video: string) =>
			validateEntry({ ...fixture, video }).map((issue) => issue.message);
		expect(messages('https://vimeo.com/123').join(' ')).toMatch(/not a YouTube video/);
		expect(messages('https://youtu.be/dQw4w9WgXcQ').join(' ')).not.toMatch(/YouTube/);
	});
	it('checks the shared People passages against the profiles', () => {
		const slugs = new Set(people.map((person) => person.slug));
		expect(validateContexts(peopleContexts, slugs)).toEqual([]);
		const [first] = peopleContexts;
		expect(validateContexts([{ ...first, sourceParagraphs: [0] }], slugs)).toEqual([]);
		const messages = validateContexts(
			[
				first,
				{
					...first,
					people: [first.people[0], 'no-such-person'],
					paragraphs: [''],
					sourceParagraphs: [-1]
				}
			],
			slugs
		).map((issue) => issue.message);
		expect(messages).toEqual([
			'Empty or duplicate context ID',
			'Unknown People profile: no-such-person',
			'Empty passage paragraph',
			'Source paragraph numbers must be non-negative integers'
		]);
	});
	it('rejects unknown relatedEntries on a People profile when entry keys are given', () => {
		const issues = validatePerson(
			{ ...people[0], relatedEntries: ['artwork:99999'] },
			undefined,
			new Set(['artwork:1'])
		);
		expect(issues.some((issue) => issue.message === 'Unknown related entry: artwork:99999')).toBe(
			true
		);
	});
	it('reports a legacy single-image caption problem once, not again for its derived album', () => {
		const [legacy] = buildIndex(
			[{ ...fixture, image: 'Foo_bar.jpg', imageCaption: 'Foo_bar.jpg caption' }],
			'artwork'
		);
		const typography = validateEntry(legacy).filter((issue) =>
			issue.message.startsWith('Typography')
		);
		expect(typography.map((issue) => issue.message)).toEqual([
			'Typography — imageCaption: the caption looks like a filename'
		]);
	});
	it('accepts every published People profile', () => {
		for (const person of people)
			expect(validatePerson(person).filter((issue) => issue.severity === 'error')).toEqual([]);
	});
});
