<script lang="ts">
	import { goto } from '$app/navigation';
	import { Search } from '@lucide/svelte';
	import { artworks } from '#lib/data/artworks.js';
	import { residences } from '#lib/data/residences.js';
	import { lazyPeople } from '#lib/data/people-lazy.svelte.js';
	import type { Person } from '#lib/data/types.js';
	import { filterPeople } from '#lib/utils/people.js';
	import { filterArtworks, filterResidences } from '#lib/utils/collection-filter.js';
	import { entryKey, entryTitle, type Entry } from '#lib/utils/collection.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { popoverDismissal } from '#lib/utils/dismiss.js';
	const store = getBrowseStore();
	const searchId = $props.id();
	let searchOpen = $state(false);
	let activeIndex = $state(-1);
	let wrapper = $state<HTMLDivElement>();
	let input = $state<HTMLInputElement>();
	let returning = false;
	const dismissal = popoverDismissal({
		isOpen: () => searchOpen,
		close: () => (searchOpen = false),
		inside: () => [wrapper]
	});
	const all = $derived([
		...filterArtworks(artworks, store.filters),
		...filterResidences(residences, store.filters),
		...(lazyPeople.current ? filterPeople(lazyPeople.current, store.filters) : [])
	]);
	// Profiles arrive with the first focus or query; until then, don't claim "no results".
	$effect(() => {
		if (store.filters.query.trim()) lazyPeople.load();
	});
	const matches = $derived(all.slice(0, 8));
	const open = $derived(searchOpen && store.filters.query.trim().length >= 2);
	function resultKey(item: Entry | Person) {
		return item.kind === 'person' ? `person:${item.slug}` : entryKey(item);
	}
	function select(item: Entry | Person) {
		searchOpen = false;
		activeIndex = -1;
		if (item.kind === 'person') void goto(store.personHref(item));
		else {
			store.returnKey = entryKey(item);
			void goto(store.entryHref(item));
		}
	}
	function close() {
		searchOpen = false;
		activeIndex = -1;
	}
	/** Escape from anywhere in the widget (the input or a result) closes only the results. */
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		event.preventDefault();
		event.stopPropagation();
		const fromResult = event.target !== input;
		close();
		if (fromResult) {
			// Focus returns to the input without reopening the results.
			returning = true;
			input?.focus();
			returning = false;
		}
	}
	function keys(event: KeyboardEvent) {
		if (!open || event.key === 'Escape') return;
		if (event.key === 'ArrowDown' && matches.length) {
			event.preventDefault();
			activeIndex = (activeIndex + 1) % matches.length;
		} else if (event.key === 'ArrowUp' && matches.length) {
			event.preventDefault();
			activeIndex = activeIndex <= 0 ? matches.length - 1 : activeIndex - 1;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (activeIndex >= 0 && matches[activeIndex]) select(matches[activeIndex]);
			else {
				searchOpen = false;
				void goto(store.searchHref());
			}
		}
	}
</script>

<!-- Escape is handled on the widget, so only an outside click closes the results here. -->
<svelte:window onclick={dismissal.onclick} />
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="search-wrapper"
	bind:this={wrapper}
	onkeydown={escape}
	onfocusout={(event) => {
		// Tabbing out of the widget closes the results; moving within it does not.
		const next = event.relatedTarget as Node | null;
		if (next && !wrapper?.contains(next)) close();
	}}
>
	<Search size={17} class="search-icon" aria-hidden="true" />
	<input
		bind:this={input}
		disabled={!store.ready}
		type="search"
		placeholder={store.peopleView ? 'Search people…' : 'Search works, places, people…'}
		aria-label="Search the collection"
		role="combobox"
		aria-expanded={open}
		aria-controls={open ? searchId : undefined}
		aria-autocomplete="list"
		aria-activedescendant={open && activeIndex >= 0 && matches[activeIndex]
			? `${searchId}-${activeIndex}`
			: undefined}
		value={store.filters.query}
		oninput={(event) => {
			store.setFilters({ query: event.currentTarget.value });
			searchOpen = true;
			activeIndex = -1;
		}}
		onfocus={() => {
			if (!returning) searchOpen = true;
			lazyPeople.load();
		}}
		onkeydown={keys}
	/>
	{#if open}
		<div class="search-popup">
			<div id={searchId} role="listbox" aria-label="Search results">
				{#each matches as item, index (resultKey(item))}<button
						role="option"
						id="{searchId}-{index}"
						aria-selected={index === activeIndex}
						class:active={index === activeIndex}
						onclick={() => select(item)}
					>
						<span dir="auto">{item.kind === 'person' ? item.name : entryTitle(item)}</span><small
							dir="auto"
						>
							{item.kind === 'person' ? 'People' : `${item.city}, ${item.country}`}
						</small>
					</button>{/each}
			</div>
			{#if !all.length}<p role="status">
					{lazyPeople.current
						? 'No entries found. Try clearing another filter.'
						: lazyPeople.failed
							? 'No works or places found. People could not be searched offline.'
							: 'Searching…'}
				</p>{:else}<a href={store.searchHref()} onclick={() => (searchOpen = false)}>
					View all {all.length} results
				</a>{/if}
		</div>
	{/if}
</div>

<style>
	.search-wrapper {
		position: relative;
		width: clamp(210px, 30vw, 380px);
		flex-shrink: 0;
	}
	input {
		width: 100%;
		min-height: 44px;
		padding: var(--space-2) var(--space-3) var(--space-2) 36px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		font: inherit;
		font-size: 16px;
		background: var(--color-surface);
		color: var(--color-text);
	}
	input::placeholder {
		color: var(--color-text-muted);
	}
	.search-wrapper :global(.search-icon) {
		position: absolute;
		left: 12px;
		top: 14px;
		color: var(--color-text-secondary);
		pointer-events: none;
	}
	.search-popup {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		max-height: 60vh;
		overflow: auto;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		box-shadow: var(--shadow-md);
		z-index: var(--z-search-results);
	}
	button {
		display: block;
		width: 100%;
		min-height: 44px;
		padding: var(--space-3);
		border: 0;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-text);
		text-align: start;
		font: inherit;
		cursor: pointer;
	}
	button:hover,
	button.active {
		background: var(--color-surface-warm);
	}
	small {
		display: block;
		color: var(--color-text-secondary);
		margin-top: var(--space-1);
	}
	.search-popup a,
	.search-popup p {
		display: block;
		padding: var(--space-3);
		color: var(--color-primary-text);
		font-size: var(--text-sm);
	}
	/* Phones: the search shares one row with Browse and Filters, taking what
	   they leave. */
	@media (max-width: 768px) {
		.search-wrapper {
			flex: 1;
			min-width: 0;
			width: auto;
		}
	}
</style>
