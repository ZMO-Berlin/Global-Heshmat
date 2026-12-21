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
export function createFieldbook() {
	let keys = $state<string[]>([]);
	let storageMessage = $state('');
	// Counts additions made on this page (not restores), so the nav badge can
	// acknowledge an addition without animating on every page load.
	let pulse = $state(0);
	let notice = $state.raw<FieldbookNotice>();
	onMount(() => {
		function restore() {
			try {
				const stored = parseFieldbookKeys(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
				if (stored) keys = stored;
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
	function persist() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
		} catch {
			storageMessage = 'This browser could not save your selection between visits.';
		}
	}
	/** Replace the selection and say so, with the way back. */
	function change(next: string[], text: string) {
		const before = keys;
		if (next.length > before.length) pulse++;
		keys = next;
		persist();
		notice = {
			text,
			undo: () => {
				keys = before;
				notice = undefined;
				persist();
			}
		};
	}
	const store = {
		get keys() {
			return keys;
		},
		get storageMessage() {
			return storageMessage;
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
		has(item: Entry) {
			return keys.includes(entryKey(item));
		},
		toggle(item: Entry) {
			if (keys.includes(entryKey(item))) store.remove([item]);
			else store.add([item]);
		},
		/** Add the entries that are not in the selection yet. */
		add(items: readonly Entry[]) {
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
		},
		remove(items: readonly Entry[], detail = '') {
			const gone: string[] = items.map(entryKey);
			change(
				keys.filter((key) => !gone.includes(key)),
				`${named(items)} removed from your fieldbook.${detail && ` ${detail}`}`
			);
		}
	};
	setContext(CONTEXT, store);
	return store;
}
export function getFieldbook(): ReturnType<typeof createFieldbook> {
	return getContext(CONTEXT);
}
