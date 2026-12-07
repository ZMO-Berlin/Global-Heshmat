import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapRendererAssets, optionalMapAssets } from '../../scripts/map-assets.mjs';
test('map budget detects renamed renderer chunks from logical manifest metadata', () => {
	const assets = optionalMapAssets({
		'_opaque.js': {
			name: 'maplibre',
			file: '_app/immutable/chunks/opaque.js',
			css: ['renderer.css']
		},
		shared: { file: 'shared.js' },
		'src/lib/components/MapView.svelte': { file: 'view.js', assets: ['worker.js'] }
	});
	assert.deepEqual(
		[...assets],
		['/_app/immutable/chunks/opaque.js', '/renderer.css', '/view.js', '/worker.js']
	);
	assert.throws(() => optionalMapAssets({}), /not found/);
});
test('the renderer alone is what the app shell leaves out; the Memoir map counts as a map view', () => {
	const manifest = {
		'_opaque.js': { name: 'maplibre', file: 'renderer.js', css: ['renderer.css'] },
		'src/lib/components/MapView.svelte': { file: 'view.js' },
		'src/lib/components/MemoirMap.svelte': { file: 'memoir-map.js' }
	};
	assert.deepEqual([...mapRendererAssets(manifest)], ['/renderer.js', '/renderer.css']);
	assert.ok(optionalMapAssets(manifest).has('/memoir-map.js'));
	assert.throws(() => mapRendererAssets({}), /not found/);
});
