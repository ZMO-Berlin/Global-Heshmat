<script lang="ts">
	import { artworks } from '#lib/data/artworks.js';
	import { entryKey, entryTitle, STATUS_LABELS } from '#lib/utils/collection.js';
	import { glanceRows, glanceSummary } from '#lib/utils/collection-glance.js';
	import { countLabel } from '#lib/utils/text.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { ChevronDown } from '@lucide/svelte';
	import MarkerGlyph from './MarkerGlyph.svelte';

	// Every work, whatever the filters: an overview of the whole collection in
	// the map's own marker vocabulary. Residences are places, not works, and
	// stay out of it. The links carry no data-entry-key: returning from a record
	// focuses its card below, not its mark here.
	const store = getBrowseStore();
	const rows = glanceRows(artworks);
	const summary = glanceSummary(artworks);
	const captionId = $props.id();
	// On a phone the marks take a screen of their own, so there they open on
	// request; the summary line says the same in words. CSS folds them, so the
	// prerendered page does not jump.
	let open = $state(false);
</script>

<figure class="glance" aria-labelledby={captionId}>
	<figcaption id={captionId}>
		<span class="glance-title">The collection at a glance</span>
		<span class="glance-summary">{summary} One mark per work, by country.</span>
	</figcaption>
	<button
		class="glance-toggle"
		aria-expanded={open}
		aria-controls="{captionId}-marks"
		disabled={!store.ready}
		onclick={() => (open = !open)}
	>
		{open ? 'Hide' : 'Show'} the works by country
		<ChevronDown class="chevron" size={16} aria-hidden="true" />
	</button>
	<div class="glance-marks" class:open id="{captionId}-marks">
		<ul class="glance-key" aria-hidden="true">
			<li><MarkerGlyph kind="located" size={14} />{STATUS_LABELS.located}</li>
			<li><MarkerGlyph kind="search" size={14} />{STATUS_LABELS.search}</li>
		</ul>
		<dl class="glance-rows">
			{#each rows as row (row.country)}
				<div class="glance-row">
					<dt dir="auto">
						{row.country}<span class="row-count">{row.works.length}</span>
					</dt>
					<dd>
						<ul aria-label={`${row.country}: ${countLabel(row.works.length, 'work')}`}>
							{#each row.works as work (work.id)}<li>
									<a
										href={store.entryHref(work, { view: 'gallery' })}
										onclick={() => (store.returnKey = entryKey(work))}
										title="{entryTitle(work)} · {STATUS_LABELS[work.status]}"
									>
										<MarkerGlyph kind={work.status} size={14} /><span class="sr-only">
											{entryTitle(work)}, {STATUS_LABELS[work.status].toLowerCase()}
										</span>
									</a>
								</li>{/each}
						</ul>
					</dd>
				</div>
			{/each}
		</dl>
	</div>
</figure>

<style>
	.glance {
		margin: var(--space-6) 0 var(--space-7);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
	}
	.glance-title {
		font: var(--weight-semibold) var(--text-xl) var(--font-display);
		color: var(--color-ink);
	}
	.glance-summary {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
	.glance-key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin-top: var(--space-2);
		list-style: none;
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
	.glance-key li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
	}
	.glance-toggle {
		display: none;
	}
	.glance-rows {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-1) var(--space-4);
		margin-top: var(--space-3);
	}
	/* Each country is one row of the parent grid, so the labels share a column. */
	.glance-row {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: center;
	}
	dt {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text);
	}
	.row-count {
		color: var(--color-text-muted);
		font-variant-numeric: tabular-nums;
	}
	dd ul {
		display: flex;
		flex-wrap: wrap;
		list-style: none;
	}
	/* A 24px target per mark (WCAG 2.2 AA), the glyph centred in it. */
	dd a {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: var(--radius-xs);
	}
	dd a:hover {
		background: var(--color-accent-light);
	}
	@media (max-width: 600px) {
		.glance {
			margin-block: var(--space-4) var(--space-5);
			padding: var(--space-3) var(--space-4);
		}
		.glance-toggle {
			display: inline-flex;
			align-items: center;
			gap: var(--space-1-5);
			min-height: 44px;
			padding: 0;
			border: 0;
			background: none;
			color: var(--color-primary-text);
			font: inherit;
			font-size: var(--text-sm);
			font-weight: var(--weight-medium);
			cursor: pointer;
		}
		.glance-toggle :global(.chevron) {
			transition: transform var(--duration-fast) var(--ease-out);
		}
		.glance-toggle[aria-expanded='true'] :global(.chevron) {
			transform: rotate(180deg);
		}
		.glance-marks:not(.open) {
			display: none;
		}
		/* Without scripts nothing could unfold them. */
		@media (scripting: none) {
			.glance-toggle {
				display: none;
			}
			.glance-marks:not(.open) {
				display: block;
			}
		}
		.glance-rows {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
		.glance-row {
			grid-template-columns: minmax(0, 1fr);
			padding-block: var(--space-1);
		}
		dt {
			justify-content: flex-start;
		}
	}
</style>
