import { readFileSync } from 'node:fs';
/**
 * Vite 8 emits opaque chunk names, so the map stack is found by its logical
 * names in the build manifest, never by searching file names for "maplibre".
 */
const MAP_VIEWS = ['src/lib/components/MapView.svelte', 'src/lib/components/MemoirMap.svelte'];
const MANIFEST = new URL('../.svelte-kit/output/client/.vite/manifest.json', import.meta.url);

function collect(manifest, include, what) {
	const paths = new Set();
	for (const [key, asset] of Object.entries(manifest)) {
		if (!include(key, asset)) continue;
		paths.add('/' + asset.file);
		for (const file of [...(asset.css ?? []), ...(asset.assets ?? [])]) paths.add('/' + file);
	}
	if (!paths.size) throw new Error(`${what} not found in the Vite manifest`);
	return paths;
}
/** The MapLibre renderer chunk and its styles, the ~1 MiB the app shell must not precache. */
export function mapRendererAssets(manifest) {
	return collect(manifest, (_, asset) => asset.name === 'maplibre', 'The MapLibre renderer');
}
/** The renderer plus the map views that import it (the main map and the Memoir map). */
export function optionalMapAssets(manifest) {
	return collect(
		manifest,
		(key, asset) => asset.name === 'maplibre' || MAP_VIEWS.includes(key),
		'Optional map assets'
	);
}
export function readManifest() {
	return JSON.parse(readFileSync(MANIFEST, 'utf8'));
}
export function readMapAssets() {
	return optionalMapAssets(readManifest());
}
