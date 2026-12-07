import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entryByKey } from './entries.js';
import {
	memoirCounts,
	memoirEntities,
	ofType,
	pageLabel,
	mentionLabel,
	type MemoirEntity
} from './memoir.js';
import { people } from './people.js';
import {
	exhibitionItinerary,
	exhibitionTimeline,
	linkedRecords,
	pageCount,
	pageStart,
	profiledPeople,
	rankPeople,
	splitPlaces,
	unrecordedWorks
} from './memoir-view.js';
import { namedWith } from './memoir-named-with.js';
import type { Entry } from '#lib/utils/collection.js';

let next = 0;
const entity = (fields: Partial<MemoirEntity>): MemoirEntity => ({
	id: `e${next++}`,
	type: 'person',
	name: 'Name',
	nameAr: 'اسم',
	mentions: 1,
	pages: [],
	...fields
});
const names = (list: MemoirEntity[]) => list.map((e) => e.name);

describe('splitPlaces', () => {
	it('maps located cities, districts, streets and sites and lists the rest, most mentioned first', () => {
		const located = { lat: 30, lng: 31 };
		const { places, mapped, wider } = splitPlaces([
			entity({ type: 'place', name: 'Egypt', level: 'country', mentions: 9, ...located }),
			entity({ type: 'place', name: 'Cairo', level: 'city', mentions: 4, ...located }),
			entity({ type: 'place', name: 'Ain Shams', level: 'district', mentions: 4, ...located }),
			entity({ type: 'place', name: 'Nowhere', level: 'site', mentions: 2 }),
			entity({ type: 'place', name: 'Unplaced', mentions: 7 })
		]);
		expect(names(places)).toEqual(['Egypt', 'Unplaced', 'Ain Shams', 'Cairo', 'Nowhere']);
		expect(names(mapped)).toEqual(['Ain Shams', 'Cairo']);
		expect(names(wider)).toEqual(['Egypt', 'Unplaced', 'Nowhere']);
	});
});

describe('exhibitionItinerary', () => {
	it('steps by decade through the drawn places and lists the rest', () => {
		const at = { lat: 30, lng: 31 };
		const cairo = entity({ type: 'place', name: 'Cairo', level: 'city', ...at });
		const paris = entity({ type: 'place', name: 'Paris', level: 'city', ...at });
		const sweden = entity({ type: 'place', name: 'Sweden', level: 'country', ...at });
		const show = (name: string, year: number | undefined, ...held: MemoirEntity[]) =>
			entity({
				type: 'exhibition',
				name,
				years: year === undefined ? undefined : [year],
				places: held.map((p) => p.id)
			});
		const { decades, everywhere } = exhibitionItinerary(
			[
				show('Paris 1956', 1956, paris),
				show('Cairo 1953', 1953, cairo),
				show('Cairo 1959', 1959, cairo),
				show('Stockholm 1968', 1968, sweden),
				show('Nowhere 1962', 1962),
				show('Undated', undefined, cairo)
			],
			[cairo, paris, sweden]
		);
		expect(decades.map((d) => d.decade)).toEqual([1950, 1960]);
		const [fifties, sixties] = decades;
		expect(names(fifties.exhibitions)).toEqual(['Cairo 1953', 'Paris 1956', 'Cairo 1959']);
		expect(fifties.stops.map((s) => [s.place.name, names(s.exhibitions)])).toEqual([
			['Cairo', ['Cairo 1953', 'Cairo 1959']],
			['Paris', ['Paris 1956']]
		]);
		expect(sixties.stops).toEqual([]);
		expect(sixties.unmapped.map((u) => [u.exhibition.name, names(u.places)])).toEqual([
			['Nowhere 1962', []],
			['Stockholm 1968', ['Sweden']]
		]);
		expect(names(everywhere)).toEqual(['Cairo', 'Paris']);
	});
});

describe('exhibitionTimeline', () => {
	it('groups by first year, puts undated ones apart and scales to whole decades', () => {
		const t = exhibitionTimeline([
			entity({ type: 'exhibition', name: 'B', years: [1964] }),
			entity({ type: 'exhibition', name: 'A', years: [1964, 1965] }),
			entity({ type: 'exhibition', name: 'C', years: [1971] }),
			entity({ type: 'exhibition', name: 'Z' }),
			entity({ type: 'exhibition', name: 'Y', years: [] })
		]);
		expect(t.years).toEqual([1964, 1971]);
		expect(t.byYear.map(({ year, items }) => [year, names(items)])).toEqual([
			[1964, ['A', 'B']],
			[1971, ['C']]
		]);
		expect(names(t.dated)).toEqual(['B', 'A', 'C']);
		expect(names(t.undated)).toEqual(['Y', 'Z']);
		expect(t.firstDecade).toBe(1960);
		expect(t.span).toBe(20);
		expect(t.decades).toEqual([1960, 1970, 1980]);
		expect(t.tallest).toBe(2);
	});

	it('closes the axis on the next decade when the last year ends one', () => {
		const t = exhibitionTimeline([entity({ type: 'exhibition', years: [1969] })]);
		expect([t.firstDecade, t.span, t.decades]).toEqual([1960, 10, [1960, 1970]]);
	});

	it('copes with no dated exhibitions', () => {
		const t = exhibitionTimeline([entity({ type: 'exhibition' })]);
		expect([t.years, t.decades, t.tallest]).toEqual([[], [], 0]);
	});
});

describe('people', () => {
	it('ranks by mentions, then name, and scales to the most named', () => {
		const { persons, mostNamed } = rankPeople([
			entity({ name: 'Bakr', mentions: 3 }),
			entity({ name: 'Adel', mentions: 3 }),
			entity({ name: 'Zaki', mentions: 8 })
		]);
		expect(names(persons)).toEqual(['Zaki', 'Adel', 'Bakr']);
		expect(mostNamed).toBe(8);
		expect(rankPeople([]).mostNamed).toBe(0);
	});

	it('pages twenty at a time', () => {
		expect([pageCount(99), pageCount(100), pageCount(101), pageCount(0)]).toEqual([5, 5, 6, 1]);
		expect([pageStart(1), pageStart(5)]).toEqual([0, 80]);
	});

	it('keeps only people with a profile record', () => {
		const profiled = profiledPeople([
			entity({ name: 'A', record: 'person:a' }),
			entity({ name: 'B', record: 'artwork:3' }),
			entity({ name: 'C' })
		]);
		expect(names(profiled)).toEqual(['A']);
	});
});

describe('linkedRecords', () => {
	const entry = (displayTitle: string) => ({ displayTitle, name: displayTitle }) as Entry;
	const entries = new Map<string, Entry>([
		['artwork:1', entry('Mermaid')],
		['artwork:2', entry('Atfih')],
		['residence:1', entry('Studio')]
	]);

	it('gathers every name per record, sums mentions and drops unknown records', () => {
		const records = linkedRecords(
			[
				entity({ type: 'artwork', name: 'The mermaid', record: 'artwork:1', mentions: 2 }),
				entity({ type: 'artwork', name: 'Atfih statue', record: 'artwork:2', mentions: 3 }),
				entity({ type: 'organisation', name: 'Missing', record: 'artwork:9', mentions: 50 }),
				entity({ type: 'place', name: 'Studio', record: 'residence:1', mentions: 3 }),
				entity({ type: 'place', name: 'Mermaid fountain', record: 'artwork:1', mentions: 1 }),
				entity({ type: 'place', name: 'No record', mentions: 40 })
			],
			(key) => entries.get(key)
		);
		expect(records.map((r) => [r.key, names(r.names), r.mentions])).toEqual([
			['artwork:2', ['Atfih statue'], 3],
			['artwork:1', ['The mermaid', 'Mermaid fountain'], 3],
			['residence:1', ['Studio'], 3]
		]);
		expect(records[0].entry).toBe(entries.get('artwork:2'));
	});
});

describe('unrecordedWorks', () => {
	const entries = new Map<string, Entry>([['artwork:1', { name: 'Mermaid' } as Entry]]);

	it('keeps works without a known record, dated first, then by mentions', () => {
		const works = unrecordedWorks(
			[
				entity({ type: 'artwork', name: 'Recorded', record: 'artwork:1' }),
				entity({ type: 'artwork', name: 'Undated, once' }),
				entity({ type: 'artwork', name: 'Undated, twice', mentions: 2 }),
				entity({ type: 'artwork', name: 'Late', years: [1972] }),
				entity({ type: 'artwork', name: 'Early', years: [1953, 1968] }),
				entity({ type: 'artwork', name: 'Unknown record', record: 'artwork:9' }),
				entity({ type: 'place', name: 'A place' })
			],
			(key) => entries.get(key)
		);
		expect(names(works)).toEqual([
			'Early',
			'Late',
			'Undated, twice',
			'Undated, once',
			'Unknown record'
		]);
	});

	it('with the linked works, accounts for every work the book names', () => {
		const linked = ofType('artwork').filter((e) => e.record && entryByKey(e.record));
		expect(unrecordedWorks(memoirEntities, entryByKey).length + linked.length).toBe(
			memoirCounts.artwork
		);
	});
});

describe('the extracted data', () => {
	it('has the counts the page states', () => {
		expect(ofType('person')).toHaveLength(memoirCounts.person);
		expect(ofType('place')).toHaveLength(memoirCounts.place);
		const { mapped, wider } = splitPlaces(ofType('place'));
		expect(mapped.length + wider.length).toBe(memoirCounts.place);
		expect(mapped.every((p) => p.lat !== undefined && p.lng !== undefined)).toBe(true);
		expect(mapped.length).toBeGreaterThan(0);
	});

	it('dates its exhibitions within a plausible span', () => {
		const t = exhibitionTimeline(ofType('exhibition'));
		expect(t.years[0]).toBeGreaterThanOrEqual(1930);
		expect(t.years.at(-1)).toBeLessThanOrEqual(2000);
		expect(t.byYear.reduce((sum, y) => sum + y.items.length, 0)).toBe(t.dated.length);
	});

	it('holds its exhibitions in published places, every dated one in one decade', () => {
		const places = new Set(ofType('place').map((p) => p.id));
		for (const e of ofType('exhibition'))
			for (const id of e.places ?? []) expect(places).toContain(id);
		const { decades } = exhibitionItinerary(ofType('exhibition'), ofType('place'));
		const dated = ofType('exhibition').filter((e) => e.years?.length);
		expect(decades.reduce((sum, d) => sum + d.exhibitions.length, 0)).toBe(dated.length);
		expect(decades.some((d) => d.stops.length)).toBe(true);
	});

	it('links only to records that exist on the site', () => {
		const records = linkedRecords(
			ofType('artwork').concat(ofType('organisation'), ofType('place')),
			entryByKey
		);
		expect(records.length).toBeGreaterThan(0);
		for (const record of records) expect(entryByKey(record.key)).toBe(record.entry);
	});

	it('names only records and People profiles that exist', () => {
		// linkedRecords and profiledPeople drop unknown keys silently; a renamed
		// profile or removed record must fail here instead of vanishing from the page.
		const profiles = new Set(people.map((person) => person.slug));
		const broken = memoirEntities
			.filter((entity) => entity.record)
			.filter((entity) =>
				entity.record!.startsWith('person:')
					? !profiles.has(entity.record!.slice('person:'.length))
					: !entryByKey(entity.record!)
			)
			.map((entity) => `${entity.name} → ${entity.record}`);
		expect(broken).toEqual([]);
		expect(memoirEntities.some((entity) => entity.record?.startsWith('person:'))).toBe(true);
	});
});

describe('labels', () => {
	it('writes page and mention labels', () => {
		expect(pageLabel([7])).toBe('p. 7');
		expect(pageLabel([1, 2, 3, 4, 5, 6, 7])).toBe('pp. 1, 2, 3, 4, 5 and 2 more');
		expect(mentionLabel({ mentions: 1, pages: [] })).toBe('1 mention');
		expect(mentionLabel({ mentions: 2, pages: [3, 4] })).toBe('2 mentions · pp. 3, 4');
	});
});

describe('namedWith', () => {
	const passage = (p: string) => ({ p, marks: [] as [number, number][], missing: [] });
	const paragraph = (pages: number[]) => ({ section: 's01', pages, text: '' });
	const cairo = entity({ id: 'cairo', type: 'place', name: 'Cairo' });
	const rome = entity({ id: 'rome', type: 'place', name: 'Rome' });
	const zaki = entity({ id: 'zaki', type: 'person', name: 'Zaki', mentions: 9 });
	const amal = entity({ id: 'amal', type: 'person', name: 'Amal', mentions: 1 });
	const show = entity({ id: 'show', type: 'exhibition', name: 'Show' });
	const statue = entity({ id: 'statue', type: 'artwork', name: 'Statue' });
	const ministry = entity({ id: 'ministry', type: 'organisation', name: 'Ministry' });
	const passages = {
		paragraphs: {
			p0001: paragraph([3]),
			p0002: paragraph([4, 5]),
			p0003: paragraph([]),
			p0009: paragraph([9])
		},
		entities: {
			cairo: [passage('p0001'), passage('p0002'), passage('p0003')],
			rome: [passage('p0009')],
			zaki: [passage('p0002'), passage('p0009')],
			amal: [passage('p0001'), passage('p0002')],
			show: [passage('p0003')],
			statue: [passage('p0009')],
			ministry: [passage('p0001')]
		}
	};
	const all = [cairo, rome, zaki, amal, show, statue, ministry];

	it('lists people, exhibitions and works named in the same paragraphs, in reading order', () => {
		const found = namedWith('cairo', passages, all);
		// Amal is named with Cairo first (p0001), though Zaki is named more often overall.
		expect(found.person.map((c) => c.entity.name)).toEqual(['Amal', 'Zaki']);
		expect(found.person[0]).toMatchObject({
			pages: [3, 4, 5],
			passages: 2,
			paragraphAt: { 3: 'p0001', 4: 'p0002', 5: 'p0002' }
		});
		expect(found.person[1]).toMatchObject({ pages: [4, 5], passages: 1 });
		// A shared paragraph without a printed page still counts, and is opened under 0.
		expect(found.exhibition).toMatchObject([
			{ entity: show, pages: [], passages: 1, paragraphAt: { 0: 'p0003' } }
		]);
		// Rome's statue shares no paragraph with Cairo; places and organisations are not listed.
		expect(found.artwork).toEqual([]);
	});

	it('opens each page at the first paragraph naming both, not the first naming either', () => {
		const found = namedWith(
			'cairo',
			{
				paragraphs: {
					p0001: paragraph([7]),
					p0002: paragraph([7, 8]),
					p0003: paragraph([]),
					p0004: paragraph([8]),
					p0005: paragraph([])
				},
				entities: {
					cairo: [passage('p0002'), passage('p0004'), passage('p0005')],
					zaki: [
						passage('p0001'),
						passage('p0002'),
						passage('p0003'),
						passage('p0004'),
						passage('p0005')
					]
				}
			},
			all
		);
		expect(found.person).toMatchObject([
			{
				entity: zaki,
				pages: [7, 8],
				passages: 3,
				paragraphAt: { 7: 'p0002', 8: 'p0002', 0: 'p0005' }
			}
		]);
	});

	it('finds nothing for a name without passages', () => {
		expect(namedWith('nowhere', passages, all)).toEqual({
			person: [],
			exhibition: [],
			artwork: []
		});
	});

	it('agrees with the published passages', () => {
		const published = JSON.parse(
			readFileSync(new URL('./memoir-passages.json', import.meta.url), 'utf8')
		) as Parameters<typeof namedWith>[1];
		for (const place of ofType('place')) {
			const own = new Set((published.entities[place.id] ?? []).map((p) => p.p));
			for (const list of Object.values(namedWith(place.id, published, memoirEntities)))
				for (const { entity, pages, passages, paragraphAt } of list) {
					const label = `${place.name} / ${entity.name}`;
					const shared = published.entities[entity.id].filter((p) => own.has(p.p));
					expect(new Set(shared.map((p) => p.p)).size, label).toBe(passages);
					// Every page button opens the first shared paragraph printed on that page.
					for (const page of pages) {
						const first = shared.find((p) => published.paragraphs[p.p].pages.includes(page));
						expect(paragraphAt[page], `${label}, p. ${page}`).toBe(first?.p);
					}
					const unpaged = shared.find((p) => !published.paragraphs[p.p].pages.length);
					expect(paragraphAt[0], label).toBe(unpaged?.p);
				}
		}
	});
});
