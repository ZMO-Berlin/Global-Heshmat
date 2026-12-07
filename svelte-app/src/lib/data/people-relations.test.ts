import { describe, expect, it } from 'vitest';
import { people } from './people';
import index from './people-relations.json';
import { relatedPeople } from './people-relations';

function derive() {
	const relations: Record<string, { slug: string; name: string }[]> = {};
	for (const person of people)
		for (const key of person.relatedEntries)
			(relations[key] ??= []).push({ slug: person.slug, name: person.name });
	return Object.fromEntries(Object.entries(relations).sort(([a], [b]) => a.localeCompare(b, 'en')));
}

describe('people-relations.json', () => {
	// Written by scripts/people-relations.mjs (npm run data:relations); this only reads it.
	it('matches the relatedEntries of the People profiles', () => {
		expect(index, 'Regenerate with: npm run data:relations').toEqual(derive());
	});

	it('lists an entry’s profiles in source-document order', () => {
		const [key] = Object.keys(index) as (keyof typeof index)[];
		expect(relatedPeople(key).map((person) => person.slug)).toEqual(
			people.filter((person) => person.relatedEntries.includes(key)).map((person) => person.slug)
		);
		expect(relatedPeople('artwork:-1')).toEqual([]);
	});
});
