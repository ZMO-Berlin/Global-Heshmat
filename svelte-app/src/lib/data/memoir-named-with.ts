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
	/**
	 * The paragraph each page button opens: the first shared paragraph on that
	 * printed page, and under 0 the first shared one with no printed page.
	 */
	paragraphAt: Record<number, string>;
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
		const paragraphAt: Record<number, string> = {};
		for (const p of shared) {
			const printed = passages.paragraphs[p]?.pages ?? [];
			for (const page of printed.length ? printed : [0]) paragraphAt[page] ??= p;
		}
		const pages = Object.keys(paragraphAt)
			.map(Number)
			.filter((page) => page > 0)
			.sort((a, b) => a - b);
		result[entity.type as NamedWithType].push({
			entity,
			pages,
			passages: shared.length,
			paragraphAt,
			first: shared[0]
		});
	}
	const inOrder = (list: (CoMention & { first: string })[]) =>
		list
			.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0))
			.map(({ entity, pages, passages, paragraphAt }) => ({
				entity,
				pages,
				passages,
				paragraphAt
			}));
	return {
		person: inOrder(result.person),
		exhibition: inOrder(result.exhibition),
		artwork: inOrder(result.artwork)
	};
}
