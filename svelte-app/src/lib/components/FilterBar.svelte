<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { FunnelX, PanelLeftOpen, SlidersHorizontal } from '@lucide/svelte';
	import { peopleGroups } from '#lib/data/people/_groups.js';
	import type { CollectionFilters } from '#lib/utils/collection-filter.js';
	import { writeFilters } from '#lib/utils/url-facets.js';
	import { countries } from '#lib/data/countries.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { popoverDismissal } from '#lib/utils/dismiss.js';
	import ArtworkSearch from './ArtworkSearch.svelte';
	const store = getBrowseStore();
	// Routes whose content the facets narrow. Elsewhere a facet would only
	// rewrite the URL and then leak into the entry links the store builds.
	const FACET_ROUTES = new Set([
		'/',
		'/collection',
		'/missing',
		'/artworks/[slug]',
		'/residences/[slug]',
		'/people',
		'/people/[slug]'
	]);
	const facets = $derived(!page.error && FACET_ROUTES.has(page.route.id ?? ''));
	// Phones fold the facets behind a Filters button; on wider screens the
	// panel is always inline and this state is ignored.
	let facetsOpen = $state(false);
	let toggle = $state<HTMLButtonElement>();
	let panel = $state<HTMLDivElement>();
	const dismissal = popoverDismissal({
		isOpen: () => facetsOpen,
		close: () => (facetsOpen = false),
		inside: () => [panel, toggle],
		returnFocus: () => toggle
	});
	const active = $derived(
		store.peopleView
			? Number(!!store.filters.group) + Number(!!store.filters.place)
			: Number(!!store.filters.country) +
					Number(store.filters.status !== 'all') +
					Number(store.filters.type !== 'all')
	);
	$effect(() => {
		void page.url.pathname;
		facetsOpen = false;
	});
	function collectionFacet(patch: Partial<CollectionFilters>) {
		if (
			store.view !== 'map' &&
			(page.route.id === '/artworks/[slug]' || page.route.id === '/residences/[slug]')
		) {
			const params = writeFilters(new SvelteURLSearchParams(), { ...store.filters, ...patch });
			if (store.mode !== 'entries') params.set('mode', store.mode);
			void goto(resolve('/collection') + (params.size ? `?${params}` : ''));
		} else store.setFilters(patch);
	}
	function changeType(type: CollectionFilters['type']) {
		if (type === 'person') void goto(store.peopleHref({ group: '', place: '' }));
		else if (store.peopleView) {
			// Straight to the collection: setting the filters on /people first
			// would add a navigation of its own.
			const params = new SvelteURLSearchParams();
			if (type !== 'all') params.set('type', type);
			if (store.filters.query) params.set('q', store.filters.query);
			void goto(resolve('/collection') + (params.size ? `?${params}` : ''));
		} else collectionFacet({ type, group: '', place: '' });
	}
	function peopleFacet(patch: Partial<CollectionFilters>) {
		if (page.route.id === '/people') store.setFilters(patch);
		else void goto(store.peopleHref(patch));
	}
</script>

<!-- One menu; its first option names it and means no choice. -->
{#snippet facet(
	label: string,
	value: string,
	options: (readonly [value: string, label: string])[],
	choose: (value: string) => void,
	disabled = false
)}
	<label>
		<span class="sr-only">{label}</span><select
			aria-label={label}
			disabled={!store.ready || disabled}
			{value}
			onchange={(event) => choose(event.currentTarget.value)}
		>
			{#each options as [id, text] (id)}<option value={id}>{text}</option>{/each}
		</select>
	</label>
{/snippet}

<svelte:window onkeydowncapture={dismissal.onkeydown} onclick={dismissal.onclick} />

<div
	class="filters"
	role="search"
	aria-label={facets ? 'Filter the collection' : 'Search the collection'}
>
	<ArtworkSearch />
	{#if store.view === 'map'}<button
			disabled={!store.ready}
			class="clear browse"
			onclick={() => (store.browseOpen = !store.browseOpen)}
			aria-label="Browse entries"
			aria-expanded={store.browseOpen}
		>
			<PanelLeftOpen size={18} aria-hidden="true" /><span class="button-text">Browse</span>
		</button>{/if}
	{#if facets}
		<button
			bind:this={toggle}
			class="facets-toggle"
			class:open={facetsOpen}
			disabled={!store.ready}
			aria-expanded={facetsOpen}
			aria-controls="facet-panel"
			onclick={() => (facetsOpen = !facetsOpen)}
		>
			<SlidersHorizontal size={17} aria-hidden="true" />Filters{#if active}<span
					class="active-count"
					aria-hidden="true"
				>
					{active}
				</span><span class="sr-only">, {active} active</span>{/if}
		</button>
		<div class="facet-controls" class:open={facetsOpen} id="facet-panel" bind:this={panel}>
			{#if store.peopleView}
				{@render facet(
					'Group',
					store.filters.group ?? '',
					[['', 'Group'], ...peopleGroups.map((group) => [group.id, group.name] as const)],
					(group) => peopleFacet({ group })
				)}
				{@render facet(
					'Place mentioned',
					store.filters.place ?? '',
					[['', 'Place'], ...(page.data.peoplePlaces ?? []).map((p: string) => [p, p] as const)],
					(place) => peopleFacet({ place })
				)}
			{:else}
				{@render facet(
					'Country',
					store.filters.country,
					[['', 'Country'], ...countries.map(({ name }) => [name, name] as const)],
					(country) => collectionFacet({ country })
				)}
				{@render facet(
					'Status',
					store.filters.status,
					[
						['all', 'Status'],
						['located', 'Located'],
						['search', 'To be found']
					],
					(status) => collectionFacet({ status: status as CollectionFilters['status'] }),
					page.route.id === '/missing'
				)}
			{/if}
			{@render facet(
				'Entry type',
				store.filters.type,
				[
					['all', 'Type'],
					['artwork', 'Artworks / sites'],
					['residence', 'Residences'],
					['person', 'People']
				],
				(type) => changeType(type as CollectionFilters['type'])
			)}
			<button
				disabled={!store.ready}
				aria-disabled={!(active || store.filters.query)}
				class="clear"
				onclick={() => store.resetFilters()}
				aria-label="Clear all filters"
			>
				<FunnelX size={18} aria-hidden="true" /><span class="button-text">Clear</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.filters {
		position: fixed;
		top: var(--header-height);
		left: 0;
		right: 0;
		z-index: var(--z-filter);
		height: var(--filter-height);
		background: var(--color-surface-warm);
		border-bottom: 1px solid var(--color-filter-border);
		display: flex;
		align-items: center;
		padding: 0 var(--space-7);
		gap: var(--space-3);
	}
	.facet-controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		flex: 1;
	}
	label {
		min-width: 0;
		flex: 1;
	}
	select {
		width: 100%;
		min-height: 44px;
		padding: var(--space-2);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-size: var(--text-sm);
		text-overflow: ellipsis;
	}
	.clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1-5);
		min-width: 44px;
		min-height: 44px;
		padding: var(--space-2);
		border: 0;
		background: transparent;
		color: var(--color-primary-text);
		font: inherit;
		cursor: pointer;
	}
	/* Kept focusable: a button that disabled itself on use would drop the focus. */
	.clear[aria-disabled='true'] {
		color: var(--color-text-muted);
		opacity: 0.55;
		cursor: default;
	}
	.facets-toggle {
		display: none;
	}
	@media (max-width: 768px) {
		.filters {
			padding: 0 var(--space-3);
			gap: var(--space-1-5);
		}
		.browse .button-text {
			display: none;
		}
		.facets-toggle {
			display: inline-flex;
			align-items: center;
			gap: var(--space-1-5);
			flex-shrink: 0;
			min-height: 44px;
			padding: 0 var(--space-3);
			border: 1px solid var(--color-border);
			border-radius: var(--radius-sm);
			background: var(--color-surface);
			color: var(--color-primary-text);
			font: inherit;
			font-size: var(--text-sm);
			font-weight: var(--weight-medium);
			cursor: pointer;
			transition:
				border-color var(--duration-fast) var(--ease-out),
				background-color var(--duration-fast) var(--ease-out);
		}
		.facets-toggle.open {
			border-color: var(--color-primary-text);
			background: var(--color-primary-light);
		}
		.active-count {
			display: inline-grid;
			place-items: center;
			min-width: 18px;
			height: 18px;
			padding: 0 5px;
			border-radius: var(--radius-pill);
			background: var(--color-primary-text);
			color: var(--color-surface);
			font-size: var(--text-xs);
			font-weight: var(--weight-bold);
			font-variant-numeric: tabular-nums;
			line-height: 1;
		}
		/* The facets drop below the bar as a two-column sheet over the page. */
		.facet-controls {
			display: none;
			position: absolute;
			top: 100%;
			left: 0;
			right: 0;
			grid-template-columns: 1fr 1fr;
			gap: var(--space-2);
			padding: var(--space-3);
			background: var(--color-surface-warm);
			border-bottom: 1px solid var(--color-filter-border);
			box-shadow: var(--shadow-md);
		}
		.facet-controls.open {
			display: grid;
		}
		.facet-controls .clear {
			border: 1px solid var(--color-border);
			border-radius: var(--radius-sm);
			background: var(--color-surface);
			font-size: var(--text-sm);
		}
	}
</style>
