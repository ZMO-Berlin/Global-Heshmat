import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { album, haude, museum, museumRecord, recordPath } from './collection-data';
async function workerReady(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (!navigator.serviceWorker.controller)
			await new Promise<void>((resolve) =>
				navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
					once: true
				})
			);
	});
}
async function documentSaved(page: Page, path: string) {
	await expect
		.poll(() =>
			page.evaluate(async (path) => {
				for (const name of await caches.keys())
					if (name.startsWith('entry-pages-') && (await (await caches.open(name)).match(path)))
						return true;
				return false;
			}, path)
		)
		.toBe(true);
}
test('ordinary card navigation before activation saves a canonical offline document', async ({
	page,
	context,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Service worker regression is covered in Chromium.');
	await page.goto('/collection/?country=Egypt');
	await page.locator('[data-entry-key="artwork:3"]').click();
	await expect(page).toHaveURL(/country=Egypt/);
	await workerReady(page);
	await documentSaved(page, museum);
	await context.setOffline(true);
	await page.goto(museum);
	await expect(page.locator('.entry-detail h1')).toHaveText(museumRecord.name);
	await expect(page.getByRole('button', { name: 'View image full screen' })).toBeEnabled();
	await page.reload();
	await expect(page.locator('.gallery-counter')).toHaveText(`1 / ${museumRecord.images.length}`);
});
test('closing app-created modal history returns to the album and Back reaches the collection', async ({
	page
}) => {
	await page.goto('/collection/');
	await page.locator('[data-entry-key="artwork:3"]').click();
	await page.getByRole('button', { name: 'View image full screen', exact: true }).click();
	await expect(page.getByRole('dialog', { name: /Image viewer/ })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page).not.toHaveURL(/photo=/);
	await page.goBack();
	await expect(page).toHaveURL(/\/collection\//);
	await page.goForward();
	await expect(page).toHaveURL(new RegExp(museum));
	await page.goForward();
	await expect(page.getByRole('dialog', { name: /Image viewer/ })).toBeVisible();
});
test('About open, Back, Forward and close retain a single album history entry', async ({
	page
}) => {
	await page.goto('/collection/');
	await page.locator('[data-entry-key="artwork:3"]').click();
	await page.getByRole('button', { name: 'About', exact: true }).click();
	await expect(page).toHaveURL(/about=1/);
	await page.goBack();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.goForward();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
	await expect(page).not.toHaveURL(/about=/);
	await page.goBack();
	await expect(page).toHaveURL(/\/collection\//);
});
test('direct shared modal links close in place and invalid media never traps Escape', async ({
	page
}) => {
	await page.goto(museum + '?photo=Entrance%20Museum');
	await expect(page.getByRole('dialog', { name: /Image viewer/ })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(new RegExp(museum + '$'));
	await page.goto(museum + '?photo=not-a-real-image');
	// No dialog also matches the prerendered page; wait for keyboard handlers to hydrate.
	await expect(
		page.getByRole('button', { name: 'View image full screen', exact: true })
	).toBeEnabled();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/\/collection\//);
});
test('404 recovery opens the real collection', async ({ page }) => {
	await page.goto('/not-a-real-record/');
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('link', { name: 'Browse the collection', exact: true }).click();
	await expect(page.locator('.collection-page')).toBeVisible();
	await expect(page).toHaveURL(/\/collection\//);
});
test('search results open above the 404 screen', async ({ page }) => {
	await page.goto('/artworks/not-a-real-record/');
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('combobox', { name: 'Search the collection', exact: true }).fill(haude.name);
	const option = page.getByRole('listbox').getByRole('option').first();
	await expect(option).toContainText(haude.name);
	// A real click: it fails if the error screen intercepts the pointer.
	await option.click();
	await expect(page).toHaveURL(new RegExp(recordPath(haude)));
});
test('search works on a 404 at a path that matches no route', async ({ page }) => {
	await page.goto('/not-a-real-record/');
	await expect(page.getByRole('alert')).toBeVisible();
	const search = page.getByRole('combobox', { name: 'Search the collection', exact: true });
	await search.fill(haude.name);
	// The query moves to a real page; the focus stays in the search box.
	await expect(page).toHaveURL(/\/collection\/\?q=/);
	await expect(search).toBeFocused();
	const option = page.getByRole('listbox').getByRole('option').first();
	await expect(option).toContainText(haude.name);
	await option.click();
	await expect(page).toHaveURL(new RegExp(recordPath(haude)));
});
test('Escape from a search result closes only the results; tabbing out closes them too', async ({
	page
}) => {
	await page.goto('/collection/');
	const search = page.getByRole('combobox', { name: 'Search the collection', exact: true });
	await search.fill(haude.name);
	const option = page.getByRole('listbox').getByRole('option').first();
	await option.focus();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('listbox')).toHaveCount(0);
	await expect(search).toBeFocused();
	await expect(page).toHaveURL(/\/collection\//);
	await search.fill(haude.name + ' ');
	await expect(page.getByRole('listbox')).toBeVisible();
	await page.getByRole('combobox', { name: 'Country', exact: true }).focus();
	await expect(page.getByRole('listbox')).toHaveCount(0);
});
test('citation export, comparison and fieldbook persist without fabricating metadata', async ({
	page
}) => {
	await page.goto(museum);
	await page.getByText('Cite and export this entry', { exact: true }).click();
	await expect(page.locator('.citation')).toContainText('Record artwork:3');
	await expect(page.locator('.citation')).toContainText(`${museumRecord.updatedOn ?? 'n.d'}.`);
	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'BibTeX', exact: true }).click();
	expect((await downloadPromise).suggestedFilename()).toBe('artwork-3.bib');
	await page.getByText('Compare two images', { exact: true }).click();
	await page.getByLabel('Second image', { exact: true }).selectOption('2');
	await expect(page.locator('.comparison-image img')).toHaveCount(2);
	// Images without a structured date say nothing about it.
	await expect(page.locator('.comparison')).not.toContainText('Date not documented');
	await expect
		.poll(() =>
			page
				.locator('.comparison-image img')
				.evaluateAll((images: HTMLImageElement[]) =>
					images.every((image) => image.complete && image.naturalWidth > 0)
				)
		)
		.toBe(true);
	await page.getByRole('button', { name: 'Add to fieldbook', exact: true }).click();
	await page
		.getByRole('region', { name: 'Research tools' })
		.getByRole('link', { name: 'Open fieldbook' })
		.click();
	await expect(page.locator('.fieldbook-list li')).toHaveCount(1);
	await page.reload();
	await expect(page.locator('.fieldbook-list li')).toHaveCount(1);
	await expect(page.locator('.fieldbook-list')).toContainText('Download needed');
	await expect(page.locator('.fieldbook-list')).toContainText(museumRecord.name);
	await page.locator('.fieldbook-list a').click();
	await page.getByRole('link', { name: 'Back to fieldbook', exact: true }).click();
	await expect(page).toHaveURL(/\/fieldbook\//);
});
test('saved albums serve reading images offline and report eviction accurately', async ({
	page,
	context,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Service worker regression is covered in Chromium.');
	await page.goto(recordPath(album));
	await page.getByText('Use this album offline', { exact: true }).click();
	await page.getByRole('button', { name: 'Save album offline', exact: true }).click();
	await expect(page.getByText('Album saved on this device.', { exact: true })).toBeVisible({
		timeout: 30000
	});
	// Each saved image is stored once: in the saved albums, not also in the image cache.
	const doubled = await page.evaluate(async () => {
		const saved = await caches.open('saved-albums-v1');
		const paths = (await saved.keys())
			.map((request) => new URL(request.url))
			.filter((url) => url.pathname.startsWith('/images/'));
		const images = await caches.open('artwork-images-v3');
		const copies = await Promise.all(paths.map((url) => images.match(url.href)));
		return { saved: paths.length, doubled: copies.filter(Boolean).length };
	});
	expect(doubled.saved).toBeGreaterThan(0);
	expect(doubled.doubled).toBe(0);
	await workerReady(page);
	// Online, a full-size image still comes from the network, not from the
	// saved reading-size copy that stands in for it offline. The save header
	// takes the network's copy past the saved album, to compare with.
	const online = await page.evaluate(async () => {
		const saved = await caches.open('saved-albums-v1');
		const readings = (await saved.keys())
			.map((request) => new URL(request.url))
			.filter((url) => url.pathname.startsWith('/images/web/'));
		return Promise.all(
			readings.map(async (web) => {
				const full = web.pathname.replace('/images/web/', '/images/full/') + web.search;
				const size = (response: Response | undefined) => response!.blob().then((b) => b.size);
				return {
					reading: await size(await saved.match(web.href)),
					network: await size(await fetch(full, { headers: { 'X-Heshmat-Save': '1' } })),
					served: await size(await fetch(full))
				};
			})
		);
	});
	expect(online.some(({ reading, network }) => reading !== network)).toBe(true);
	for (const { network, served } of online) expect(served).toBe(network);
	await context.setOffline(true);
	await page.reload();
	await page.getByRole('button', { name: 'View image full screen', exact: true }).click();
	await expect
		.poll(() =>
			page
				.locator('.lightbox-img img')
				.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)
		)
		.toBe(true);
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Open fieldbook' }).click();
	await expect(page.locator('.fieldbook-list')).toContainText('Available offline');
	// The fieldbook says whether the browser may evict saved albums.
	await expect(page.locator('.storage')).toContainText('saved albums');
	// Simulate the browser evicting saved albums.
	await page.evaluate(async () => {
		for (const name of await caches.keys())
			if (name.startsWith('saved-albums-')) await caches.delete(name);
	});
	await page.getByRole('button', { name: 'Check availability' }).click();
	await expect(page.locator('.fieldbook-list')).toContainText('Download needed');
});
test('lightbox traps full Tab cycles, isolates the background and restores focus', async ({
	page
}) => {
	await page.goto(museum);
	const opener = page.getByRole('button', { name: 'View image full screen', exact: true });
	await opener.click();
	const viewer = page.getByRole('dialog', { name: /Image viewer/ });
	const close = viewer.getByRole('button', { name: 'Close', exact: true });
	await expect(close).toBeFocused();
	const count = await viewer.locator('button, a[href]').count();
	// One stop per control, plus the scrollable regions Firefox also stops on.
	let stops = 0;
	do {
		await page.keyboard.press('Tab');
		stops++;
		expect(await viewer.evaluate((element) => element.contains(document.activeElement))).toBe(true);
	} while (
		stops < count + 4 &&
		!(await close.evaluate((element) => element === document.activeElement))
	);
	await expect(close).toBeFocused();
	expect(stops).toBeGreaterThanOrEqual(count);
	await page.keyboard.press('Shift+Tab');
	await expect(viewer.locator('.lightbox-thumb').last()).toBeFocused();
	expect(
		await page
			.locator('main')
			.evaluate((element: HTMLElement) => element.inert || !!element.closest('[inert]'))
	).toBe(true);
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(result.violations).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(opener).toBeFocused();
});
test('research pages and image comparison fit narrow screens and remain accessible', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	for (const path of ['/trails/', '/fieldbook/', museum]) {
		await page.goto(path);
		if (path === museum) await page.getByText('Compare two images', { exact: true }).click();
		const result = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(result.violations, path).toEqual([]);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
		).toBe(true);
	}
});

test('healthy local map supports marker selection and preserves a panned camera through About', async ({
	page,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Deterministic WebGL worker coverage runs in Chromium.');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.route('**/voyager-gl-style/style.json', (route) =>
		route.fulfill({
			json: {
				version: 8,
				sources: {},
				layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eeeeee' } }]
			}
		})
	);
	const workers: string[] = [];
	page.on('worker', (worker) => workers.push(worker.url()));
	await page.goto(`/?q=${encodeURIComponent(haude.name)}`);
	await expect(page.locator('.map-status')).toHaveCount(0, { timeout: 20000 });
	const canvas = page.locator('.maplibregl-canvas');
	await expect(canvas).toBeVisible();
	await expect.poll(() => workers.some((url) => /_app\/immutable\/workers\//.test(url))).toBe(true);
	const box = (await canvas.boundingBox())!;
	// Wait for the real GeoJSON worker to paint the single residence marker.
	const { default: sharp } = await import('sharp');
	await expect
		.poll(async () => {
			const { data } = await sharp(await canvas.screenshot())
				.extract({
					left: Math.floor(box.width / 2) - 5,
					top: Math.floor(box.height / 2) - 5,
					width: 10,
					height: 10
				})
				.removeAlpha()
				.raw()
				.toBuffer({ resolveWithObject: true });
			return [...data].some((value) => value !== 238);
		})
		.toBe(true);
	await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
	await expect(page).toHaveURL(new RegExp(recordPath(haude)));
	await expect(page.locator('.entry-detail h1')).toContainText(haude.name);
	await page.getByRole('link', { name: 'Back to collection', exact: true }).click();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2 + 40, { steps: 10 });
	await page.mouse.up();
	// Screenshot assertions wait for a settled rendered frame before comparing.
	let before = await canvas.screenshot({ animations: 'disabled' });
	await expect
		.poll(async () => {
			const frame = await canvas.screenshot({ animations: 'disabled' });
			const settled = frame.equals(before);
			before = frame;
			return settled;
		})
		.toBe(true);
	await page.getByRole('button', { name: 'About', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect
		.poll(async () => Buffer.compare(await canvas.screenshot({ animations: 'disabled' }), before))
		.toBe(0);
});

test('a tile that fails after the map has loaded leaves the map visible', async ({
	page,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Deterministic WebGL worker coverage runs in Chromium.');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const { default: sharp } = await import('sharp');
	const tile = await sharp({
		create: { width: 1, height: 1, channels: 3, background: '#dddddd' }
	})
		.png()
		.toBuffer();
	let failTiles = false;
	let failed = 0;
	await page.route('https://tiles.test/**', (route) => {
		if (!failTiles) return route.fulfill({ body: tile, contentType: 'image/png' });
		failed++;
		return route.abort('internetdisconnected');
	});
	await page.route('**/voyager-gl-style/style.json', (route) =>
		route.fulfill({
			json: {
				version: 8,
				sources: {
					tiles: { type: 'raster', tiles: ['https://tiles.test/{z}/{x}/{y}.png'], tileSize: 256 }
				},
				layers: [{ id: 'tiles', type: 'raster', source: 'tiles' }]
			}
		})
	);
	await page.goto('/');
	await expect(page.locator('.map-status')).toHaveCount(0, { timeout: 20000 });
	failTiles = true;
	const canvas = page.locator('.maplibregl-canvas');
	const box = (await canvas.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.wheel(0, -1200);
	await expect.poll(() => failed).toBeGreaterThan(0);
	await page.waitForTimeout(500);
	await expect(page.locator('.map-status')).toHaveCount(0);
	await expect(canvas).toBeVisible();
});

test('an unknown record URL shows the 404 page online, and the Memoir reloads offline', async ({
	page,
	context,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Service worker regression is covered in Chromium.');
	await page.goto('/');
	await workerReady(page);
	await page.goto('/artworks/not-a-real-record/');
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByText('not available offline', { exact: false })).toHaveCount(0);
	await page.goto('/memoir/');
	await expect(page.locator('#memoir-heading')).toBeVisible();
	await context.setOffline(true);
	await page.reload();
	await expect(page.locator('#memoir-heading')).toBeVisible();
});
