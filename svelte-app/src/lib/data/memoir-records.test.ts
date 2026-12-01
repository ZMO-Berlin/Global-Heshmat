import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { memoirBook, memoirEntities } from './memoir';
import index from './memoir-records.json';
import { memoirNamesFor } from './memoir-records';

const FILE = fileURLToPath(new URL('./memoir-records.json', import.meta.url));

// The work's own names before those of the building or site it stands in.
const rank = (type: string) => (type === 'artwork' || type === 'person' ? 0 : 1);

function derive() {
	const records: Record<string, object[]> = {};
	const linked = memoirEntities
		.filter((entity) => entity.record)
		.sort(
			(a, b) =>
				rank(a.type) - rank(b.type) || b.mentions - a.mentions || a.name.localeCompare(b.name, 'en')
		);
	for (const { id, type, name, nameAr, mentions, pages, record } of linked)
		(records[record!] ??= []).push({ id, type, name, nameAr, mentions, pages });
	return {
		book: { title: memoirBook.title, year: memoirBook.year, doi: memoirBook.doi },
		records: Object.fromEntries(
			Object.entries(records).sort(([a], [b]) => a.localeCompare(b, 'en'))
		)
	};
}

describe('memoir-records.json', () => {
	it('matches the record links in memoir.json', async () => {
		const expected = derive();
		if (process.env.UPDATE_MEMOIR_RECORDS) {
			const options = { ...(await resolveConfig(FILE)), filepath: FILE };
			writeFileSync(FILE, await format(JSON.stringify(expected), options));
			return;
		}
		expect(
			index,
			'Regenerate with: UPDATE_MEMOIR_RECORDS=1 npx vitest run src/lib/data/memoir-records.test.ts'
		).toEqual(expected);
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
