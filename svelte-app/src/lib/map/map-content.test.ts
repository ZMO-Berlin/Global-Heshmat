import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExpression, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import type * as Maplibre from 'maplibre-gl';
import { artworks } from '#lib/data/artworks.js';
import { residences } from '#lib/data/residences.js';
import { installMapContent, MAP_SOURCES, type MapPalette } from './map-content';

// The icons are drawn on a canvas, which only a browser has.
vi.mock('#lib/utils/marker-icons.js', async (original) => ({
	...(await original<typeof import('#lib/utils/marker-icons.js')>()),
	registerMarkerIcons: vi.fn()
}));

const palette: MapPalette = {
	primary: '#008000',
	search: '#ff6600',
	accent: '#ffd700',
	onDark: '#ffffff',
	textMuted: '#888888',
	residence: '#0000ff',
	ink: '#000000',
	searchText: '#aa3300'
};
type Handler = (event: unknown) => unknown;
/** Records what the module adds to a map, and lets a test click on it. */
class FakeMap {
	sources: Record<string, Maplibre.SourceSpecification> = {};
	layers: Maplibre.LayerSpecification[] = [];
	handlers = new Map<string, Handler>();
	jumpTo = vi.fn();
	flyTo = vi.fn();
	features: unknown[] = [];
	canvas = { style: { cursor: '' } };
	addSource(id: string, source: Maplibre.SourceSpecification) {
		this.sources[id] = source;
	}
	addLayer(layer: Maplibre.LayerSpecification) {
		this.layers.push(layer);
	}
	on(type: string, layer: string, handler: Handler) {
		this.handlers.set(`${type} ${layer}`, handler);
	}
	getCanvas = () => this.canvas;
	queryRenderedFeatures = () => this.features;
	getSource = () => ({ getClusterExpansionZoom: async () => 7 });
	click = (layer: string, id?: number) =>
		this.handlers.get(`click ${layer}`)!({ features: [{ properties: { id } }] });
}
let map: FakeMap;
let onSelect: ReturnType<typeof vi.fn>;
let destroyed: boolean;
let reduced: boolean;
beforeEach(() => {
	map = new FakeMap();
	onSelect = vi.fn();
	destroyed = false;
	reduced = false;
	installMapContent({
		map: map as unknown as Maplibre.Map,
		maplibregl: { Popup: class {} } as unknown as typeof Maplibre,
		onSelect: onSelect as (item: unknown) => void,
		palette,
		reducedMotion: () => reduced,
		isDestroyed: () => destroyed
	});
});

it('adds layers MapLibre accepts, each on one of its own sources', () => {
	const errors = validateStyleMin({
		version: 8,
		glyphs: 'https://example.org/{fontstack}/{range}.pbf',
		sources: map.sources,
		layers: map.layers
	} as Parameters<typeof validateStyleMin>[0]);
	expect(errors.map((error) => error.message)).toEqual([]);
	expect(Object.keys(map.sources).sort()).toEqual(Object.values(MAP_SOURCES).sort());
});

describe('a cluster', () => {
	function colour(located: number, searches: number, residences: number) {
		const layer = map.layers.find((candidate) => candidate.id === 'clusters')!;
		const expression = createExpression(
			(layer.paint as Record<string, unknown>)['circle-color'] as never,
			'layers[0].paint.circle-color'
		);
		if (expression.result !== 'success') throw new Error('invalid expression');
		return expression.value.evaluate({ zoom: 5 }, {
			type: 1,
			properties: { point_count: located + searches + residences, searches, residences }
		} as never);
	}
	it.each([
		['works that are all located', [3, 0, 0], palette.primary],
		['works that are all to be found', [0, 2, 0], palette.searchText],
		['located works around a residence', [2, 0, 1], palette.primary],
		['works to be found around a residence', [0, 2, 1], palette.searchText],
		['works that differ in status', [2, 1, 0], palette.ink],
		['residences alone', [0, 0, 2], palette.residence]
	] as const)(
		'of %s takes its colour from them',
		(_, [located, searches, residences], expected) => {
			expect(colour(located, searches, residences)).toBe(expected);
		}
	);
	it('zooms in until it opens, without flying for reduced motion', async () => {
		map.features = [{ properties: { cluster_id: 1 }, geometry: { coordinates: [31, 30] } }];
		await map.click('clusters');
		expect(map.flyTo).toHaveBeenCalledWith({ center: [31, 30], zoom: 7 });
		reduced = true;
		await map.click('clusters');
		expect(map.jumpTo).toHaveBeenCalledWith({ center: [31, 30], zoom: 7 });
	});
	it('leaves a map alone that was removed meanwhile', async () => {
		map.features = [{ properties: { cluster_id: 1 }, geometry: { coordinates: [31, 30] } }];
		destroyed = true;
		await map.click('clusters');
		expect(map.flyTo).not.toHaveBeenCalled();
	});
});

it('opens the record behind a marker', () => {
	const located = artworks.find((item) => item.status === 'located')!;
	const missing = artworks.find((item) => item.status === 'search')!;
	map.click('artwork-located', located.id);
	map.click('artwork-search', missing.id);
	map.click('residence-markers', residences[0].id);
	map.click('artwork-located', -1);
	expect(onSelect.mock.calls.map(([item]) => item)).toEqual([located, missing, residences[0]]);
});
