import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { corpus, museum, museumRecord } from './collection-data';

/** The site's own map code on a blank basemap, so nothing but its layers is drawn. */
async function blankBasemap(page: Page) {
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
}
const notice = (page: Page) => page.getByRole('group', { name: 'Fieldbook' });

for (const [device, width, height] of [
	['desktop', 1440, 900],
	['tablet', 820, 1180],
	['phone', 390, 844]
] as const) {
	test(`the open entry is marked in the visible part of the map (${device})`, async ({
		page,
		browserName
	}) => {
		test.skip(browserName !== 'chromium', 'Deterministic WebGL worker coverage runs in Chromium.');
		await page.setViewportSize({ width, height });
		await blankBasemap(page);
		await page.goto(`${museum}?view=map`);
		await expect(page.locator('.map-status')).toHaveCount(0, { timeout: 20000 });
		const map = (await page.locator('.map-container').boundingBox())!;
		const panel = (await page.locator('.entry-detail').boundingBox())!;
		const sheet = panel.width >= map.width;
		const free = {
			width: sheet ? map.width : panel.x,
			height: sheet ? panel.y - map.y : map.height
		};
		// Room to see the place, not a sliver beside the panel.
		expect(free.width).toBeGreaterThan(300);
		expect(free.height).toBeGreaterThan(200);
		const { default: sharp } = await import('sharp');
		// The pin's head stands about 32px above the middle of the free part.
		const pin = {
			left: Math.round(map.x + free.width / 2) - 12,
			top: Math.round(map.y + free.height / 2) - 45,
			width: 24,
			height: 24
		};
		await expect
			.poll(async () => {
				const data = await sharp(await page.screenshot())
					.extract(pin)
					.removeAlpha()
					.raw()
					.toBuffer();
				let ink = 0;
				for (let i = 0; i < data.length; i += 3)
					if (data[i] < 40 && data[i + 1] < 45 && data[i + 2] < 65) ink++;
				return ink;
			})
			.toBeGreaterThan(100);
	});
}

test('adding the shown entries says so, keeps the focus and can be undone', async ({ page }) => {
	await page.goto('/collection/');
	const menu = page.getByText(/^Save or export/);
	await menu.click();
	await page.getByRole('button', { name: 'Add to fieldbook', exact: true }).click();
	const added = `${corpus.length} entries added to your fieldbook.`;
	await expect(page.getByRole('status').filter({ hasText: added })).toHaveCount(1);
	await expect(notice(page)).toBeVisible();
	await expect(menu).toBeFocused();
	const result = await new AxeBuilder({ page })
		.include('.notice')
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(result.violations).toEqual([]);
	await notice(page).getByRole('button', { name: 'Undo' }).click();
	await expect(notice(page)).toHaveCount(0);
	await expect(menu).toBeFocused();
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link', { name: 'Fieldbook', exact: true })).toBeVisible();
});

test('a trail counts only the entries it adds, in view of its button', async ({ page }) => {
	await page.goto('/trails/');
	const add = page.getByRole('button', { name: 'Add this trail to fieldbook' }).first();
	await add.click();
	await expect(notice(page)).toContainText(/entries added to your fieldbook\./);
	await expect(notice(page)).toBeInViewport();
	await add.click();
	await expect(notice(page)).toContainText('are already in your fieldbook.');
});

test('removing fieldbook entries keeps the focus in the list and can be undone', async ({
	page
}) => {
	await page.goto('/trails/');
	await page.getByRole('button', { name: 'Add this trail to fieldbook' }).first().click();
	await notice(page).getByRole('link', { name: 'Open fieldbook' }).click();
	const entries = page.locator('.fieldbook-list li');
	// The list appears once the fieldbook has opened; all of it at once.
	await expect(entries.nth(2)).toBeVisible();
	const count = await entries.count();
	const second = await entries.nth(1).getAttribute('data-key');
	await entries.first().getByRole('button').focus();
	await page.keyboard.press('Enter');
	await expect(entries).toHaveCount(count - 1);
	await expect(page.locator(`[data-key="${second}"] button`)).toBeFocused();
	await page.getByRole('button', { name: 'Remove all', exact: true }).click();
	await expect(entries).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await notice(page).getByRole('button', { name: 'Undo' }).click();
	await expect(entries).toHaveCount(count - 1);
});

test('the viewer enlarges a photograph around the point clicked and pans it', async ({ page }) => {
	await page.goto(museum);
	await page.getByRole('button', { name: 'View image full screen', exact: true }).click();
	const viewer = page.getByRole('dialog', { name: /Image viewer/ });
	const stage = viewer.locator('.lightbox-img');
	const zoom = viewer.getByRole('button', { name: 'Zoom in', exact: true });
	const photo = stage.locator('.photograph');
	const fitted = (await photo.boundingBox())!;
	await zoom.click();
	await expect(zoom).toHaveAttribute('aria-pressed', 'true');
	await expect(stage).toBeFocused();
	expect((await photo.boundingBox())!.width).toBeGreaterThan(fitted.width);
	// The arrow keys move the photograph instead of changing it.
	const left = await stage.evaluate((element) => element.scrollLeft);
	await page.keyboard.press('ArrowRight');
	await expect.poll(() => stage.evaluate((element) => element.scrollLeft)).toBeGreaterThan(left);
	await expect(viewer.locator('.lightbox-counter')).toContainText('1 /');
	// Escape first fits the photograph again, then closes the viewer.
	await page.keyboard.press('Escape');
	await expect(zoom).toHaveAttribute('aria-pressed', 'false');
	await stage.click({ position: { x: fitted.width / 2, y: fitted.height / 2 } });
	await expect(zoom).toHaveAttribute('aria-pressed', 'true');
	await viewer.getByRole('button', { name: 'Next image', exact: true }).click();
	await expect(zoom).toHaveAttribute('aria-pressed', 'false');
	await expect(viewer.locator('.lightbox-counter')).toContainText('2 /');
	await page.keyboard.press('Escape');
	await expect(viewer).toHaveCount(0);
});

test('a zoomed portrait stays centred in the lightbox stage', async ({ page }) => {
	const portrait = corpus.find((item) => item.key === 'artwork:1')!;
	await page.setViewportSize({ width: 1920, height: 1080 });
	await page.goto(new URL(portrait.url).pathname);
	await page.getByRole('button', { name: 'View image full screen', exact: true }).click();
	await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
	const gaps = await page.evaluate(() => {
		const stage = document.querySelector('.lightbox-img')!.getBoundingClientRect();
		const photo = document.querySelector('.lightbox-img .photograph')!.getBoundingClientRect();
		return {
			photoW: photo.width,
			stageW: stage.width,
			left: photo.left - stage.left,
			right: stage.right - photo.right
		};
	});
	expect(gaps.photoW).toBeLessThan(gaps.stageW);
	expect(Math.abs(gaps.left - gaps.right)).toBeLessThanOrEqual(2);
});

test('on phones the overview is folded and the entries start on the first screen', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/collection/?mode=list');
	await expect(
		page
			.locator('.entry-list')
			.getByRole('link')
			.filter({ hasText: museumRecord.displayTitle || museumRecord.name })
			.first()
	).toBeInViewport();
	const glance = page.getByRole('figure', { name: /The collection at a glance/ });
	await expect(glance.locator('dd a').first()).toBeHidden();
	await glance.getByRole('button', { name: 'Show the works by country' }).click();
	await expect(glance.locator('dd a').first()).toBeVisible();
});

test('Arabic is set in its own typeface, which other pages do not download', async ({ page }) => {
	const fonts: string[] = [];
	page.on('request', (request) => {
		if (/naskh/.test(request.url())) fonts.push(request.url());
	});
	await page.goto('/collection/');
	await page.waitForLoadState('networkidle');
	expect(fonts).toEqual([]);
	await page.goto('/memoir/');
	await expect
		.poll(() => page.evaluate(() => document.fonts.check('16px "Noto Naskh Arabic Variable"', 'ف')))
		.toBe(true);
	expect(fonts.length).toBeGreaterThan(0);
});
