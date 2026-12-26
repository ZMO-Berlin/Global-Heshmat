import { getContext, setContext, onMount } from 'svelte';
import { entryKey, entryTitle, type Entry } from '#lib/utils/collection.js';
import { countLabel } from '#lib/utils/text.js';
import { parseFieldbookKeys } from '#lib/utils/fieldbook-keys.js';
const CONTEXT = Symbol('fieldbook');
const STORAGE_KEY = 'global-heshmat-fieldbook-v1';
/** What the last action did, shown and announced by FieldbookNotice.svelte. */
export interface FieldbookNotice {
	text: string;
	/** Puts the selection back as it was before the action. */
	undo?: () => void;
}
/** "“Metro Station Ain Shams”" for one entry, "14 entries" for more. */
const named = (items: readonly Entry[]) =>
	items.length === 1 ? `“${entryTitle(items[0])}”` : countLabel(items.length, 'entry', 'entries');
/** The selection and what can be done with it. `save` stores each new selection. */
export function fieldbookState(save: (keys: string[]) => void, validKeys?: ReadonlySet<string>) {
	let keys = $state<string[]>([]);
	// Counts additions made on this page (not restores), so the nav badge can
	// acknowledge an addition without animating on every page load.
	let pulse = $state(0);
	let notice = $state.raw<FieldbookNotice>();
	/** Replace the selection and say so, with the way back. */
	function change(next: string[], text: string) {
		const before = keys;
		if (next.length > before.length) pulse++;
		keys = next;
		save(next);
		notice = {
			text,
			undo: () => {
				keys = before;
				notice = undefined;
				save(before);
			}
		};
	}
	/** Add the entries that are not in the selection yet. */
	function add(items: readonly Entry[]) {
		const added = items.filter((item) => !keys.includes(entryKey(item)));
		const rest = items.length - added.length;
		if (!added.length) {
			notice = {
				text:
					items.length === 1
						? `${named(items)} is already in your fieldbook.`
						: `All ${named(items)} are already in your fieldbook.`
			};
			return;
		}
		change(
			[...keys, ...added.map(entryKey)],
			`${named(added)} added to your fieldbook${rest ? `; ${rest} already there` : ''}.`
		);
	}
	/** Remove entries; `detail` says what else that did. */
	function remove(items: readonly Entry[], detail = '') {
		const gone: string[] = items.map(entryKey);
		change(
			keys.filter((key) => !gone.includes(key)),
			`${named(items)} removed from your fieldbook.${detail && ` ${detail}`}`
		);
	}
	/** Remove every key in the fieldbook, reporting the visible entries removed. */
	function clear(items: readonly Entry[], detail = '') {
		change([], `${named(items)} removed from your fieldbook.${detail && ` ${detail}`}`);
	}
	return {
		get keys() {
			return keys;
		},
		get pulse() {
			return pulse;
		},
		get notice() {
			return notice;
		},
		dismissNotice() {
			notice = undefined;
		},
		/** Take over a selection from storage, dropping unknown or duplicate keys. Returns true when pruned. */
		restore(stored: string[]): boolean {
			const pruned = stored.filter(
				(key, index) => stored.indexOf(key) === index && (!validKeys || validKeys.has(key))
			);
			keys = pruned;
			return pruned.length !== stored.length;
		},
		has: (item: Entry) => keys.includes(entryKey(item)),
		toggle(item: Entry) {
			if (keys.includes(entryKey(item))) remove([item]);
			else add([item]);
		},
		add,
		remove,
		clear
	};
}

export function createFieldbook(validKeys?: ReadonlySet<string>) {
	let storageMessage = $state('');
	const persist = (keys: string[]) => {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
		} catch {
			storageMessage = 'This browser could not save your selection between visits.';
		}
	};
	const selection = fieldbookState(persist, validKeys);
	onMount(() => {
		function restore() {
			try {
				const stored = parseFieldbookKeys(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
				if (stored && selection.restore(stored)) persist(selection.keys);
			} catch {
				storageMessage =
					'Selections are available for this visit; this browser could not restore saved selections.';
			}
		}
		restore();
		const changed = (event: StorageEvent) => {
			if (event.key === STORAGE_KEY) restore();
		};
		window.addEventListener('storage', changed);
		return () => window.removeEventListener('storage', changed);
	});
	const store = Object.assign(selection, {
		/** Set when this browser cannot keep the selection between visits. */
		storageMessage: () => storageMessage
	});
	setContext(CONTEXT, store);
	return store;
}
export function getFieldbook(): ReturnType<typeof createFieldbook> {
	return getContext(CONTEXT);
}
