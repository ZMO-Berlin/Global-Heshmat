// What the Memoir page derives from the extracted names: pure functions over
// MemoirEntity lists, so they can be tested apart from the page.
import { MAPPED_LEVELS, type MemoirEntity } from './memoir.js';
import { entryTitle, type Entry } from '#lib/utils/collection.js';

export const PEOPLE_PER_PAGE = 20;

/** Most mentioned first, then by name. */
export const byMentions = (a: MemoirEntity, b: MemoirEntity) =>
	b.mentions - a.mentions || a.name.localeCompare(b.name);

/** Cities, districts, streets and sites go on the map; countries, regions and unlocated places are listed. */
export function splitPlaces(places: MemoirEntity[]) {
	const sorted = [...places].sort(byMentions);
	const mapped = sorted.filter(
		(p) => p.lat !== undefined && p.level !== undefined && MAPPED_LEVELS.has(p.level)
	);
	const onMap = new Set(mapped);
	return { places: sorted, mapped, wider: sorted.filter((p) => !onMap.has(p)) };
}

export interface ExhibitionYear {
	year: number;
	items: MemoirEntity[];
}

/**
 * Exhibitions grouped by their first year, the undated ones apart, with the
 * histogram's scale: whole decades on either side and the fullest year.
 */
export function exhibitionTimeline(exhibitions: MemoirEntity[]) {
	const byName = (a: MemoirEntity, b: MemoirEntity) => a.name.localeCompare(b.name);
	const dated = exhibitions.filter((e) => e.years?.length);
	const undated = exhibitions.filter((e) => !e.years?.length).sort(byName);
	const years = [...new Set(dated.map((e) => e.years![0]))].sort((a, b) => a - b);
	const byYear: ExhibitionYear[] = years.map((year) => ({
		year,
		items: dated.filter((e) => e.years![0] === year).sort(byName)
	}));
	const firstDecade = years.length ? Math.floor(years[0] / 10) * 10 : 0;
	const lastDecade = years.length ? Math.ceil((years.at(-1)! + 1) / 10) * 10 : 0;
	const span = lastDecade - firstDecade;
	return {
		dated,
		undated,
		years,
		byYear,
		firstDecade,
		span,
		tallest: Math.max(0, ...byYear.map((y) => y.items.length)),
		decades: years.length
			? Array.from({ length: span / 10 + 1 }, (_, i) => firstDecade + i * 10)
			: []
	};
}

/** A place on the itinerary map and the exhibitions held there in one decade, in date order. */
export interface ItineraryStop {
	place: MemoirEntity;
	exhibitions: MemoirEntity[];
}

export interface ItineraryDecade {
	decade: number;
	/** Every dated exhibition of the decade, in date order. */
	exhibitions: MemoirEntity[];
	/** Places drawn on the map, in the order the decade first reaches them. */
	stops: ItineraryStop[];
	/** Exhibitions of the decade with no drawn place: held in a country or region only, or unplaced. */
	unmapped: { exhibition: MemoirEntity; places: MemoirEntity[] }[];
}

/**
 * Dated exhibitions by decade of their first year, with the cities, districts
 * and sites they were held in. `everywhere` holds every drawn place of every
 * decade, so the map can keep one frame while it steps through them.
 */
export function exhibitionItinerary(exhibitions: MemoirEntity[], places: MemoirEntity[]) {
	const byId = new Map(places.map((place) => [place.id, place]));
	const drawn = (p: MemoirEntity) =>
		p.lat !== undefined &&
		p.lng !== undefined &&
		p.level !== undefined &&
		MAPPED_LEVELS.has(p.level);
	const dated = exhibitions
		.filter((e) => e.years?.length)
		.sort((a, b) => a.years![0] - b.years![0] || a.name.localeCompare(b.name));
	const decadeOf = (e: MemoirEntity) => Math.floor(e.years![0] / 10) * 10;
	const decades: ItineraryDecade[] = [...new Set(dated.map(decadeOf))].map((decade) => {
		const held = dated.filter((e) => decadeOf(e) === decade);
		const stops = new Map<string, ItineraryStop>();
		const unmapped: ItineraryDecade['unmapped'] = [];
		for (const exhibition of held) {
			const known = (exhibition.places ?? []).flatMap((id) => byId.get(id) ?? []);
			const onMap = known.filter(drawn);
			for (const place of onMap) {
				const stop = stops.get(place.id) ?? { place, exhibitions: [] };
				stop.exhibitions.push(exhibition);
				stops.set(place.id, stop);
			}
			if (!onMap.length) unmapped.push({ exhibition, places: known });
		}
		return { decade, exhibitions: held, stops: [...stops.values()], unmapped };
	});
	const everywhere = [
		...new Map(decades.flatMap((d) => d.stops.map((s) => [s.place.id, s.place]))).values()
	];
	return { decades, everywhere };
}

/** People ranked by how often the book names them, and the top count the tally bars scale to. */
export function rankPeople(persons: MemoirEntity[]) {
	const ranked = [...persons].sort(byMentions);
	return { persons: ranked, mostNamed: ranked[0]?.mentions ?? 0 };
}

export const pageCount = (total: number, perPage = PEOPLE_PER_PAGE) =>
	Math.max(1, Math.ceil(total / perPage));

/** Index of the first item on a 1-based page. */
export const pageStart = (page: number, perPage = PEOPLE_PER_PAGE) => (page - 1) * perPage;

/** Those whose record links to a profile on the People routes. */
export function profiledPeople(persons: MemoirEntity[]) {
	return persons.filter((p) => p.record?.startsWith('person:'));
}

export interface LinkedRecord {
	key: string;
	entry: Entry;
	/** The book's names for the record, in the order given. */
	names: MemoirEntity[];
	mentions: number;
}

/**
 * Collection records the book refers to, each with every name it uses for it,
 * most mentioned first. Names whose record `lookup` does not find are left out.
 */
export function linkedRecords(
	entities: MemoirEntity[],
	lookup: (key: string) => Entry | undefined
): LinkedRecord[] {
	const linked = entities.filter((e) => e.record && lookup(e.record));
	return [...new Set(linked.map((e) => e.record!))]
		.map((key) => {
			const names = linked.filter((e) => e.record === key);
			return {
				key,
				entry: lookup(key)!,
				names,
				mentions: names.reduce((sum, e) => sum + e.mentions, 0)
			};
		})
		.sort(
			(a, b) => b.mentions - a.mentions || entryTitle(a.entry).localeCompare(entryTitle(b.entry))
		);
}

/**
 * Works the book names that have no record in the collection: leads for the
 * search for missing works. Dated ones first, by their first year, then the
 * undated ones; each group most mentioned first, then by name.
 */
export function unrecordedWorks(
	entities: MemoirEntity[],
	lookup: (key: string) => Entry | undefined
): MemoirEntity[] {
	const first = (e: MemoirEntity) => e.years?.[0] ?? Infinity;
	return entities
		.filter((e) => e.type === 'artwork' && !(e.record && lookup(e.record)))
		.sort((a, b) => first(a) - first(b) || byMentions(a, b));
}
