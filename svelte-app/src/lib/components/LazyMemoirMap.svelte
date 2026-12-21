<script lang="ts">
	import { onMount, type ComponentProps } from 'svelte';
	import LoadFailed from './LoadFailed.svelte';

	// MapLibre is a large optional renderer (about 1 MB of script): it loads only
	// once the map scrolls into view. On phones the map starts just below the fold,
	// so no margin ahead: any would load it with the page.
	type MapComponent = (typeof import('./MemoirMap.svelte'))['default'];
	let {
		height,
		fallback,
		...props
	}: ComponentProps<MapComponent> & {
		height: string;
		/** Where the same places are found without the map. */
		fallback: string;
	} = $props();

	let MemoirMap = $state<MapComponent>();
	let map = $state<{ show: (id: string | undefined) => void }>();
	let failed = $state(false);
	let element: HTMLDivElement;
	function load() {
		failed = false;
		import('./MemoirMap.svelte')
			.then((module) => (MemoirMap = module.default))
			.catch(() => (failed = true));
	}
	onMount(() => {
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.disconnect();
				load();
			},
			// The page scrolls inside its own container.
			{ root: element.closest('.research-page') }
		);
		observer.observe(element);
		return () => observer.disconnect();
	});
	/** Point to a place chosen outside the map, once the map is there. */
	export function show(id: string | undefined) {
		map?.show(id);
	}
</script>

<div class="map-frame" style:height bind:this={element}>
	{#if MemoirMap}<MemoirMap bind:this={map} {...props} />{:else if failed}<div class="map-note">
			<LoadFailed what="The map" onretry={load} />
			<p>{fallback}</p>
		</div>{/if}
</div>

<style>
	.map-frame {
		position: relative;
		margin-top: var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--color-surface-image);
	}
	.map-note {
		padding: var(--space-5);
		text-align: center;
	}
</style>
