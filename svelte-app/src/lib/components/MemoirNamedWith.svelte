<script lang="ts">
	import MemoirPages from './MemoirPages.svelte';
	import { memoirEntities, type MemoirEntity } from '#lib/data/memoir.js';
	import { loadPassages, type MemoirPassages, type OpenPassage } from '#lib/data/memoir-text.js';
	import { namedWith, NAMED_WITH_TYPES, type NamedWithType } from '#lib/data/memoir-named-with.js';
	import { countLabel } from '#lib/utils/text.js';

	// Who and what the book names in the same paragraphs as one place. The
	// passages file is fetched on the first choice only (it is not part of the
	// page), then reused.
	let {
		place,
		onopen,
		status = $bindable('')
	}: {
		place: MemoirEntity;
		/** A one-line summary for the page to announce. */
		status?: string;
		onopen: OpenPassage;
	} = $props();

	// About 200 KB, never mutated: no deep proxy.
	let passages = $state.raw<MemoirPassages>();
	let failed = $state(false);
	function load() {
		failed = false;
		loadPassages()
			.then((loaded) => (passages = loaded))
			.catch(() => (failed = true));
	}
	load();

	const found = $derived(passages && namedWith(place.id, passages, memoirEntities));
	const total = $derived(
		found ? NAMED_WITH_TYPES.reduce((sum, type) => sum + found[type].length, 0) : 0
	);
	$effect(() => {
		status = failed
			? 'The passages could not be loaded.'
			: !found
				? 'Loading the passages.'
				: `${countLabel(total, 'name')} in the same passages as ${place.name}.`;
	});
	const headings: Record<NamedWithType, string> = {
		person: 'People',
		exhibition: 'Exhibitions',
		artwork: 'Works'
	};
</script>

<div class="named-with">
	{#if failed}
		<p>
			The passages could not be loaded. Check the connection and <button
				type="button"
				class="inline"
				onclick={load}
			>
				try again
			</button>.
		</p>
	{:else if !found}
		<p>Loading the passages&hellip;</p>
	{:else if !total}
		<p>
			No person, exhibition or work is named in the same passages as <span dir="auto">
				{place.name}
			</span>.
		</p>
	{:else}
		<p class="named-total">
			{countLabel(total, 'name')} in the same passages as <strong dir="auto">{place.name}</strong>,
			in the order the book first names them together. The page numbers open those passages.
		</p>
		{#each NAMED_WITH_TYPES as type (type)}
			{#if found[type].length}
				<h5>{headings[type]} <span class="type-count">{found[type].length}</span></h5>
				<ul>
					<!-- Each button opens the shared paragraph, not the name's first on that page. -->
					{#each found[type] as { entity, pages, paragraphAt } (entity.id)}<li>
							<span class="name" dir="auto">{entity.name}</span>
							<MemoirPages
								entity={{ ...entity, pages }}
								shown={6}
								unpaged={pages.length > 0 && 0 in paragraphAt}
								onopen={(_, page, opener) => onopen(entity, page, opener, paragraphAt[page])}
							/>
						</li>{/each}
				</ul>
			{/if}
		{/each}
	{/if}
</div>

<style>
	.named-with {
		margin-top: var(--space-3);
	}
	.named-total {
		max-width: 70ch;
	}
	h5 {
		margin: var(--space-4) 0 var(--space-2);
		font: var(--weight-semibold) var(--text-sm) var(--font-body);
		color: var(--color-text);
	}
	.type-count {
		margin-left: var(--space-1);
		color: var(--color-text-muted);
		font-weight: var(--weight-medium);
		font-variant-numeric: tabular-nums;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: var(--space-1) var(--space-5);
		list-style: none;
		padding: 0;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		padding-block: var(--space-1-5);
		border-bottom: 1px solid var(--color-border-light);
		font-size: var(--text-sm);
	}
	.name {
		font-weight: var(--weight-medium);
	}
	.inline {
		min-height: 0;
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-primary-text);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
