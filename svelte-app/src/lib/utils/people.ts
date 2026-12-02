// Deliberately not '#lib/data/people.js': these helpers serve the layout-level
// search too, which must not pull every profile into each page's bundle
// (see '#lib/data/people-lazy.svelte.ts'). Groups and shared passages are small.
import { peopleGroups } from '#lib/data/people/_groups.js';
import { peopleContexts as rawContexts } from '#lib/data/people/_contexts.js';
import type { PeopleContext, Person } from '#lib/data/types.js';
import type { CollectionFilters } from './collection-filter';
import { normalizeSearchText } from './search';
import { typeset } from './typography';
import type { PeopleSort } from './url-facets';

const peopleContexts = typeset(rawContexts);

/** Site-relative canonical path of a profile page. */
export function personPath(slug: string): string {
	return `/people/${slug}/`;
}

const groupNames = new Map<string, string>(peopleGroups.map((group) => [group.id, group.name]));
export function groupName(id: string): string {
	return groupNames.get(id) ?? id;
}

/** The shared passages shown on (and searchable from) a profile. */
export function contextsFor(slug: string): PeopleContext[] {
	return peopleContexts.filter((context) => context.people.includes(slug));
}

const nameCollator = new Intl.Collator('en', { sensitivity: 'base' });
/** Name order; 'group' keeps source-document order (see groupPeople). */
export function sortPeople(items: readonly Person[], sort: PeopleSort): Person[] {
	if (sort === 'group') return [...items];
	// Sort the displayed names without guessing surnames for shared family profiles.
	const name = (person: Person) => person.name.replace(/^(?:(?:Dr|Prof)\.\s*)+/u, '');
	return [...items].sort(
		(a, b) => nameCollator.compare(name(a), name(b)) * (sort === 'name-desc' ? -1 : 1)
	);
}

/**
 * Profiles under their source-document groups, in document order. A profile
 * listed in two groups appears in both, as in the source (Shant Avetisyan).
 */
export function groupPeople(
	items: readonly Person[]
): { group: (typeof peopleGroups)[number]; members: Person[] }[] {
	return peopleGroups
		.map((group) => ({
			group,
			members: items.filter((person) => person.groups.some((id) => id === group.id))
		}))
		.filter((section) => section.members.length > 0);
}

const searchIndex = new WeakMap<Person, string>();
export function filterPeople(items: readonly Person[], filters: CollectionFilters): Person[] {
	if (!['all', 'person'].includes(filters.type) || filters.status !== 'all' || filters.country)
		return [];
	const words = normalizeSearchText(filters.query).split(/\s+/).filter(Boolean);
	return items.filter((person) => {
		if (filters.group && !person.groups.some((group) => group === filters.group)) return false;
		if (filters.place && !person.places.includes(filters.place)) return false;
		let text = searchIndex.get(person);
		if (text === undefined) {
			text = normalizeSearchText(
				[
					person.name,
					...person.paragraphs,
					...person.notes,
					...person.sources.map((source) => source.label),
					...person.places,
					...person.groups.map(groupName),
					...contextsFor(person.slug).flatMap((context) => context.paragraphs)
				].join(' ')
			);
			searchIndex.set(person, text);
		}
		return words.every((word) => text.includes(word));
	});
}

/**
 * A literal source excerpt, never a generated biography or summary. `text`
 * leaves out the ellipsis so the People list can make it a link to the profile.
 */
export function excerptParts(person: Person): { text: string; truncated: boolean } {
	const text = person.paragraphs.join(' ');
	if (text.length <= 210) return { text, truncated: false };
	// Drop punctuation left at the cut so "Netherlands." doesn't become "Netherlands.…".
	const cut = text.slice(0, text.lastIndexOf(' ', 210)).replace(/[\s.,;:–—-]+$/u, '');
	return { text: cut, truncated: true };
}

export function personExcerpt(person: Person): string {
	const { text, truncated } = excerptParts(person);
	return truncated ? text + '…' : text;
}

/**
 * The figures behind the People groups overview: profiles, the groups they
 * fall in, and how many of them name collection records (and how many links
 * that makes, a record named by two profiles counting twice).
 */
export function circleCounts(items: readonly Person[]) {
	const linked = items.filter((person) => person.relatedEntries.length > 0);
	return {
		profiles: items.length,
		groups: new Set(items.flatMap((person) => person.groups)).size,
		linkedProfiles: linked.length,
		links: linked.reduce((sum, person) => sum + person.relatedEntries.length, 0)
	};
}
