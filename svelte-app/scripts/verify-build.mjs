#!/usr/bin/env node
/**
 * Post-build assertion script.
 *
 * Run AFTER `npm run build`. It cracks open the static `build/` directory
 * and checks that the prerendered output actually contains the SEO and
 * sitemap content we expect — the kind of breakage that wouldn't surface
 * in a Vitest unit test (e.g. SSR getting accidentally disabled, the
 * verification meta tag falling out of app.html, the canonical URL
 * pointing at the wrong origin, sitemap.xml not being prerendered).
 *
 * Runs every check, reports each result, and exits non-zero if any failed so
 * CI fails loudly.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { VARIANTS, imageStem } from './image-variants.mjs';
import { mapRendererAssets, optionalMapAssets, readManifest } from './map-assets.mjs';
import { parse } from 'parse5';
import { createServer } from 'vite';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const BUILD_DIR = join(__dirname, '..', 'build');
const SITE_URL = 'https://heshmat.zmo.de';
const GSC_TOKEN = '1aKyIJ72yL1xMnld8KUqFhs22MJ1eWMLtBTplNtvEyU';

const failures = [];
const successes = [];

function check(name, condition, detail = '') {
	if (condition) {
		successes.push(name);
	} else {
		failures.push(detail ? `${name} — ${detail}` : name);
	}
}

function read(relPath) {
	return readFileSync(join(BUILD_DIR, relPath), 'utf8');
}

// ── Build directory exists ──────────────────────────────────────────
if (!existsSync(BUILD_DIR)) {
	console.error(`build/ not found at ${BUILD_DIR}. Run "npm run build" first.`);
	process.exit(2);
}

const exported = JSON.parse(read('collection.json'));
const records = new Map(exported.records.map((record) => [new URL(record.url).pathname, record]));
function jsonLd(html) {
	return JSON.parse(
		html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)?.[1] ?? '{}'
	);
}
function schemaType(record) {
	return record.entryKind === 'institution' ||
		record.entryKind === 'residence' ||
		record.kind === 'residence'
		? 'Place'
		: record.entryKind === 'ensemble'
			? 'Collection'
			: 'VisualArtwork';
}
// Verify every hashed client asset referenced by prerendered HTML. A page can
// look correct before hydration even when its JavaScript belongs to another build.
const checkedAssets = new Set();
function verifyClientAssets(directory = BUILD_DIR) {
	for (const file of readdirSync(directory, { withFileTypes: true })) {
		const path = join(directory, file.name);
		if (file.isDirectory()) {
			if (!['_app', 'images', 'videos'].includes(file.name)) verifyClientAssets(path);
			continue;
		}
		if (!file.name.endsWith('.html')) continue;
		const route = path.slice(BUILD_DIR.length).replace(/index\.html$/, '');
		for (const [, reference] of readFileSync(path, 'utf8').matchAll(/(?:src|href)="([^"]+)"/g)) {
			if (!reference.includes('_app/immutable/')) continue;
			const asset = new URL(reference, SITE_URL + route).pathname;
			if (checkedAssets.has(asset)) continue;
			checkedAssets.add(asset);
			check(
				`client asset ${asset} exists`,
				existsSync(join(BUILD_DIR, decodeURIComponent(asset))),
				`referenced by ${route}`
			);
		}
	}
}
verifyClientAssets();

// Deterministic JavaScript budget for every prerendered page, including the
// map landing page that Lighthouse does not measure: the gzipped first-party
// modules each page preloads or imports. Lab timing varies between runs; bytes
// do not. Raise a budget deliberately, never to make a regression pass.
const gzipped = new Map();
function gzippedSize(file) {
	if (!gzipped.has(file)) gzipped.set(file, gzipSync(readFileSync(file)).length);
	return gzipped.get(file);
}
function pages(directory = BUILD_DIR) {
	return readdirSync(directory, { withFileTypes: true }).flatMap((file) => {
		const path = join(directory, file.name);
		if (file.isDirectory())
			return ['_app', 'images', 'videos'].includes(file.name) ? [] : pages(path);
		return file.name === 'index.html' ? [path] : [];
	});
}
// SvelteKit 3's client router is about 4 KB gzipped larger than 2.x's; the shell
// budget absorbs that once, leaving the same headroom for the app's own code.
// Svelte 5.58.1's batch rewrite (sveltejs/svelte#19030) adds about 3.5 KB more
// runtime to every page, absorbed the same way. The December 2026 audit fixes
// (search keyboard handling, the 404 search fallback, the offline states) add
// about 0.35 KB to the shell, which put the Memoir page 0.2 KB over: records
// get 1 KB more.
const JS_BUDGET_KB = { shell: 120, record: 136 };
const overBudget = [];
const measured = pages();
for (const path of measured) {
	const route = path
		.slice(BUILD_DIR.length)
		.replace(/\\/g, '/')
		.replace(/index\.html$/, '');
	const html = readFileSync(path, 'utf8');
	const modules = new Set(
		[
			...html.matchAll(
				/(?:href|src)="([^"]*_app\/immutable\/[^"]+\.js)"|import\("([^"]*_app\/immutable\/[^"]+\.js)"\)/g
			)
		].map(([, attribute, dynamic]) => new URL(attribute ?? dynamic, SITE_URL + route).pathname)
	);
	const kb =
		[...modules].reduce(
			(sum, asset) => sum + gzippedSize(join(BUILD_DIR, decodeURIComponent(asset))),
			0
		) / 1024;
	// The Memoir page carries its own data (the names extracted from the autobiography,
	// about 20 KB gzipped), and the People index every profile's text, so both are
	// measured like a record page.
	const budget = /^\/((artworks|residences)\/.|people\/|memoir\/$)/.test(route)
		? JS_BUDGET_KB.record
		: JS_BUDGET_KB.shell;
	if (kb > budget) overBudget.push(`${route} ${kb.toFixed(1)} KB > ${budget} KB`);
}
check(
	`every page's first-party JavaScript fits its gzipped budget (shell ${JS_BUDGET_KB.shell} KB, records ${JS_BUDGET_KB.record} KB)`,
	measured.length > 50 && overBudget.length === 0,
	overBudget.slice(0, 3).join('; ') || `${measured.length} pages measured`
);
check('missing works dossier prerendered', existsSync(join(BUILD_DIR, 'missing/index.html')));
// People profiles are one TypeScript module per person, collected by
// import.meta.glob — load them through Vite rather than re-implementing the loader.
const vite = await createServer({
	root: join(__dirname, '..'),
	server: { middlewareMode: true },
	appType: 'custom',
	logLevel: 'error'
});
let peopleData;
try {
	peopleData = await vite.ssrLoadModule('/src/lib/data/people.ts');
} finally {
	await vite.close();
}
check('People index prerendered', existsSync(join(BUILD_DIR, 'people/index.html')));
// Entry pages link related profiles through people-relations.json; the profiles' prose
// must not reach their chunk graph through a static import.
{
	const clientDir = join(__dirname, '..', '.svelte-kit/output/client');
	const manifestFile = join(clientDir, '.vite/manifest.json');
	const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
	const detailKey = Object.keys(manifest).find((key) => manifest[key].name === 'EntryDetail');
	const reached = new Set();
	const visit = (key) => {
		if (reached.has(key) || !manifest[key]) return;
		reached.add(key);
		for (const next of manifest[key].imports ?? []) visit(next);
	};
	if (detailKey) visit(detailKey);
	const code = [...reached].map((key) => readFileSync(join(clientDir, manifest[key].file), 'utf8'));
	// A quote- and escape-free stretch of each profile's first paragraph.
	const samples = peopleData.people
		.map((person) => person.paragraphs[0]?.match(/[\p{L} ,.]{40,}/u)?.[0].slice(0, 40))
		.filter(Boolean);
	const leaked = samples.find((sample) => code.some((text) => text.includes(sample)));
	check(
		'entry detail chunk does not statically import the People profiles',
		!!detailKey && samples.length > 0 && !leaked,
		detailKey ? `profile text found: "${leaked}"` : 'EntryDetail chunk not found in the manifest'
	);
	// Likewise "In the memoir" reads memoir-records.json, not every extracted name:
	// the descriptions of the people the book names are only in memoir.json.
	const memoirSamples = JSON.parse(
		readFileSync(new URL('../src/lib/data/memoir.json', import.meta.url), 'utf8')
	)
		.entities.map((entity) => entity.description?.match(/[\p{L} ,.]{24,}/u)?.[0])
		.filter(Boolean);
	const memoirLeak = memoirSamples.find((sample) => code.some((text) => text.includes(sample)));
	check(
		'entry detail chunk does not statically import the Memoir names',
		!!detailKey && memoirSamples.length > 0 && !memoirLeak,
		detailKey ? `memoir text found: "${memoirLeak}"` : 'EntryDetail chunk not found in the manifest'
	);
}
function findClass(node, name) {
	if (node.attrs?.some((attr) => attr.name === 'class' && attr.value.split(' ').includes(name)))
		return node;
	for (const child of node.childNodes ?? []) {
		const found = findClass(child, name);
		if (found) return found;
	}
}
function nodeText(node) {
	return node?.nodeName === '#text' ? node.value : (node?.childNodes ?? []).map(nodeText).join('');
}
for (const person of peopleData.people) {
	const path = `people/${person.slug}/index.html`;
	check(`${path} prerendered`, existsSync(join(BUILD_DIR, path)));
	if (!existsSync(join(BUILD_DIR, path))) continue;
	const html = read(path);
	const biography = nodeText(findClass(parse(html), 'biography'));
	const sourceText = [
		...person.paragraphs,
		...person.notes,
		...person.sources.map((source) => source.label),
		...peopleData.contextsFor(person.slug).flatMap((context) => context.paragraphs)
	];
	check(
		`${person.slug} preserves all source passages in readable HTML`,
		sourceText.every((text) => biography.includes(text))
	);
	check(
		`${person.slug} has its own canonical URL`,
		html.includes(`rel="canonical" href="${SITE_URL}/people/${person.slug}/"`)
	);
	check(
		`${person.slug} listed in sitemap`,
		read('sitemap.xml').includes(`<loc>${SITE_URL}/people/${person.slug}/</loc>`)
	);
}
// ── Site-wide assets ────────────────────────────────────────────────
check('CNAME present', existsSync(join(BUILD_DIR, 'CNAME')));
check(
	'CNAME points at heshmat.zmo.de',
	existsSync(join(BUILD_DIR, 'CNAME')) && read('CNAME').trim() === 'heshmat.zmo.de'
);

check('robots.txt present', existsSync(join(BUILD_DIR, 'robots.txt')));
check(
	'robots.txt advertises the sitemap',
	existsSync(join(BUILD_DIR, 'robots.txt')) &&
		read('robots.txt').includes(`Sitemap: ${SITE_URL}/sitemap.xml`)
);

check('404.html present', existsSync(join(BUILD_DIR, '404.html')));

// The social-preview image referenced by every page's og:image/twitter:image
// (see src/lib/components/Seo.svelte) must actually ship in the build.
check('og-image.png present', existsSync(join(BUILD_DIR, 'og-image.png')));

// The optional map renderer is intentionally fetched only when the map view
// mounts. Guard that contract: oversized optional chunks do not silently return
// to the PWA app shell.
const serviceWorkerPath = join(BUILD_DIR, 'sw.js');
check('service worker present', existsSync(serviceWorkerPath));
if (existsSync(serviceWorkerPath)) {
	const serviceWorker = read('sw.js');
	const chunksDir = join(BUILD_DIR, '_app', 'immutable', 'chunks');
	const oversizedChunks = existsSync(chunksDir)
		? readdirSync(chunksDir).filter(
				(file) => file.endsWith('.js') && statSync(join(chunksDir, file)).size > 500 * 1024
			)
		: [];
	for (const chunk of oversizedChunks) {
		check(
			`optional chunk ${chunk} is not precached`,
			!serviceWorker.includes(chunk),
			'large optional JavaScript should be cached only after its view is opened'
		);
	}
	check(
		'service worker precache URLs target deployed paths',
		!/(?:^|[{,])url:["'`](?:client|prerendered)\//.test(serviceWorker),
		'intermediate SvelteKit build paths must be rewritten before deployment'
	);
}

for (const kind of ['artworks', 'residences']) {
	const folder = join(BUILD_DIR, kind);
	for (const slug of readdirSync(folder)) {
		const file = join(folder, slug, 'index.html');
		if (!existsSync(file)) continue;
		const html = readFileSync(file, 'utf8');
		check(
			kind + '/' + slug + ' contains its server-rendered detail body',
			html.includes('entry-body') && html.includes('entry-content')
		);
		const record = records.get(`/${kind}/${slug}/`);
		const structured = jsonLd(html);
		check(`${kind}/${slug} exists in public metadata export`, !!record);
		if (record) {
			const expected =
				record.creationPlace && ['VisualArtwork', 'Collection'].includes(schemaType(record))
					? { '@type': 'Place', name: record.creationPlace.name }
					: undefined;
			check(
				`${kind}/${slug} creation place matches evidence`,
				JSON.stringify(structured.locationCreated) === JSON.stringify(expected)
			);
			check(
				`${kind}/${slug} entity type matches its record`,
				structured['@type'] === schemaType(record)
			);
			check(
				`${kind}/${slug} carries the matching offline build version`,
				html.includes(`name="collection-build" content="${exported.build}"`)
			);
		}
	}
}

const peopleFolder = join(BUILD_DIR, 'people');
const profiles = existsSync(peopleFolder)
	? readdirSync(peopleFolder).filter((slug) => existsSync(join(peopleFolder, slug, 'index.html')))
	: [];
check('people profiles are prerendered', profiles.length > 0);
for (const slug of profiles) {
	const html = readFileSync(join(peopleFolder, slug, 'index.html'), 'utf8');
	const structured = jsonLd(html);
	const heading = html
		.match(/<h2 id="person-heading"[^>]*>([^<]*)<\/h2>/)?.[1]
		?.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&amp;/g, '&');
	check(`people/${slug} describes a Person`, structured['@type'] === 'Person');
	check(
		`people/${slug} Person names its profile and canonical page`,
		structured.name === heading && structured.url === `${SITE_URL}/people/${slug}/`,
		`saw ${structured.name} at ${structured.url}`
	);
	check(
		`people/${slug} Person adds no life dates the profile lacks`,
		!('birthDate' in structured) && !('deathDate' in structured)
	);
}

const memoirHtml = join(BUILD_DIR, 'memoir', 'index.html');
check('memoir/index.html present', existsSync(memoirHtml));
if (existsSync(memoirHtml)) {
	const { book } = JSON.parse(
		readFileSync(new URL('../src/lib/data/memoir.json', import.meta.url), 'utf8')
	);
	const structured = jsonLd(readFileSync(memoirHtml, 'utf8'));
	check('memoir describes a Book', structured['@type'] === 'Book');
	check(
		'memoir Book carries the DOI',
		structured.sameAs === book.doi && book.doi.endsWith(`/${structured.identifier?.value}`),
		`saw ${structured.sameAs} / ${structured.identifier?.value}`
	);
}

// ── Home page SEO ───────────────────────────────────────────────────
check('index.html present', existsSync(join(BUILD_DIR, 'index.html')));

if (existsSync(join(BUILD_DIR, 'index.html'))) {
	const home = read('index.html');
	check('home title includes the site name', /<title>[^<]*Global Heshmat[^<]*<\/title>/.test(home));
	check(
		'home has exactly one <title> tag',
		(home.match(/<title>/g) ?? []).length === 1,
		`saw ${(home.match(/<title>/g) ?? []).length}`
	);
	check(
		'home canonical points at the site root',
		new RegExp(`rel="canonical"\\s+href="${SITE_URL}/"`).test(home)
	);
	check(
		'home og:url is the site root',
		new RegExp(`property="og:url"\\s+content="${SITE_URL}/"`).test(home)
	);
	check(
		'home JSON-LD declares @type WebSite',
		/<script type="application\/ld\+json">[^<]*"@type":"WebSite"/.test(home)
	);
	check(
		'home includes Google Search Console verification meta',
		new RegExp(`name="google-site-verification"[^>]*content="${GSC_TOKEN}"`).test(home)
	);
	check(
		'home og:image points at the shipped og-image.png',
		new RegExp(`property="og:image"\\s+content="${SITE_URL}/og-image.png"`).test(home)
	);
	check(
		'home does not leak localhost URLs',
		!home.includes('localhost') && !home.includes('127.0.0.1')
	);
}

// ── Collection page ─────────────────────────────────────────────────
//
// The grid is the site's second real page and carries the internal link
// graph, so a build that silently stopped emitting it (a prerender change,
// a renamed route) would cost every artwork its inbound links.
const COLLECTION = 'collection/index.html';
check(
	'collection grid prerendered to collection/index.html',
	existsSync(join(BUILD_DIR, COLLECTION))
);

if (existsSync(join(BUILD_DIR, COLLECTION))) {
	const html = read(COLLECTION);
	check('collection page has exactly one <title>', (html.match(/<title>/g) || []).length === 1);
	check(
		'collection page canonical points at /collection/',
		html.includes(`<link rel="canonical" href="${SITE_URL}/collection/"`),
		'canonical missing or pointing elsewhere'
	);
	const artworkLinks = (html.match(/href="[^"]*artworks\/[^"]+"/g) || []).length;
	check(
		`collection page links to artworks (${artworkLinks} found)`,
		artworkLinks >= 30,
		'the grid should link every artwork — internal linking regressed'
	);
	// srcset URLs must be percent-encoded: a raw space terminates the URL and
	// the browser drops the candidate. 50 of the source filenames have spaces.
	const badSrcset = (html.match(/srcset="[^"]*"/g) || []).filter((attr) =>
		attr
			.slice(8, -1)
			.split(/,\s+/)
			.some((candidate) => candidate.trim().split(/\s+/).length !== 2)
	);
	check(
		'every srcset on the collection page is well formed',
		badSrcset.length === 0,
		badSrcset[0] ? `e.g. ${badSrcset[0].slice(0, 120)}` : ''
	);
	// The service worker caches images CacheFirst only by their ?v= content
	// version; an unversioned URL would bypass the cache entirely.
	const imageUrls = [...html.matchAll(/(?:src|srcset)="([^"]*)"/g)]
		.flatMap(([, value]) =>
			value.split(/,\s+/).map((candidate) => candidate.trim().split(/\s+/)[0])
		)
		.filter((url) => url.includes('/images/'));
	const unversioned = imageUrls.filter((url) => !/\.webp\?v=[0-9a-f]{8}$/.test(url));
	check(
		'every collection image URL carries its content version',
		imageUrls.length > 0 && unversioned.length === 0,
		unversioned[0] ? `e.g. ${unversioned[0]}` : `${imageUrls.length} image URLs found`
	);
}

// ── Top-level pages ─────────────────────────────────────────────────
// Every page besides the map: prerendered with one title and its own
// canonical URL, and none preloads the optional map stack: neither the MapLibre
// renderer and its styles nor the map views' JavaScript. (SvelteKit does link a
// lazily imported component's own small stylesheet, to avoid a flash of
// unstyled content.) Vite 8 names chunks opaquely, so the map's files come from
// the build manifest (map-assets.mjs).
const clientManifest = readManifest();
const renderer = mapRendererAssets(clientManifest);
const mapScripts = [...optionalMapAssets(clientManifest)].filter((asset) => asset.endsWith('.js'));
const isMapStack = (asset) => renderer.has(asset) || mapScripts.includes(asset);
const referencedAssets = (html, route) =>
	[...html.matchAll(/(?:src|href)="([^"]*_app\/immutable\/[^"]+)"|import\("([^"]+)"\)/g)].map(
		([, attribute, dynamic]) => new URL(attribute ?? dynamic, SITE_URL + route).pathname
	);
for (const page of ['collection', 'trails', 'fieldbook', 'missing', 'people', 'memoir']) {
	const route = `/${page}/`;
	const file = join(BUILD_DIR, page, 'index.html');
	check(`${route} prerendered`, existsSync(file));
	if (!existsSync(file)) continue;
	const html = readFileSync(file, 'utf8');
	check(`${route} has exactly one <title>`, (html.match(/<title>/g) || []).length === 1);
	check(
		`${route} canonical points at itself`,
		html.includes(`<link rel="canonical" href="${SITE_URL}${route}"`),
		'canonical missing or pointing elsewhere'
	);
	const preloaded = referencedAssets(html, route).filter(isMapStack);
	check(
		`${route} does not preload the optional map stack`,
		preloaded.length === 0,
		`MapView, MemoirMap and MapLibre must stay behind a client-side import: ${preloaded[0]}`
	);
}

// ── Sitemap ─────────────────────────────────────────────────────────
check('sitemap.xml present', existsSync(join(BUILD_DIR, 'sitemap.xml')));

if (existsSync(join(BUILD_DIR, 'sitemap.xml'))) {
	const sitemap = read('sitemap.xml');
	check(
		'sitemap declares the urlset namespace',
		sitemap.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
	);
	check('sitemap lists the home URL', sitemap.includes(`<loc>${SITE_URL}/</loc>`));
	check(
		'sitemap lists the collection page',
		sitemap.includes(`<loc>${SITE_URL}/collection/</loc>`)
	);

	// Every artwork directory should appear in the sitemap.
	const artworksDir = join(BUILD_DIR, 'artworks');
	const slugs = existsSync(artworksDir)
		? readdirSync(artworksDir, { withFileTypes: true })
				.filter((d) => d.isDirectory())
				.map((d) => d.name)
		: [];

	for (const slug of slugs) {
		check(
			`sitemap lists /artworks/${slug}/`,
			sitemap.includes(`<loc>${SITE_URL}/artworks/${slug}/</loc>`)
		);
	}

	// ── Per-artwork SEO ─────────────────────────────────────────────
	for (const slug of slugs) {
		const html = read(join('artworks', slug, 'index.html'));
		check(
			`artwork page /${slug}/ has exactly one <title>`,
			(html.match(/<title>/g) ?? []).length === 1
		);
		check(
			`artwork page /${slug}/ canonical points at the artwork URL`,
			new RegExp(`rel="canonical"\\s+href="${SITE_URL}/artworks/${slug}/"`).test(html)
		);
		check(
			`artwork page /${slug}/ og:type is "article"`,
			/property="og:type"\s+content="article"/.test(html)
		);
		check(
			`artwork page /${slug}/ includes the GSC verification meta`,
			new RegExp(`name="google-site-verification"[^>]*content="${GSC_TOKEN}"`).test(html)
		);
	}
	if (slugs.length === 0) {
		successes.push(
			'no artwork pages to check (artworks folder is empty — skipping per-artwork assertions)'
		);
	}

	// Every residence directory should appear in the sitemap.
	const residencesDir = join(BUILD_DIR, 'residences');
	const resSlugs = existsSync(residencesDir)
		? readdirSync(residencesDir, { withFileTypes: true })
				.filter((d) => d.isDirectory())
				.map((d) => d.name)
		: [];

	for (const slug of resSlugs) {
		check(
			`sitemap lists /residences/${slug}/`,
			sitemap.includes(`<loc>${SITE_URL}/residences/${slug}/</loc>`)
		);
	}

	// ── Per-residence SEO ───────────────────────────────────────────
	for (const slug of resSlugs) {
		const html = read(join('residences', slug, 'index.html'));
		check(
			`residence page /${slug}/ has exactly one <title>`,
			(html.match(/<title>/g) ?? []).length === 1
		);
		check(
			`residence page /${slug}/ canonical points at the residence URL`,
			new RegExp(`rel="canonical"\\s+href="${SITE_URL}/residences/${slug}/"`).test(html)
		);
		check(
			`residence page /${slug}/ JSON-LD declares @type Place`,
			/<script type="application\/ld\+json">[^<]*"@type":"Place"/.test(html)
		);
		check(
			`residence page /${slug}/ og:type is "article"`,
			/property="og:type"\s+content="article"/.test(html)
		);
		check(
			`residence page /${slug}/ includes the GSC verification meta`,
			new RegExp(`name="google-site-verification"[^>]*content="${GSC_TOKEN}"`).test(html)
		);
	}
	if (resSlugs.length === 0) {
		successes.push(
			'no residence pages to check (residences folder is empty — skipping per-residence assertions)'
		);
	}
}

// ── Artwork + residence image references resolve to WebP derivatives ──
//
// Each artwork/residence data file references images by their ORIGINAL
// filename (e.g. "Foo Bar.jpeg"). At runtime the app (src/lib/utils/image.ts)
// loads the generated derivatives at /images/{thumb,preview,web,full}/<stem>.webp,
// swapping the extension for .webp. This guards the filename-drift class of
// bug: a reference whose stem has no matching derivative — a typo, wrong case,
// space-vs-underscore, NFC/NFD Unicode mismatch, or simply forgetting to run
// `npm run images` after adding an image.
const DATA_ROOT = join(__dirname, '..', 'src', 'lib', 'data');
const DATA_DIRS = [join(DATA_ROOT, 'artworks'), join(DATA_ROOT, 'residences')];
// The same VARIANTS the derivative generator imports (scripts/image-variants.mjs).
const VARIANT_DIRS = VARIANTS.map((variant) => variant.dir);
const variantPath = (name) => join(BUILD_DIR, 'images', name);

// Referenced filenames whose SOURCE image is not on disk yet (a colleague
// still needs to supply them). Tracked here so the build stays green while
// the gap stays visible — add an entry to silence a known gap, and delete it
// once the file is added and the derivative script has been re-run.
// Currently empty: the three formerly-missing sources are all resolved —
// Intilaqat_Misr_Abbau.jpg (005) and The_stable_family.jpg (032) were supplied
// and now have derivatives; Schule_Plan.jpg (024) is no longer referenced.
const KNOWN_MISSING = new Set([]);

// Shared normalization keeps runtime and build checks aligned.
const stemOf = imageStem;
const IMG_EXT = /\.(?:jpe?g|png|webp|tiff?|heic|heif)$/i;
const REF_RE = /(?:src|image)\s*:\s*["']([^"']+)["']/g;

const allVariantDirsPresent = VARIANT_DIRS.every((d) => existsSync(variantPath(d)));

check(
	`image derivative folders present in build (${VARIANT_DIRS.join(' + ')})`,
	allVariantDirsPresent,
	'run `npm run images` and commit static/images/'
);

if (allVariantDirsPresent) {
	const variantSets = VARIANT_DIRS.map((d) => [d, new Set(readdirSync(variantPath(d)))]);

	let refCount = 0;
	let knownMissingSeen = 0;
	const broken = [];

	for (const dir of DATA_DIRS.filter(existsSync)) {
		const dataFiles = readdirSync(dir).filter(
			(f) => f.endsWith('.ts') && f !== '_template.ts' && f !== 'index.ts'
		);
		for (const file of dataFiles) {
			const text = readFileSync(join(dir, file), 'utf8');
			for (const m of text.matchAll(REF_RE)) {
				const name = m[1];
				if (!IMG_EXT.test(name)) continue; // ignore non-image strings
				if (KNOWN_MISSING.has(name)) {
					knownMissingSeen++;
					continue;
				}
				refCount++;
				const webp = stemOf(name) + '.webp';
				const absent = variantSets.filter(([, set]) => !set.has(webp)).map(([d]) => `${d}/`);
				if (absent.length > 0) {
					broken.push(`${file}: "${name}" → missing ${webp} in ${absent.join(' and ')}`);
				}
			}
		}
	}

	if (broken.length === 0) {
		successes.push(`all ${refCount} artwork + residence image references have WebP derivatives`);
	} else {
		for (const b of broken) failures.push(`image reference unresolved — ${b}`);
	}

	if (knownMissingSeen > 0) {
		successes.push(
			`${knownMissingSeen} known-missing image reference(s) tracked in KNOWN_MISSING (not failing the build)`
		);
	}
}

// ── Artwork video references resolve to a file in build/videos/ ──────
//
// Mirror of the image check above, for self-hosted <video> clips. Data files
// reference a clip by filename (videoFile: "X.mp4"); the app serves it from
// /videos/X.mp4 (static/videos is copied verbatim into build/). Guards the
// same filename-drift / forgot-to-add-the-file class of bug for videos.
const VIDEOS_DIR = join(BUILD_DIR, 'videos');
const VID_REF_RE = /videoFile\s*:\s*["']([^"']+)["']/g;
const videoSet = existsSync(VIDEOS_DIR) ? new Set(readdirSync(VIDEOS_DIR)) : new Set();
let vidRefCount = 0;
const brokenVideos = [];

for (const dir of DATA_DIRS.filter(existsSync)) {
	const dataFiles = readdirSync(dir).filter(
		(f) => f.endsWith('.ts') && f !== '_template.ts' && f !== 'index.ts'
	);
	for (const file of dataFiles) {
		const text = readFileSync(join(dir, file), 'utf8');
		for (const m of text.matchAll(VID_REF_RE)) {
			vidRefCount++;
			if (!videoSet.has(m[1])) {
				brokenVideos.push(`${file}: "${m[1]}" → missing videos/${m[1]}`);
			}
		}
	}
}

if (vidRefCount === 0) {
	successes.push('no artwork video references to check');
} else if (brokenVideos.length === 0) {
	successes.push(`all ${vidRefCount} artwork video reference(s) resolve to build/videos/`);
} else {
	for (const b of brokenVideos) failures.push(`video reference unresolved — ${b}`);
}

// ── Report ──────────────────────────────────────────────────────────
console.log(`\nverify-build: ${successes.length} passed, ${failures.length} failed`);
for (const s of successes) console.log(`  ✓ ${s}`);
for (const f of failures) console.error(`  ✗ ${f}`);

if (failures.length > 0) {
	process.exit(1);
}
