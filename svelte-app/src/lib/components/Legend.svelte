<script module lang="ts">
	// The visitor's explicit choice, kept at module level because the layout
	// unmounts the legend whenever it leaves the map. Only ever set by a click,
	// so prerendering never shares it.
	let chosen: boolean | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { ChevronDown } from '@lucide/svelte';
	import MarkerGlyph from './MarkerGlyph.svelte';
	import { MARKER_SPECS } from '#lib/utils/marker-icons.js';

	// Collapsible so it can be folded away on a phone, where five rows plus the
	// footer eat most of an already short map. Open by default on larger
	// screens (the prerendered state), folded on phones once hydrated; the
	// visitor's own choice then sticks for the session.
	let open = $state(chosen ?? true);
	onMount(() => {
		if (chosen === null && matchMedia('(max-width: 600px), (max-height: 500px)').matches)
			open = false;
	});
	function toggle() {
		open = !open;
		chosen = open;
	}
	const titleId = $props.id();
</script>

<aside class="legend" class:collapsed={!open} aria-labelledby={titleId}>
	<!-- An <h2>: the legend sits directly under the site's <h1>, so a lower level
	     would skip one. The heading holds the disclosure button, not the reverse:
	     a heading inside a button loses its role. -->
	<h2>
		<button id={titleId} class="legend-toggle" aria-expanded={open} onclick={toggle}>
			Legend
			<ChevronDown class="legend-chevron" size={15} strokeWidth={2.5} aria-hidden="true" />
		</button>
	</h2>
	{#if open}
		<div class="legend-items">
			<!-- Swatches come from MARKER_SPECS (marker-icons.ts), the same source
			     the map draws from, so the legend cannot describe a shape the map
			     isn't using. -->
			<div class="legend-item">
				<MarkerGlyph kind="located" />
				{MARKER_SPECS.located.label}
			</div>
			<div class="legend-item">
				<MarkerGlyph kind="search" />
				{MARKER_SPECS.search.label}
			</div>
			<div class="legend-item">
				<MarkerGlyph kind="residence" />
				Places of residence
			</div>
			<div class="legend-item">
				<MarkerGlyph kind="former" />
				{MARKER_SPECS.former.label}
			</div>
			<div class="legend-item">
				<span class="legend-cluster" aria-hidden="true">3</span>
				Several entries
			</div>
			<div class="legend-item">
				<div class="legend-line"></div>
				Relocation path
			</div>
		</div>
	{/if}
</aside>

<style>
	/* The toggle wraps the title so the whole strip is the hit target. Plain
	   button reset — the legend box itself supplies the chrome. */
	.legend-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-5);
		width: 100%;
		padding: 0;
		background: none;
		border: none;
		cursor: pointer;
		font: inherit;
		color: inherit;
		text-align: left;
		position: relative;
	}
	/* A 44px hit area around the 24px row, without growing the box: the folded
	   height is part of the phone layout below. */
	.legend-toggle::after {
		content: '';
		position: absolute;
		inset: -10px -12px;
	}
	.legend-toggle :global(.legend-chevron) {
		flex-shrink: 0;
		color: var(--color-text-muted);
		transition: transform var(--duration-base) var(--ease-out);
	}
	.collapsed .legend-toggle :global(.legend-chevron) {
		transform: rotate(-90deg);
	}

	/* Map legend box. */
	/* ═══════════════════════════════════════════
	   Legend
	   ═══════════════════════════════════════════ */
	.legend {
		position: fixed;
		bottom: calc(var(--footer-height) + 20px);
		left: 28px;
		z-index: var(--z-legend);
		background: rgb(255 255 255 / 0.92);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		padding: var(--space-4) var(--space-5);
		border-radius: var(--radius-md);
		border: 1px solid var(--color-border);
		border-top: 2px solid var(--color-accent);
		box-shadow: var(--shadow-md);
		font-size: var(--text-sm);
	}

	/* Below 1024px an open entry leaves no room beside it: the legend would lie
	   under the sheet or on top of the entry's pin. */
	@media (max-width: 1023px) {
		:global(body:has(.entry-detail.open:not(.gallery-view))) .legend {
			display: none;
		}
	}

	.legend h2 {
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-weight: var(--weight-semibold);
		color: var(--color-text-secondary);
		letter-spacing: var(--tracking-wide);
	}

	/* The items block carries the gap to the title, so a collapsed legend
	   shrinks to just its heading row. */
	.legend-items {
		margin-top: var(--space-2-5);
	}

	.legend-item {
		display: flex;
		align-items: center;
		gap: var(--space-2-5);
		margin: var(--space-1-5) 0;
		color: var(--color-text-secondary);
	}

	/* The mixed cluster of the map (map-content.ts), at the glyphs' size. */
	.legend-cluster {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 16px;
		height: 16px;
		margin-inline: -2px;
		border-radius: 50%;
		background: var(--color-header-bg);
		color: var(--color-on-dark);
		font-size: 10px;
		line-height: 1;
	}

	.legend-line {
		width: 24px;
		height: 0;
		border-top: 2px dashed var(--color-accent);
		flex-shrink: 0;
	}

	@media (max-width: 768px) {
		.legend {
			bottom: calc(var(--footer-height) + 14px);
			left: 14px;
			padding: var(--space-3) var(--space-4);
			font-size: var(--text-sm);
		}
	}
</style>
