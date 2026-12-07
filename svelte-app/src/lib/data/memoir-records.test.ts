import { describe, expect, it } from 'vitest';
import { memoirBook, memoirEntities } from './memoir';
import index from './memoir-records.json';
import { memoirNamesFor } from './memoir-records';

// The work's own names before those of the building or site it stands in.
const rank = (type: string) => (type === 'artwork' || type === 'person' ? 0 : 1);

// memoir-records.json is written by docs/autobiography/build_site_data.py beside
// memoir.json (and checked against a rebuild by test_pipeline.py). This test only
// reads both files: the record pages' small index must say what memoir.json says.
describe('memoir-records.json', () => {
	it('matches the record links in memoir.json', () => {
		const linked = memoirEntities.filter((entity) => entity.record);
		const indexed = Object.entries(index.records).flatMap(([record, names]) =>
			names.map((name) => ({ ...name, record }))
		);
		expect(
			indexed.map((name) => name.id).sort(),
			'Regenerate with: python build_site_data.py (in docs/autobiography)'
		).toEqual(linked.map((entity) => entity.id).sort());
		for (const name of indexed) {
			const entity = linked.find((candidate) => candidate.id === name.id)!;
			const { id, type, name: english, nameAr, mentions, pages, record } = entity;
			expect(name).toEqual({ id, type, name: english, nameAr, mentions, pages, record });
		}
		expect(index.book).toEqual({
			title: memoirBook.title,
			year: memoirBook.year,
			doi: memoirBook.doi
		});
	});

	it('lists a work’s own names before its site’s, most mentioned first', () => {
		for (const key of Object.keys(index.records)) {
			const names = memoirNamesFor(key);
			const ranks = names.map((name) => rank(name.type));
			expect(ranks, key).toEqual([...ranks].sort());
			for (let i = 1; i < names.length; i++)
				if (ranks[i] === ranks[i - 1])
					expect(names[i - 1].mentions, key).toBeGreaterThanOrEqual(names[i].mentions);
		}
		expect(memoirNamesFor('artwork:-1')).toEqual([]);
	});
});
