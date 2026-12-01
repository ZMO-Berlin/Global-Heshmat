<script lang="ts">
	import { ChevronDown } from '@lucide/svelte';
	import type { Person } from '#lib/data/types.js';

	// The illustration the introduction refers to: every source group with its
	// members and the collection records each profile names. Always the whole
	// circle, whatever the filters; the list below follows them. Folded by
	// default, and its code loads on first opening, so the list stays near the
	// top and the page within its script budget.
	let { people }: { people: readonly Person[] } = $props();
	type Figure = (typeof import('./PeopleGroupsFigure.svelte'))['default'];
	let Figure = $state<Figure>();
	let failed = $state(false);
	function load() {
		failed = false;
		import('./PeopleGroupsFigure.svelte')
			.then((module) => (Figure = module.default))
			.catch(() => (failed = true));
	}
</script>

<details
	class="circle"
	ontoggle={(event) => {
		if (event.currentTarget.open && !Figure) load();
	}}
>
	<summary>
		<span>Show the groups and the works they are linked to</span><ChevronDown
			class="chevron"
			size={16}
			aria-hidden="true"
		/>
	</summary>
	{#if Figure}<Figure {people} />{:else if failed}<p class="note">
			The overview could not be loaded. Check the connection and <button
				type="button"
				class="inline"
				onclick={load}
			>
				try again
			</button>.
		</p>{:else}<p class="note">Loading the overview&hellip;</p>{/if}
</details>

<style>
	.note {
		margin-top: var(--space-3);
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
	.circle {
		margin-bottom: var(--space-6);
	}
	/* The look of the introduction's own disclosure on phones. */
	summary {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 44px;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-primary-text);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		list-style: none;
		cursor: pointer;
		transition:
			border-color var(--duration-fast) var(--ease-out),
			background-color var(--duration-fast) var(--ease-out);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover,
	.circle[open] summary {
		border-color: var(--color-primary-text);
		background: var(--color-primary-light);
	}
	summary :global(.chevron) {
		transition: transform var(--duration-fast) var(--ease-out);
	}
	.circle[open] summary :global(.chevron) {
		transform: rotate(180deg);
	}
</style>
