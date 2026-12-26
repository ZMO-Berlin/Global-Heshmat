import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { optionalMapAssets } from '../../scripts/map-assets.mjs';
import { trailThemes } from '../../src/lib/data/trail-themes';
import {
	corpus,
	haude,
	museum,
	museumRecord,
	museumText,
	record,
	recordPath,
	unvisited
} from './collection-data';
const missingCount = corpus.filter((item) => item.status === 'search').length;
const germanyCount = corpus.filter((item) => item.country === 'Germany').length;
const clientManifest: Record<string, { name: string; file: string }> = JSON.parse(
	readFileSync(
		new URL('../../.svelte-kit/output/client/.vite/manifest.json', import.meta.url),
		'utf8'
	)
);
const albumChunk = Object.values(clientManifest).find((asset) => asset.name === 'EntryDetail');
// Vite 8 names chunks opaquely: the map's files come from the manifest.
const mapAssets = optionalMapAssets(clientManifest);
const isMapRequest = (url: string) =>
	mapAssets.has(new URL(url).pathname) || /cartocdn|basemap|tiles?\//i.test(url);
async function accessible(page: Page) {
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(
		result.violations,
		JSON.stringify(
			result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))
		)
	).toEqual([]);
}

test('gallery is map-free, exposes albums and is accessible', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (req) => requests.push(req.url()));
	await page.goto('/collection/');
	await expect(page.locator('.card')).toHaveCount(corpus.length);
	const susterenRecord = record('artwork:19');
	await expect(page.locator('[data-entry-key="artwork:3"] .photo-count')).toHaveText(
		`${museumRecord.images.length} photos`
	);
	await expect(page.locator('[data-entry-key="artwork:19"] .photo-count')).toHaveText(
		`${susterenRecord.images.length} photos`
	);
	await expect(page.locator('main .collection-page')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Entries', exact: true })).toBeEnabled();
	await expect(page.locator('canvas')).toHaveCount(0);
	expect(requests.filter(isMapRequest)).toEqual([]);
	// Album controls belong to the entry routes, outside the collection's startup bundle.
	expect(albumChunk, 'EntryDetail must stay in a separate route chunk').toBeDefined();
	expect(requests.some((url) => new URL(url).pathname === '/' + albumChunk!.file)).toBe(false);
	await accessible(page);
});
test('the collection at a glance has one mark per work, by country, each linking to its record', async ({
	page
}) => {
	const works = corpus.filter((item) => item.kind === 'artwork');
	const located = works.filter((item) => item.status === 'located').length;
	const countries = new Set(works.map((item) => item.country));
	await page.goto('/collection/');
	const glance = page.getByRole('figure', { name: /The collection at a glance/ });
	await expect(glance).toContainText(
		`${works.length} works in ${countries.size} countries: ${located} located, ${works.length - located} still to be found.`
	);
	await expect(glance.locator('dd a')).toHaveCount(works.length);
	await expect(glance.locator('dt')).toHaveCount(countries.size);
	// The overview ignores the filters: it always shows the whole collection.
	await page.getByRole('combobox', { name: 'Country', exact: true }).selectOption('Germany');
	await expect(page.locator('.card')).toHaveCount(germanyCount);
	await expect(glance.locator('dd a')).toHaveCount(works.length);
	const name = museumRecord.displayTitle || museumRecord.name;
	await glance.getByRole('link', { name: `${name}, ` }).click();
	await expect(page).toHaveURL(new RegExp(museum));
});
test('filters combine and follow Gallery, List and browser history', async ({ page }) => {
	await page.goto('/collection/');
	await page.getByRole('combobox', { name: 'Country', exact: true }).selectOption('Egypt');
	await expect(page).toHaveURL(/country=Egypt/);
	await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('search');
	await expect(page).toHaveURL(/country=Egypt.*status=search/);
	const count = await page.locator('.card').count();
	expect(count).toBeGreaterThan(0);
	expect(count).toBeLessThan(missingCount);
	await expect(page.locator('.card-badge')).toHaveCount(count);
	await page.getByRole('link', { name: 'List view', exact: true }).click();
	await expect(page.locator('.entry-list li')).toHaveCount(count);
	await expect(page).toHaveURL(/mode=list/);
	await page.goBack();
	await expect(page.locator('.card')).toHaveCount(count);
	await page.reload();
	await expect(page.locator('.card')).toHaveCount(count);
});
test('search includes residences and descriptions and exposes all results', async ({ page }) => {
	await page.goto('/collection/');
	const search = page.getByRole('combobox', { name: 'Search the collection', exact: true });
	await search.fill(haude.name);
	// Collection entries come before People, whose passages may also mention the name.
	await expect(page.getByRole('listbox').getByRole('option').first()).toContainText(haude.name);
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(page).toHaveURL(new RegExp(recordPath(haude)));
	await expect(page.locator('.entry-detail h1')).toBeFocused();
	await expect(page.locator('.gallery-counter')).toHaveText(`1 / ${haude.images.length}`);
});
test('album returns to the same gallery scroll and focus', async ({ page }) => {
	await page.goto('/collection/');
	await expect(page.getByRole('button', { name: 'Entries', exact: true })).toBeEnabled();
	const link = page.locator('[data-entry-key="artwork:19"]');
	const susteren = record('artwork:19');
	// Scroll the rendered container: off-screen card contents have deferred layout.
	await page.locator('.entry-grid li').filter({ has: link }).scrollIntoViewIfNeeded();
	await expect(link).toBeInViewport();
	await link.click({ trial: true });
	const before = (await link.boundingBox())!.y;
	await link.click();
	await expect(page.locator('.gallery-counter')).toHaveText(`1 / ${susteren.images.length}`);
	await expect(page.locator('canvas')).toHaveCount(0);
	await page.getByRole('link', { name: 'Back to collection' }).click();
	await expect(link).toBeFocused();
	// Scroll anchoring can adjust scrollTop as deferred cards acquire real heights;
	// the album the reader was viewing must remain at the same visible position.
	expect((await link.boundingBox())!.y).toBeCloseTo(before, 0);
});
test('photo links are shareable and lightbox navigation respects the URL', async ({ page }) => {
	await page.goto(museum + '?view=gallery');
	await page.getByRole('button', { name: `Show image 2 of ${museumRecord.images.length}` }).click();
	await page.getByRole('button', { name: 'View image full screen', exact: true }).click();
	const viewer = page.getByRole('dialog', { name: /Image viewer/ });
	await expect(viewer).toBeVisible();
	await expect(page).toHaveURL(/photo=/);
	const shared = page.url();
	await page.reload();
	await expect(viewer).toBeVisible();
	await page.keyboard.press('ArrowRight');
	expect(page.url()).not.toBe(shared);
	await page.keyboard.press('Escape');
	await expect(viewer).toHaveCount(0);
	await expect(page.locator('.entry-detail')).toBeVisible();
	await expect(page).not.toHaveURL(/photo=/);
});
test('Photos mode groups documents and survives detail navigation', async ({ page }) => {
	await page.goto('/collection/?mode=photos&country=Germany');
	await expect(page.locator('.photo-group')).toHaveCount(germanyCount);
	await page.locator('.photo-grid a').first().click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Back to collection' }).click();
	await expect(page).toHaveURL(/mode=photos/);
	await expect(page.locator('.photo-group')).toHaveCount(germanyCount);
});
test('detail HTML works without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('http://127.0.0.1:' + (process.env.PLAYWRIGHT_PORT ?? 4178) + museum);
	await expect(page.locator('.entry-desc')).toContainText(museumText);
	await expect(page.locator('.gallery')).toBeVisible();
	await expect(page.locator('.gallery img').first()).toBeVisible();
	await context.close();
});
test('image errors leave an explicit fallback and a usable viewer', async ({ page }) => {
	await page.route('**/images/**', (route) => route.abort());
	await page.goto(museum);
	await expect(page.locator('.gallery-stage .media-error')).toBeVisible();
	await page.getByRole('button', { name: 'View image full screen' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('missing works dossier links documentation and a prefilled contribution', async ({ page }) => {
	await page.goto('/missing/');
	await expect(page.locator('.missing-entry')).toHaveCount(missingCount);
	await expect(page.getByRole('heading', { name: 'Works still to be found' })).toBeVisible();
	const contact = page.getByRole('link', { name: 'Contact the research team' }).first();
	await expect(contact).toHaveAttribute('href', /mailto:.*subject=.*artwork/);
	await page
		.getByRole('link', { name: /View entry ·/ })
		.first()
		.click();
	await page.getByRole('link', { name: 'Back to missing works', exact: true }).click();
	await expect(page).toHaveURL(/\/missing\/?$/);
	await accessible(page);
});
test('trails link leads to every thematic trail and stays reachable on phones', async ({
	page
}) => {
	await page.goto('/collection/');
	await page.locator('header').getByRole('link', { name: 'Trails', exact: true }).click();
	await expect(page).toHaveURL(/\/trails\/?$/);
	// Trails are not filtered: only the search stays in the bar.
	await expect(
		page.getByRole('combobox', { name: 'Search the collection', exact: true })
	).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Country', exact: true })).toHaveCount(0);
	for (const theme of trailThemes) {
		await expect(page.getByRole('heading', { name: theme.title, exact: true })).toBeVisible();
	}
	await expect(page.getByRole('heading', { name: 'Places', exact: true })).toBeVisible();
	const last = trailThemes[trailThemes.length - 1];
	await page
		.getByRole('navigation', { name: 'Trails on this page' })
		.getByRole('link', { name: last.title, exact: true })
		.click();
	await expect(page).toHaveURL(new RegExp(`#${last.id}$`));
	await accessible(page);
	// On phones the same menu becomes a tab bar along the bottom edge.
	await page.setViewportSize({ width: 390, height: 844 });
	const tab = page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Trails', exact: true });
	await expect(tab).toBeVisible();
	await expect(tab).toHaveAttribute('aria-current', 'page');
	const box = (await tab.boundingBox())!;
	expect(box.y + box.height).toBeGreaterThan(844 - 70);
	expect(box.height).toBeGreaterThanOrEqual(44);
});
test('a record names its trails, and each trail has a locator without the map library', async ({
	page
}) => {
	const mapRequests: string[] = [];
	page.on('request', (request) => {
		if (isMapRequest(request.url())) mapRequests.push(request.url());
	});
	await page.goto(museum);
	const section = page.locator('section', {
		has: page.getByRole('heading', { name: 'Trails', exact: true })
	});
	const link = section.getByRole('link').first();
	const title = (await link.textContent())!.trim();
	mapRequests.length = 0;
	await link.click();
	await expect(page).toHaveURL(/\/trails\/#[a-z0-9-]+$/);
	const trail = page.locator('section.trail', {
		has: page.getByRole('heading', { name: title, exact: true })
	});
	await expect(trail).toBeInViewport();
	// One locator per trail, its stops named in its accessible name.
	await expect(page.locator('section.trail')).toHaveCount(
		await page.locator('figure.locator').count()
	);
	await expect(trail.getByRole('img')).toHaveAttribute('aria-label', /stops/);
	await page.waitForLoadState('networkidle');
	expect(mapRequests).toEqual([]);
	await accessible(page);
});
test('the fieldbook is one tap away and counts additions on every screen size', async ({
	page
}) => {
	await page.goto(museum);
	await page.getByRole('button', { name: 'Add to fieldbook' }).click();
	const nav = page.getByRole('navigation', { name: 'Main' });
	// The count is part of the link's accessible name, in the header menu…
	await expect(nav.getByRole('link', { name: 'Fieldbook, 1 saved', exact: true })).toBeVisible();
	// …and in the phone tab bar.
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	const tab = nav.getByRole('link', { name: 'Fieldbook, 1 saved', exact: true });
	await expect(tab).toBeVisible();
	await tab.click();
	await expect(page).toHaveURL(/\/fieldbook\/?$/);
	await expect(page.getByText('1 selected entry ·')).toBeVisible();
	await accessible(page);
});
test('mobile layout, controls and detail remain accessible', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/collection/');
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	// Phones fold the facets behind one Filters button in a single-row bar.
	const filters = page.getByRole('button', { name: 'Filters', exact: true });
	await filters.click();
	await expect(filters).toHaveAttribute('aria-expanded', 'true');
	for (const name of ['Country', 'Status', 'Entry type', 'Search the collection']) {
		const box = await page.getByRole('combobox', { name, exact: true }).boundingBox();
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}
	await accessible(page);
	await page.keyboard.press('Escape');
	await expect(filters).toHaveAttribute('aria-expanded', 'false');
	await expect(filters).toBeFocused();
	await page.locator('.card-figure').first().click();
	await accessible(page);
});
test('modal contains and restores focus', async ({ page }) => {
	await page.goto('/collection/');
	const opener = page.getByRole('button', { name: 'About', exact: true });
	await expect(opener).toBeEnabled();
	await opener.focus();
	await opener.press('Enter');
	const dialog = page.getByRole('dialog', { name: /About/ });
	await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(dialog).toContainText('Impressum');
	await accessible(page);
	await page.keyboard.press('Escape');
	await expect(opener).toBeFocused();
});
test('offline entries use cached documents and uncached entries show an honest fallback', async ({
	page,
	context,
	browserName
}) => {
	test.skip(
		browserName !== 'chromium',
		'Playwright service-worker/offline emulation is supported on Chromium: https://playwright.dev/docs/service-workers'
	);
	test.setTimeout(60000);
	await page.goto('/collection/');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	await page.goto(museum);
	await expect(page.locator('.gallery')).toBeVisible();
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const names = (await caches.keys()).filter((name) => name.startsWith('entry-pages-'));
				return (
					await Promise.all(
						names.map(async (name) => (await (await caches.open(name)).keys()).length)
					)
				).reduce((sum, count) => sum + count, 0);
			})
		)
		.toBeGreaterThan(0);
	await context.setOffline(true);
	await page.reload();
	await expect(page.locator('.entry-desc')).toContainText(museumText);
	await page.goto(recordPath(unvisited));
	await expect(
		page.getByRole('heading', { name: 'This entry is not available offline yet' })
	).toBeVisible();
	await page.getByRole('link', { name: 'Return to the collection' }).click();
	await expect(page.locator('.card')).toHaveCount(corpus.length);
	await context.setOffline(false);
});

test('same numeric artwork and residence ids reset the album and focus', async ({ page }) => {
	await page.goto(museum);
	await page.getByRole('button', { name: `Show image 2 of ${museumRecord.images.length}` }).click();
	const search = page.getByRole('combobox', { name: 'Search the collection', exact: true });
	await search.fill(haude.name);
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(page.locator('.entry-detail h1')).toBeFocused();
	await expect(page.locator('.gallery-counter')).toHaveText(`1 / ${haude.images.length}`);
	const commaImage = page.locator('.gallery-thumb img').filter({ visible: true }).nth(1);
	await commaImage.scrollIntoViewIfNeeded();
	await expect
		.poll(() =>
			commaImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
		)
		.toBe(true);
});

test('a failed basemap leaves working gallery navigation and retry', async ({ page }) => {
	await page.route('**/voyager-gl-style/style.json', (route) => route.abort());
	await page.goto('/?country=Germany');
	await expect(page.getByRole('button', { name: 'Retry map' })).toBeVisible({ timeout: 20000 });
	await page.getByRole('link', { name: 'Gallery view', exact: true }).click();
	await expect(page).toHaveURL(/country=Germany/);
	await expect(page.locator('.card')).toHaveCount(germanyCount);
	await expect(page.locator('.map-status')).toBeHidden();
});

test('leaving the map closes Browse, so Escape closes the open entry', async ({ page }) => {
	await page.goto('/');
	const browse = page.getByRole('button', { name: 'Browse entries', exact: true });
	await expect(browse).toBeEnabled();
	await browse.click();
	await expect(browse).toHaveAttribute('aria-expanded', 'true');
	await page.getByRole('link', { name: 'Gallery view', exact: true }).click();
	await page.locator('[data-entry-key="artwork:3"]').click();
	await expect(page.locator('.entry-detail h1')).toHaveText(museumRecord.name);
	await page.keyboard.press('Escape');
	await expect(page.locator('.entry-detail')).toHaveCount(0);
	await page.getByRole('link', { name: 'Map view', exact: true }).click();
	await expect(browse).toHaveAttribute('aria-expanded', 'false');
});

test('each page is headed by its own title, and List is current on the phone tab bar', async ({
	page
}) => {
	for (const [path, title] of [
		['/', /^Global\sHeshmat/],
		['/trails/', 'Trails'],
		[museum, museumRecord.name],
		['/collection/?mode=list', 'Collection index']
	] as const) {
		await page.goto(path);
		const heading = page.getByRole('heading', { level: 1 });
		await expect(heading).toHaveCount(1);
		await expect(heading).toHaveAccessibleName(title);
	}
	const nav = page.getByRole('navigation', { name: 'Main' });
	// Desktop: the List pill is the current page, Gallery is not.
	await expect(nav.getByRole('link', { name: 'List view', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(nav.getByRole('link', { name: 'Gallery view', exact: true })).not.toHaveAttribute(
		'aria-current'
	);
	// Phone: the tab bar has no List tab, so Gallery stands for it.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(nav.getByRole('link', { name: 'Gallery view', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
});

test('YouTube videos use the privacy-enhanced embed, titled by their entry', async ({ page }) => {
	const withVideo = corpus.find((item) => item.video);
	test.skip(!withVideo, 'No entry embeds a YouTube video');
	await page.route('https://www.youtube-nocookie.com/**', (route) => route.abort());
	await page.goto(recordPath(withVideo!));
	const frame = page.locator('.entry-video iframe');
	await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
	await expect(frame).toHaveAttribute(
		'title',
		`Video: ${withVideo!.displayTitle || withVideo!.name}`
	);
});

test('choosing a facet on a gallery album opens the filtered collection', async ({ page }) => {
	await page.goto(museum);
	await page.getByRole('combobox', { name: 'Country', exact: true }).selectOption('Germany');
	await expect(page).toHaveURL(/\/collection\/\?country=Germany/);
	await expect(page.locator('.card')).toHaveCount(germanyCount);
});

test('moving between records resets the detail scroll, and pre-hydration image failures fall back', async ({
	page
}) => {
	await page.goto(museum);
	await page.evaluate(() => {
		const body = document.querySelector('.entry-body');
		if (body) body.scrollTop = 500;
	});
	const search = page.getByRole('combobox', { name: 'Search the collection', exact: true });
	await search.fill(haude.name);
	await page.getByRole('listbox').getByRole('option').first().click();
	await expect(page).toHaveURL(new RegExp(recordPath(haude)));
	await expect
		.poll(() => page.evaluate(() => document.querySelector('.entry-body')?.scrollTop))
		.toBe(0);

	// Eager SSR image failing before hydration still shows the fallback once hydrated.
	await page.route('**/images/**', (route) => route.abort('failed'));
	await page.route('**/_app/immutable/**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 150));
		await route.continue();
	});
	await page.goto(museum);
	await expect(page.locator('.entry-body .media-error').first()).toBeVisible();
});
