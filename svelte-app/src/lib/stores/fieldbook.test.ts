import { describe, expect, it, vi } from 'vitest';
import { entries } from '#lib/data/entries.js';
import { entryKey, entryTitle } from '#lib/utils/collection.js';
import { fieldbookState } from './fieldbook.svelte';

const [a, b, c] = entries;
const setup = (stored: string[] = []) => {
	const save = vi.fn();
	const fieldbook = fieldbookState(save);
	fieldbook.restore(stored);
	return { fieldbook, save };
};

describe('adding', () => {
	it('names a single entry and counts several', () => {
		const { fieldbook, save } = setup();
		fieldbook.add([a]);
		expect(fieldbook.notice?.text).toBe(`“${entryTitle(a)}” added to your fieldbook.`);
		fieldbook.add([b, c]);
		expect(fieldbook.notice?.text).toBe('2 entries added to your fieldbook.');
		expect(save).toHaveBeenLastCalledWith([a, b, c].map(entryKey));
	});
	it('counts only what was not there yet, and never adds twice', () => {
		const { fieldbook } = setup([entryKey(b)]);
		fieldbook.add([a, b, c]);
		expect(fieldbook.notice?.text).toBe('2 entries added to your fieldbook; 1 already there.');
		expect(fieldbook.keys).toEqual([b, a, c].map(entryKey));
	});
	it('says so when there is nothing to add, and offers no undo', () => {
		const { fieldbook, save } = setup([a, b].map(entryKey));
		fieldbook.add([a, b]);
		expect(fieldbook.notice).toEqual({ text: 'All 2 entries are already in your fieldbook.' });
		expect(save).not.toHaveBeenCalled();
	});
	it('animates the count for additions, not for removals or a restored selection', () => {
		const { fieldbook } = setup([entryKey(a)]);
		expect(fieldbook.pulse).toBe(0);
		fieldbook.toggle(b);
		expect(fieldbook.pulse).toBe(1);
		fieldbook.toggle(b);
		expect(fieldbook.pulse).toBe(1);
	});
});

describe('removing', () => {
	it('can say what else it did, and be undone in the same order', () => {
		const stored = [a, b, c].map(entryKey);
		const { fieldbook, save } = setup(stored);
		fieldbook.remove([b], 'Its saved album was deleted.');
		expect(fieldbook.notice?.text).toBe(
			`“${entryTitle(b)}” removed from your fieldbook. Its saved album was deleted.`
		);
		expect(fieldbook.has(b)).toBe(false);
		fieldbook.notice!.undo!();
		expect(fieldbook.keys).toEqual(stored);
		expect(fieldbook.notice).toBeUndefined();
		expect(save).toHaveBeenLastCalledWith(stored);
	});
});
