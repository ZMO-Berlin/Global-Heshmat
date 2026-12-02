// The Memoir map's cross-filter: who and what the book names in the same
// paragraphs as a place. Apart from memoir-view.ts so that only the lazily
// loaded list (MemoirNamedWith.svelte) carries it.
import type { MemoirEntity } from './memoir.js';
import type { MemoirPassages, MemoirType } from './memoir-text.js';

/** A name found in the same paragraphs as another, and the printed pages of those paragraphs. */
export interface CoMention {
	entity: MemoirEntity;
	/** Printed pages of the shared paragraphs, in order (empty if none has one). */
	pages: number[];
	/** How many paragraphs name both. */
	passages: number;
}

/** What the cross-filter lists beside a place: who and what, not other places. */
export const NAMED_WITH_TYPES = ['person', 'exhibition', 'artwork'] as const satisfies MemoirType[];
export type NamedWithType = (typeof NAMED_WITH_TYPES)[number];

/**
 * The people, exhibitions and works named in the same paragraphs as `id`,
 * each type in the order the book first names them together (paragraph ids
 * sort in reading order), never by how often.
 */
export function namedWith(
	id: string,
	passages: Pick<MemoirPassages, 'paragraphs' | 'entities'>,
	entities: readonly MemoirEntity[]
): Record<NamedWithType, CoMention[]> {
	const own = new Set((passages.entities[id] ?? []).map((passage) => passage.p));
	const result: Record<NamedWithType, (CoMention & { first: string })[]> = {
		person: [],
		exhibition: [],
		artwork: []
	};
	for (const entity of entities) {
		if (entity.id === id || !(NAMED_WITH_TYPES as readonly string[]).includes(entity.type))
			continue;
		const shared = [
			...new Set((passages.entities[entity.id] ?? []).map((p) => p.p).filter((p) => own.has(p)))
		].sort();
		if (!shared.length) continue;
		const pages = [...new Set(shared.flatMap((p) => passages.paragraphs[p]?.pages ?? []))].sort(
			(a, b) => a - b
		);
		result[entity.type as NamedWithType].push({
			entity,
			pages,
			passages: shared.length,
			first: shared[0]
		});
	}
	const inOrder = (list: (CoMention & { first: string })[]) =>
		list
			.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0))
			.map(({ entity, pages, passages }) => ({ entity, pages, passages }));
	return {
		person: inOrder(result.person),
		exhibition: inOrder(result.exhibition),
		artwork: inOrder(result.artwork)
	};
}
