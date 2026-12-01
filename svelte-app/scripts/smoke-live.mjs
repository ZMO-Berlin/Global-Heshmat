import { execFileSync } from 'node:child_process';

const origin = 'https://heshmat.zmo.de';
/** main's commit (the workflow passes github.sha); a deploy should follow it within the hour. */
const expected = process.env.EXPECTED_REVISION;
const DEPLOY_GRACE_SECONDS = 60 * 60;
async function read(path, type) {
	const response = await fetch(origin + path, {
		signal: AbortSignal.timeout(15000),
		redirect: 'error'
	});
	if (!response.ok || !response.headers.get('content-type')?.includes(type))
		throw new Error(`${path}: ${response.status}, unexpected content type`);
	return response.text();
}
const data = JSON.parse(await read('/collection.json', 'json'));
if (!data.records?.length || !data.build) throw new Error('Collection export is empty');
if (expected && data.revision !== expected) {
	// A push minutes ago may still be deploying; an older one means the deploy
	// stalled or CI failed, and the live site no longer matches main.
	const committed = Number(
		execFileSync('git', ['show', '-s', '--format=%ct', expected]).toString()
	);
	const age = Date.now() / 1000 - committed;
	const message = `Live revision ${String(data.revision).slice(0, 12)} is not main (${expected.slice(0, 12)})`;
	if (age > DEPLOY_GRACE_SECONDS)
		throw new Error(
			`${message}, pushed ${Math.round(age / 3600)} h ago: check the CI run for main.`
		);
	console.warn(`${message}; main was pushed minutes ago and may still be deploying.`);
}
// The museum page, by its permanent key: editors may change its slug.
const museum = data.records.find((record) => record.key === 'artwork:3');
if (!museum) throw new Error('Collection export has no artwork:3');
for (const path of ['/collection/', new URL(museum.url).pathname, '/trails/']) {
	const html = await read(path, 'text/html');
	if (!html.includes(`rel="canonical" href="${origin}${path}"`))
		throw new Error(`Missing canonical URL: ${path}`);
	const asset = html.match(/(?:href|src)="([^" ]*_app\/immutable\/[^" ]+\.css)"/);
	if (!asset) throw new Error(`Missing stylesheet: ${path}`);
	if (asset) {
		const url = new URL(asset[1], origin + path);
		await read(url.pathname, 'text/css');
	}
}
const sitemap = await read('/sitemap.xml', 'xml');
if (!sitemap.includes(`${origin}/collection/`)) throw new Error('Sitemap missing collection');
await read('/sw.js', 'javascript');
const response = await fetch('https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json', {
	signal: AbortSignal.timeout(15000)
});
if (!response.ok || (await response.json()).version !== 8)
	throw new Error('Basemap style is unavailable or invalid');
console.log(
	'Live canonical pages, assets, collection export (matching main), sitemap, worker and basemap are available.'
);
