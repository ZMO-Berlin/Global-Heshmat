<script lang="ts">
	import { onMount } from 'svelte';
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { ofType, type MemoirEntity } from '#lib/data/memoir.js';
	import { exhibitionItinerary } from '#lib/data/memoir-view.js';
	import { countLabel } from '#lib/utils/text.js';

	const { decades, everywhere } = exhibitionItinerary(ofType('exhibition'), ofType('place'));

	let index = $state(0);
	const current = $derived(decades[index]);
	const held = $derived(new Map(current?.stops.map((s) => [s.place.id, s.exhibitions]) ?? []));
	const shown = $derived(current?.stops.map((s) => s.place) ?? []);
	const heldAt = (place: MemoirEntity) => held.get(place.id) ?? [];
	const yearsAt = (place: MemoirEntity) => {
		const list = heldAt(place);
		return `${countLabel(list.length, 'exhibition')}: ${list.map((e) => e.years![0]).join(', ')}`;
	};

	// MapLibre loads only once the map scrolls into view, as on the Places map.
	type MapConstructor = (typeof import('./MemoirMap.svelte'))['default'];
	let MemoirMap = $state<MapConstructor>();
	let mapFailed = $state(false);
	let mapFrame = $state<HTMLDivElement>();
	onMount(() => {
		if (!mapFrame) return;
		const frame = mapFrame;
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.disconnect();
				import('./MemoirMap.svelte')
					.then((module) => (MemoirMap = module.default))
					.catch(() => (mapFailed = true));
			},
			{ root: frame.closest('.research-page') }
		);
		observer.observe(frame);
		return () => observer.disconnect();
	});
</script>

{#if decades.length}
	<h4 id="itinerary-heading">Itinerary by decade</h4>
	<p>
		Step through the decades to follow where he exhibited. Each circle is a city, district or site,
		sized by the exhibitions held there in that decade. Positions are automatic and approximate; the
		list below gives every exhibition by year.
	</p>
	<div class="stepper" role="group" aria-labelledby="itinerary-heading">
		<button
			type="button"
			class="step"
			aria-label="Previous decade"
			disabled={index === 0}
			onclick={() => (index -= 1)}
		>
			<ChevronLeft size={18} strokeWidth={2.25} />
		</button>
		{#each decades as { decade }, i (decade)}<button
				type="button"
				class="decade"
				aria-pressed={i === index}
				onclick={() => (index = i)}
			>
				{decade}s
			</button>{/each}
		<button
			type="button"
			class="step"
			aria-label="Next decade"
			disabled={index === decades.length - 1}
			onclick={() => (index += 1)}
		>
			<ChevronRight size={18} strokeWidth={2.25} />
		</button>
	</div>
	<p class="summary" role="status">
		{current.decade}s: {countLabel(
			current.exhibitions.length,
			'exhibition'
		)}{#if current.stops.length}, on the map in {current.stops
				.map((s) => `${s.place.name} (${s.exhibitions.length})`)
				.join(', ')}{/if}.
	</p>
	<div class="map-frame" bind:this={mapFrame}>
		{#if MemoirMap}<MemoirMap
				places={shown}
				frame={everywhere}
				weight={(place) => heldAt(place).length}
				describe={yearsAt}
			/>{:else if mapFailed}<p class="map-note">
				The map could not be loaded. Every exhibition is also listed below.
			</p>{/if}
	</div>
	{#if current.unmapped.length}<div class="unmapped">
			<p>Not on the map, as the extraction gives only a country or region, or no place:</p>
			<ul>
				{#each current.unmapped as { exhibition, places } (exhibition.id)}<li>
						<span dir="auto">{exhibition.name}</span>:
						{places.length ? places.map((p) => p.name).join(', ') : 'no place given'}
					</li>{/each}
			</ul>
		</div>{/if}
{/if}

<style>
	h4 {
		margin: var(--space-6) 0 var(--space-3);
		font: var(--weight-semibold) var(--text-sm) var(--font-body);
		letter-spacing: var(--tracking-wider);
		text-transform: uppercase;
		color: var(--color-accent-text);
	}
	.stepper {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}
	.stepper button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-size: var(--text-sm);
		font-variant-numeric: lining-nums tabular-nums;
		cursor: pointer;
	}
	.stepper button:hover:not(:disabled) {
		border-color: var(--color-accent);
	}
	.stepper button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.stepper .decade[aria-pressed='true'] {
		border-color: var(--color-header-bg);
		background: var(--color-header-bg);
		color: var(--color-header-text);
	}
	.summary {
		margin-top: var(--space-3);
		color: var(--color-text-secondary);
	}
	.map-frame {
		position: relative;
		height: clamp(300px, 50vh, 460px);
		margin-top: var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--color-surface-image);
	}
	:global(.research-inner) .map-note {
		padding: var(--space-5);
		text-align: center;
	}
	.unmapped {
		margin-top: var(--space-3);
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
	.unmapped ul {
		margin-top: var(--space-1);
		padding-inline-start: var(--space-5);
	}
</style>
