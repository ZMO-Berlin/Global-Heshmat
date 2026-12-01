// Which trails a record belongs to, without the collection itself: record pages
// name their trails from this, while trails.ts builds the full sequences.
import { trailThemes } from './trail-themes';
import type { Entry } from '#lib/utils/collection.js';

/** Place trails: the records of one place, in the collection's order. */
export const placeTrailDefinitions = [
	{
		id: 'selb',
		title: 'Heshmat in Selb',
		introduction:
			'Read the collection’s records of artworks and places of residence in Selb, Germany. The individual entries provide the documentary context.',
		includes: (item: Entry) => item.city === 'Selb'
	},
	{
		id: '10th-of-ramadan',
		title: '10th of Ramadan City',
		introduction:
			'Explore the records associated with 10th of Ramadan City, including The Dawn of Egypt and its recorded relocation in 2022.',
		includes: (item: Entry) => item.kind === 'artwork' && item.city === '10th of Ramadan City'
	}
] as const;

export interface TrailLink {
	id: string;
	title: string;
}

/** The trails a record is a stop on: thematic ones first, in display order, then place trails. */
export function trailsOf(item: Entry): TrailLink[] {
	return [
		...trailThemes.filter((theme) => item.trails?.some((id) => id === theme.id)),
		...placeTrailDefinitions.filter((place) => place.includes(item))
	].map(({ id, title }) => ({ id, title }));
}
