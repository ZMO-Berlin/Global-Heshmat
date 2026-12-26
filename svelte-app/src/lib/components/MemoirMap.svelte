<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import type * as Maplibre from 'maplibre-gl';
	import { createMap, type MapHandle, type MapStatus } from '#lib/map/create-map.js';
	import { mentionLabel, type MemoirEntity } from '#lib/data/memoir.js';
	import type { FeatureCollection } from '#lib/utils/geojson.js';
	import { X } from '@lucide/svelte';

	let {
		places,
		frame,
		weight = (place) => place.mentions,
		describe = (place) => mentionLabel(place, 8),
		onselect
	}: {
		places: MemoirEntity[];
		/** Places the map is fitted to, when they are more than those drawn; by default those drawn. */
		frame?: MemoirEntity[];
		/** What a circle's area follows: by default the number of mentions. */
		weight?: (place: MemoirEntity) => number;
		/** The popup's line under the names. */
		describe?: (place: MemoirEntity) => string;
		/** A place was chosen on the map. */
		onselect?: (place: MemoirEntity) => void;
	} = $props();

	let container: HTMLDivElement;
	let handle: MapHandle | undefined;
	let destroyed = false;
	let status = $state<MapStatus>('loading');
	// The popup's content is this component's own markup (with the site's close
	// button), handed to MapLibre, which only positions it.
	let popupContent = $state<HTMLDivElement>();
	let selected = $state<MemoirEntity>();
	let popup: Maplibre.Popup | undefined;
	let map: Maplibre.Map | undefined;

	let openToken = 0;
	let swapping = false;

	async function open(place: MemoirEntity) {
		if (!map || !popup || place.lng === undefined || place.lat === undefined) return;
		const token = ++openToken;
		// Wait a microtask so MapLibre's closeOnClick handler for an already-open
		// popup runs before we assign `selected` and wait for Svelte to render it.
		swapping = true;
		await Promise.resolve();
		if (destroyed || token !== openToken || !map || !popup || !popupContent) {
			if (token === openToken) swapping = false;
			return;
		}
		selected = place;
		await tick();
		if (destroyed || token !== openToken || !map || !popup || !popupContent) {
			if (token === openToken) swapping = false;
			return;
		}
		try {
			popup.setLngLat([place.lng, place.lat]).setDOMContent(popupContent).addTo(map);
		} finally {
			if (token === openToken) swapping = false;
		}
	}

	function closePopup() {
		openToken++;
		swapping = false;
		popup?.remove();
	}

	/** Point to a place chosen outside the map; places that are not drawn close the popup. */
	export function show(id: string | undefined) {
		const place = places.find((p) => p.id === id);
		if (place) void open(place);
		else closePopup();
	}

	const css = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(name).trim();

	function geojson(): FeatureCollection<
		{ type: 'Point'; coordinates: [number, number] },
		{ id: string; weight: number }
	> {
		return {
			type: 'FeatureCollection',
			features: places.map((place) => ({
				type: 'Feature',
				geometry: { type: 'Point', coordinates: [place.lng!, place.lat!] },
				properties: { id: place.id, weight: weight(place) }
			}))
		};
	}

	// New places (another decade of the itinerary) redraw the circles in the same frame.
	$effect(() => {
		const data = geojson();
		if (status !== 'ready' || !map) return;
		(map.getSource('places') as Maplibre.GeoJSONSource | undefined)?.setData(data);
		const open = untrack(() => selected);
		if (open && !places.some((place) => place.id === open.id)) closePopup();
	});

	function install(instance: Maplibre.Map, maplibregl: typeof Maplibre) {
		map = instance;
		instance.addSource('places', { type: 'geojson', data: geojson() });
		instance.addLayer({
			id: 'places',
			type: 'circle',
			source: 'places',
			paint: {
				// Area, not radius, follows the weight (by default the number of mentions).
				'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'weight']], 1, 5, 5, 18],
				'circle-color': css('--color-header-bg'),
				'circle-opacity': 0.72,
				'circle-stroke-color': css('--color-accent'),
				'circle-stroke-width': 1.5
			}
		});
		const bounds = new maplibregl.LngLatBounds();
		for (const place of frame ?? places) bounds.extend([place.lng!, place.lat!]);
		instance.fitBounds(bounds, { padding: 40, duration: 0 });

		popup = new maplibregl.Popup({ closeButton: false, maxWidth: '280px' });
		popup.on('close', () => {
			if (!swapping) selected = undefined;
		});
		instance.on('click', 'places', (event) => {
			const feature = event.features?.[0];
			const place = feature && places.find((p) => p.id === String(feature.properties.id));
			if (!place) return;
			void open(place);
			onselect?.(place);
		});
		instance.on('mouseenter', 'places', () => (instance.getCanvas().style.cursor = 'pointer'));
		instance.on('mouseleave', 'places', () => (instance.getCanvas().style.cursor = ''));
	}

	async function initialize() {
		handle?.remove();
		handle = await createMap({
			container,
			options: { center: [20, 32], zoom: 1.6, cooperativeGestures: true },
			isDestroyed: () => destroyed,
			onStatus: (next) => (status = next),
			onLoad: install
		});
		if (!handle) return;
		if (destroyed) return handle.remove();
		handle.map.addControl(
			new handle.maplibregl.NavigationControl({ showCompass: false }),
			'top-right'
		);
	}

	onMount(() => void initialize());
	onDestroy(() => {
		destroyed = true;
		handle?.remove();
	});
</script>

<div class="memoir-map">
	<div bind:this={container} class="canvas"></div>
	<div hidden>
		<div bind:this={popupContent} class="memoir-popup">
			{#if selected}
				<div class="popup-head">
					<strong class="popup-name" dir="auto">{selected.name}</strong>
					<button class="btn-close" type="button" onclick={closePopup} aria-label="Close">
						<X size={16} strokeWidth={2.25} />
					</button>
				</div>
				<span class="popup-ar" lang="ar" dir="rtl">{selected.nameAr}</span>
				<span class="popup-meta">{describe(selected)}</span>
			{/if}
		</div>
	</div>
	{#if status !== 'ready'}
		<div class="status" class:failed={status === 'failed'} role="status" aria-live="polite">
			{#if status === 'failed'}
				<p>The map could not be loaded. Every place is also listed below.</p>
				<button type="button" onclick={() => void initialize()}>Retry map</button>
			{:else}
				<p>Loading the map&hellip;</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.memoir-map {
		position: absolute;
		inset: 0;
	}
	.canvas {
		position: absolute;
		inset: 0;
	}
	.status {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		padding: var(--space-5);
		text-align: center;
		pointer-events: none;
	}
	.status.failed {
		pointer-events: auto;
	}
	/* The page's `.research-inner button` style (a 44px bordered box) must not
	   reach MapLibre's own controls and popup. */
	.canvas :global(.maplibregl-ctrl-group button) {
		width: 40px;
		height: 40px;
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		background-color: transparent;
	}
	.canvas :global(.maplibregl-ctrl-group button + button) {
		border-top: 1px solid var(--color-border);
	}
	.canvas :global(.maplibregl-popup-content) {
		padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-md);
	}
	.memoir-popup {
		display: grid;
		gap: var(--space-1);
		font-family: var(--font-body);
	}
	.popup-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
	}
	/* The site's .btn-close at popup scale, restored over the page's .research-inner button style. */
	.memoir-popup .btn-close {
		width: 28px;
		height: 28px;
		min-height: 0;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: var(--color-close-bg);
		color: var(--color-text-muted);
	}
	.memoir-popup .btn-close:hover {
		background: var(--color-close-bg-hover);
		color: var(--color-text);
	}
	.popup-name {
		padding-top: 2px;
		font: var(--weight-semibold) var(--text-lg) / var(--leading-snug) var(--font-display);
		color: var(--color-ink);
	}
	.popup-ar {
		font-size: var(--text-md);
		color: var(--color-text-secondary);
	}
	.popup-meta {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
	@media (pointer: coarse) {
		.canvas :global(.maplibregl-ctrl-group button) {
			width: 44px;
			height: 44px;
		}
	}
</style>
