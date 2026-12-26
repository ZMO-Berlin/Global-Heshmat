import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { corpus, recordPath } from './collection-data';

// Counts and names come from the generated data, so a new extraction run (or an
// editor's validation) does not break these tests.
const memoir: {
	method: { mentions: number };
	entities: {
		id: string;
		type: string;
		name: string;
		mentions: number;
		pages: number[];
		years?: number[];
		record?: string;
		places?: string[];
		level?: string;
		lat?: number;
	}[];
} = JSON.parse(readFileSync(new URL('../../src/lib/data/memoir.json', import.meta.url), 'utf8'));
const passages: {
	paragraphs: Record<string, { pages: number[]; text: string }>;
	entities: Record<string, { p: string; marks: [number, number][] }[]>;
} = JSON.parse(
	readFileSync(new URL('../../src/lib/data/memoir-passages.json', import.meta.url), 'utf8')
);
const ofType = (type: string) => memoir.entities.filter((e) => e.type === type);
const years = [...new Set(ofType('exhibition').flatMap((e) => e.years?.slice(0, 1) ?? []))];

async function accessible(page: Page) {
	const result = await new AxeBuilder({ page })
		.exclude('.memoir-map')
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(
		result.violations,
		JSON.stringify(
			result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))
		)
	).toEqual([]);
}

test('the memoir view lists what the book names and explains its method', async ({ page }) => {
	await page.goto('/collection/');
	await page.locator('header').getByRole('link', { name: 'Memoir', exact: true }).click();
	await expect(page).toHaveURL(/\/memoir\/?$/);
	await expect(page.getByRole('heading', { name: 'Memoir', exact: true })).toBeVisible();
	for (const name of [
		'Places',
		'Exhibitions',
		'People',
		'In the collection',
		'Not yet in the collection',
		'How this Memoir page was made'
	]) {
		await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
	}
	// Every dated exhibition year has its row in the timeline.
	const timeline = page.locator('.timeline .year');
	for (const year of years) await expect(timeline.filter({ hasText: String(year) })).toHaveCount(1);
	// The method says plainly that the extraction is experimental and unvalidated.
	const method = page.locator('#method');
	await expect(method).toContainText('experiment');
	await expect(method).toContainText(String(memoir.method.mentions));
	// People come in pages of 20, most named first; the last page holds the rest.
	const people = ofType('person').length;
	const pages = Math.ceil(people / 20);
	const list = page.locator('#people .people > li');
	await expect(list).toHaveCount(Math.min(20, people));
	const pager = page.getByRole('navigation', { name: 'Pages of people' });
	await expect(pager.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
	await pager.getByRole('button', { name: 'Next', exact: true }).click();
	// A new page is read from its top: the heading is in view and focused.
	const heading = page.getByRole('heading', { name: 'People', exact: true });
	await expect(heading).toBeFocused();
	await expect(heading).toBeInViewport();
	await expect(list.first()).toBeInViewport();
	await expect(pager.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await pager.getByRole('button', { name: `Page ${pages}`, exact: true }).click();
	await expect(list).toHaveCount(people - (pages - 1) * 20);
	await expect(page.getByRole('status').filter({ hasText: `of ${people}` })).toContainText(
		`${(pages - 1) * 20 + 1}–${people} of ${people}`
	);
	await expect(pager.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
	await accessible(page);
});

test('a direct visit pages the people once the page is interactive', async ({ page }) => {
	await page.goto('/memoir/');
	const pager = page.getByRole('navigation', { name: 'Pages of people' });
	await expect(pager.getByRole('button', { name: 'Page 2', exact: true })).toBeEnabled();
	await expect(page.locator('#people .people > li')).toHaveCount(
		Math.min(20, ofType('person').length)
	);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('every person the book names is in the page', async ({ page }) => {
		const people = ofType('person');
		await page.goto('/memoir/');
		await expect(page.locator('#people .people > li')).toHaveCount(people.length);
		await expect(page.locator('#people')).toContainText(`All ${people.length}, most named first`);
		await expect(page.getByRole('navigation', { name: 'Pages of people' })).toHaveCount(0);
	});
});

test('a page number opens the passage naming the person, with the name marked', async ({
	page
}) => {
	// The most named person heads the people list; open the first page that names them.
	const person = ofType('person').sort(
		(a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name)
	)[0];
	const first = person.pages[0];
	const list = passages.entities[person.id];
	const at = list.findIndex((p) => passages.paragraphs[p.p].pages.includes(first));
	const { text } = passages.paragraphs[list[at].p];
	const [start, end] = list[at].marks[0];

	await page.goto('/memoir/');
	// The pager appears once the page is hydrated and the page buttons work.
	await expect(page.getByRole('navigation', { name: 'Pages of people' })).toBeVisible();
	const button = page
		.locator('#people')
		.getByRole('button', { name: `Page ${first}: passage naming ${person.name}`, exact: true });
	await button.click();
	const dialog = page.getByRole('dialog', { name: person.name });
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('blockquote mark').first()).toHaveText(text.slice(start, end));
	await expect(dialog).toContainText('not proofread');
	if (list.length > 1) {
		const steps = dialog.getByRole('navigation', { name: `Passages naming ${person.name}` });
		await expect(steps.getByRole('status')).toHaveText(`Passage ${at + 1} of ${list.length}`);
		await steps.getByRole('button', { name: 'Next', exact: true }).click();
		await expect(steps.getByRole('status')).toHaveText(`Passage ${at + 2} of ${list.length}`);
		await expect(dialog.locator('blockquote mark').first()).toBeVisible();
	}
	await accessible(page);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(button).toBeFocused();
});

test('records the book mentions lead to their albums and back', async ({ page }) => {
	await page.goto('/memoir/');
	const first = page.locator('#collection .records a').first();
	await first.click();
	await expect(page).toHaveURL(/\/(artworks|residences)\//);
	await page.getByRole('link', { name: 'Back to memoir', exact: true }).click();
	await expect(page).toHaveURL(/\/memoir\/?$/);
});

test('the map loads only once it scrolls into view on phones', async ({ page }) => {
	// MapLibre is about 1 MB of script; on a phone the map starts below the fold.
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/memoir/');
	await expect(page.getByRole('heading', { name: 'Places', exact: true })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await expect(page.locator('.memoir-map')).toHaveCount(0);
	await page.locator('#places .map-frame').scrollIntoViewIfNeeded();
	await expect(page.locator('#places .memoir-map')).toHaveCount(1);
	// The itinerary map, further down, waits for its own turn.
	await expect(page.locator('#exhibitions .memoir-map')).toHaveCount(0);
	await page.locator('#exhibitions .map-frame').scrollIntoViewIfNeeded();
	await expect(page.locator('#exhibitions .memoir-map')).toHaveCount(1);
});

test('the memoir tab is within thumb reach on phones', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/memoir/');
	const tab = page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Memoir', exact: true });
	await expect(tab).toBeVisible();
	await expect(tab).toHaveAttribute('aria-current', 'page');
	const box = (await tab.boundingBox())!;
	expect(box.y + box.height).toBeGreaterThan(844 - 70);
	expect(box.height).toBeGreaterThanOrEqual(44);
	await accessible(page);
});

test('a name with passages but no printed page still opens them', async ({ page }) => {
	// Names from the front and back matter: passages, no page numbers.
	const pageless = (type: string) =>
		ofType(type).filter((e) => !e.pages.length && passages.entities[e.id]?.length);
	const control = (name: string) =>
		// The places table is in a closed <details>: count its buttons too.
		page.getByRole('button', { name: `Passage naming ${name}`, exact: true, includeHidden: true });
	await page.goto('/memoir/');
	const pager = page.getByRole('navigation', { name: 'Pages of people' });
	await expect(pager).toBeVisible();
	for (const entity of [...pageless('place'), ...pageless('exhibition')])
		await expect(control(entity.name), entity.name).not.toHaveCount(0);
	// People come in pages of 20: visit each page and collect the controls.
	const people = new Set(pageless('person').map((e) => e.name));
	const pages = Math.ceil(ofType('person').length / 20);
	for (let n = 1; n <= pages; n++) {
		await pager.getByRole('button', { name: `Page ${n}`, exact: true }).click();
		for (const name of [...people])
			if (
				await page
					.locator('#people')
					.getByRole('button', { name: `Passage naming ${name}`, exact: true })
					.count()
			)
				people.delete(name);
	}
	expect([...people]).toEqual([]);
	const exhibition = pageless('exhibition')[0];
	if (!exhibition) return;
	await page
		.locator('#exhibitions')
		.getByRole('button', { name: `Passage naming ${exhibition.name}`, exact: true })
		.click();
	const dialog = page.getByRole('dialog', { name: exhibition.name });
	await expect(dialog).toContainText('No printed page number');
	await expect(dialog.locator('blockquote mark').first()).toBeVisible();
});

test('a record the book names shows its names and opens their passages', async ({ page }) => {
	// The record whose names the book uses most, among those with a printed page.
	const named = memoir.entities.filter((e) => e.record?.startsWith('artwork:') && e.pages.length);
	const name = named.sort((a, b) => b.mentions - a.mentions)[0];
	const target = corpus.find((item) => item.key === name.record)!;
	const unnamed = corpus.find((item) => !memoir.entities.some((e) => e.record === item.key));
	const first = name.pages[0];

	await page.goto(recordPath(target));
	const section = page.locator('section', {
		has: page.getByRole('heading', { name: 'In the memoir', exact: true })
	});
	await expect(section).toContainText(name.name);
	await expect(section).toContainText('not yet');
	const button = section.getByRole('button', {
		name: `Page ${first}: passage naming ${name.name}`,
		exact: true
	});
	await button.click();
	const dialog = page.getByRole('dialog', { name: name.name });
	await expect(dialog.locator('blockquote mark').first()).toBeVisible();
	await accessible(page);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(button).toBeFocused();

	if (!unnamed) return;
	await page.goto(recordPath(unnamed));
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'In the memoir', exact: true })).toHaveCount(0);
});

test('works the book names without a record are listed, and /missing/ leads to them', async ({
	page
}) => {
	const recorded = new Set(corpus.map((item) => item.key));
	const unrecorded = ofType('artwork').filter((e) => !(e.record && recorded.has(e.record)));
	await page.goto('/missing/');
	await page.getByRole('link', { name: 'works named in the memoir', exact: true }).click();
	await expect(page).toHaveURL(/\/memoir\/#unrecorded$/);
	const section = page.locator('#unrecorded');
	await expect(
		section.getByRole('heading', { name: 'Not yet in the collection' })
	).toBeInViewport();
	await expect(section.locator('.works > li')).toHaveCount(unrecorded.length);
	await expect(section).toContainText(`names ${unrecorded.length} works`);
	const dated = unrecorded.find((e) => e.years?.length && e.pages.length);
	if (dated) {
		const item = section.locator('.works > li', { hasText: dated.name });
		await expect(item).toContainText(dated.years!.join(', '));
		await item
			.getByRole('button', { name: `Page ${dated.pages[0]}: passage naming ${dated.name}` })
			.click();
		await expect(
			page.getByRole('dialog', { name: dated.name }).locator('blockquote mark').first()
		).toBeVisible();
	}
	await expect(section.getByRole('link', { name: 'write to the research team' })).toHaveAttribute(
		'href',
		/^mailto:/
	);
});

test('choosing a place lists who and what the book names in the same passages', async ({
	page
}) => {
	const kinds = ['person', 'exhibition', 'artwork'];
	// The place sharing passages with the most people, exhibitions and works.
	const companions = (placeId: string) => {
		const own = new Set((passages.entities[placeId] ?? []).map((p) => p.p));
		return memoir.entities.filter(
			(e) => kinds.includes(e.type) && (passages.entities[e.id] ?? []).some((p) => own.has(p.p))
		);
	};
	const place = ofType('place')
		.map((p) => ({ place: p, with: companions(p.id) }))
		.sort((a, b) => b.with.length - a.with.length)[0];
	const person = place.with.find((e) => e.type === 'person');

	await page.goto('/memoir/');
	await expect(page.getByRole('navigation', { name: 'Pages of people' })).toBeVisible();
	await page.getByRole('combobox', { name: 'Place', exact: true }).selectOption(place.place.id);
	const section = page.locator('#places .named-with');
	await expect(section).toContainText(
		`${place.with.length} names in the same passages as ${place.place.name}`
	);
	await expect(section.locator('li')).toHaveCount(place.with.length);
	await expect(
		page.locator('#places').getByRole('status').filter({ hasText: 'in the same passages' })
	).toHaveText(`${place.with.length} names in the same passages as ${place.place.name}.`);
	if (person) {
		await section
			.locator('li', { hasText: person.name })
			.getByRole('button', { name: new RegExp(`passage naming ${person.name}`, 'i') })
			.first()
			.click();
		await expect(page.getByRole('dialog', { name: person.name })).toBeVisible();
		await page.keyboard.press('Escape');
	}
	await accessible(page);
});

test('a page number beside a place opens the paragraph naming both', async ({ page }) => {
	// A name whose first paragraph on a shared page does not name the place, so
	// the dialog must skip it. Found in the data; without one there is nothing to check.
	const pagesOf = (p: string) => passages.paragraphs[p].pages;
	const kinds = ['person', 'exhibition', 'artwork'];
	const find = () => {
		for (const place of ofType('place')) {
			const own = new Set((passages.entities[place.id] ?? []).map((p) => p.p));
			for (const name of memoir.entities.filter((e) => kinds.includes(e.type))) {
				const list = passages.entities[name.id] ?? [];
				const shared = list.filter((p) => own.has(p.p));
				// The list shows six page buttons before "more".
				const pages = [...new Set(shared.flatMap((p) => pagesOf(p.p)))]
					.sort((a, b) => a - b)
					.slice(0, 6);
				for (const printed of pages) {
					const first = list.findIndex((p) => pagesOf(p.p).includes(printed));
					const at = list.findIndex((p) => own.has(p.p) && pagesOf(p.p).includes(printed));
					if (first !== at) return { place, name, printed, at, total: list.length };
				}
			}
		}
	};
	const found = find();
	test.skip(!found, 'no name has an unshared paragraph first on a shared page');
	const { place, name, printed, at, total } = found!;

	await page.goto('/memoir/');
	await expect(page.getByRole('navigation', { name: 'Pages of people' })).toBeVisible();
	await page.getByRole('combobox', { name: 'Place', exact: true }).selectOption(place.id);
	await page
		.locator('#places .named-with')
		.getByRole('button', { name: `Page ${printed}: passage naming ${name.name}`, exact: true })
		.click();
	const dialog = page.getByRole('dialog', { name: name.name });
	await expect(
		dialog.getByRole('navigation', { name: `Passages naming ${name.name}` }).getByRole('status')
	).toHaveText(`Passage ${at + 1} of ${total}`);
});

test('the exhibition itinerary steps through the decades', async ({ page }) => {
	const decadeOf = (e: { years?: number[] }) => Math.floor(e.years![0] / 10) * 10;
	const dated = ofType('exhibition').filter((e) => e.years?.length);
	const decades = [...new Set(dated.map(decadeOf))].sort((a, b) => a - b);
	await page.goto('/memoir/');
	const stepper = page.getByRole('group', { name: 'Itinerary by decade' });
	const summary = page.locator('#exhibitions .summary');
	const shows = (decade: number) => dated.filter((e) => decadeOf(e) === decade).length;
	const label = (n: number) => `${n} ${n === 1 ? 'exhibition' : 'exhibitions'}`;
	await expect(stepper.getByRole('button', { name: `${decades[0]}s` })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(stepper.getByRole('button', { name: 'Previous decade' })).toBeDisabled();
	await expect(summary).toContainText(`${decades[0]}s: ${label(shows(decades[0]))}`);
	await stepper.getByRole('button', { name: 'Next decade' }).click();
	await expect(stepper.getByRole('button', { name: `${decades[1]}s` })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(summary).toContainText(`${decades[1]}s: ${label(shows(decades[1]))}`);
	const last = decades.at(-1)!;
	await stepper.getByRole('button', { name: `${last}s` }).click();
	await expect(stepper.getByRole('button', { name: 'Next decade' })).toBeDisabled();
	await expect(summary).toContainText(`${last}s: ${label(shows(last))}`);
});

test('switching between places on the memoir map keeps the popup populated', async ({
	page,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Deterministic WebGL worker coverage runs in Chromium.');
	const mapped = ofType('place').filter(
		(e) => e.lat !== undefined && ['city', 'district', 'street', 'site'].includes(e.level ?? '')
	);
	const [first, second] = mapped;
	await page.route('**/voyager-gl-style/style.json', (route) =>
		route.fulfill({
			json: {
				version: 8,
				sources: {},
				layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eeeeee' } }]
			}
		})
	);
	await page.goto('/memoir/');
	const select = page.getByRole('combobox', { name: 'Place', exact: true });
	await select.scrollIntoViewIfNeeded();
	await expect(page.locator('#places .memoir-map .status')).toHaveCount(0, { timeout: 20000 });
	await select.selectOption(first.id);
	const popup = page.locator('#places .memoir-popup');
	await expect(popup.locator('.popup-name')).toHaveText(first.name);
	await expect(popup.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
	await select.selectOption(second.id);
	await expect(popup.locator('.popup-name')).toHaveText(second.name);
	await expect(popup.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
});
