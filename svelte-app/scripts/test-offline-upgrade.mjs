/** Exercise two actual build generations on one origin without modifying the release artifacts. */
import { mkdtemp, cp, symlink, rm, readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'heshmat-upgrade-'));
const originalBuild = join(root, 'build');
const originalExport = JSON.parse(await readFile(join(originalBuild, 'collection.json'), 'utf8'));
const originalVersion = originalExport.build;
// The museum album, by its permanent key: editors change its slug, title and photos.
const museum = originalExport.records.find((record) => record.key === 'artwork:3');
if (!museum) throw new Error('artwork:3 is missing from the built collection.');
// Another record, never opened before the offline check below.
const unvisited = originalExport.records.find((record) => record.key === 'artwork:32');
if (!unvisited) throw new Error('artwork:32 is missing from the built collection.');
let browser;
let server;
try {
	// The second project shares only read-only dependencies and static assets.
	// Build B must never rewrite files that a release or another test will serve.
	for (const path of [
		'src',
		'scripts',
		'package.json',
		'package-lock.json',
		'vite.config.ts',
		'tsconfig.json'
	]) {
		await cp(join(root, path), join(temporary, path), { recursive: true });
	}
	const linkType = process.platform === 'win32' ? 'junction' : 'dir';
	await symlink(join(root, 'node_modules'), join(temporary, 'node_modules'), linkType);
	await symlink(join(root, 'static'), join(temporary, 'static'), linkType);
	const npmCli = process.env.npm_execpath;
	if (!npmCli) throw new Error('Run this test with npm run test:upgrade.');
	const secondBuild = spawn(process.execPath, [npmCli, 'run', 'build'], {
		cwd: temporary,
		env: { ...process.env, GITHUB_SHA: 'offline-upgrade-fixture-b' },
		stdio: 'pipe'
	});
	let buildLog = '';
	secondBuild.stdout.on('data', (value) => {
		buildLog += value;
	});
	secondBuild.stderr.on('data', (value) => {
		buildLog += value;
	});
	await new Promise((done, reject) => {
		secondBuild.on('error', reject);
		secondBuild.on('exit', (code) => (code === 0 ? done() : reject(new Error(buildLog))));
	});
	const versions = await Promise.all(
		[originalBuild, join(temporary, 'build')].map(
			async (dir) => JSON.parse(await readFile(join(dir, 'collection.json'), 'utf8')).build
		)
	);
	expect(versions[0]).not.toBe(versions[1]);
	let activeRoot = originalBuild;
	const types = {
		'.html': 'text/html',
		'.js': 'text/javascript',
		'.css': 'text/css',
		'.json': 'application/json',
		'.webmanifest': 'application/manifest+json',
		'.woff2': 'font/woff2',
		'.webp': 'image/webp',
		'.png': 'image/png',
		'.svg': 'image/svg+xml'
	};
	server = createServer(async (request, response) => {
		const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
		const file = resolve(activeRoot, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
		const relativePath = relative(activeRoot, file);
		if (isAbsolute(relativePath) || relativePath === '..' || relativePath.startsWith(`..${sep}`)) {
			response.writeHead(400);
			response.end();
			return;
		}
		try {
			if (!(await stat(file)).isFile()) throw new Error('not a file');
			response.writeHead(200, {
				'Content-Type': types[extname(file)] ?? 'application/octet-stream',
				'Cache-Control': 'no-store'
			});
			createReadStream(file).pipe(response);
		} catch {
			response.writeHead(404);
			response.end('not found');
		}
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const origin = `http://127.0.0.1:${server.address().port}`;
	browser = await chromium.launch({
		executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
		args: process.env.PLAYWRIGHT_CHROMIUM_ARGS
			? JSON.parse(process.env.PLAYWRIGHT_CHROMIUM_ARGS)
			: undefined
	});
	const context = await browser.newContext();
	const page = await context.newPage();
	const album = new URL(museum.url).pathname;
	await page.goto(origin + album);
	await page.getByText('Use this album offline', { exact: true }).click();
	await page.getByRole('button', { name: 'Save album offline', exact: true }).click();
	await expect(page.getByText('Album saved on this device.', { exact: true })).toBeVisible({
		timeout: 30000
	});
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect
		.poll(() =>
			page.evaluate(
				async ([version, path]) =>
					!!(await (await caches.open(`entry-pages-${version}`)).match(path)),
				[versions[0], album]
			)
		)
		.toBe(true);
	const build = (tab) => tab.locator('meta[name="collection-build"]');
	const menu = (tab) => tab.getByRole('navigation', { name: 'Main' });
	// Read on, away from the album: an update must not disturb this page.
	await menu(page)
		.getByRole('link', { name: /^Trails/ })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Trails' })).toBeVisible();
	await page.evaluate(() => {
		window.sameDocument = true;
		document.querySelector('.research-page').scrollTop = 1200;
	});
	activeRoot = join(temporary, 'build');
	await page.evaluate(async () => {
		const registration = await navigator.serviceWorker.getRegistration();
		await registration.update();
	});
	await expect
		.poll(
			() =>
				page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state),
			{ timeout: 30000 }
		)
		.toBe('installed');
	const reading = () =>
		page.evaluate(() => [window.sameDocument, document.querySelector('.research-page').scrollTop]);
	expect(await reading()).toEqual([true, 1200]);
	// A page opened while the update waits takes it at once...
	const second = await context.newPage();
	await second.goto(origin + '/collection/');
	await expect(build(second)).toHaveAttribute('content', versions[1], { timeout: 30000 });
	await second.close();
	// ...the page being read stays as it is, and joins with the next section.
	expect(await reading()).toEqual([true, 1200]);
	await expect(build(page)).toHaveAttribute('content', versions[0]);
	await menu(page)
		.getByRole('link', { name: /^Memoir/ })
		.click();
	await expect(build(page)).toHaveAttribute('content', versions[1], { timeout: 30000 });
	await expect(page).toHaveURL(origin + '/memoir/');
	await page.goto(origin + album);
	await expect(
		page.getByRole('button', { name: 'View image full screen', exact: true })
	).toBeEnabled();
	await expect(async () => {
		const names = await page.evaluate(async () =>
			(await caches.keys()).filter((name) => name.startsWith('entry-pages-'))
		);
		expect(names).not.toContain(`entry-pages-${versions[0]}`);
	}).toPass({ timeout: 15000 });
	// The new worker re-fetched the saved album's page for its own build before
	// retiring the old one; the album's images were kept, not downloaded again.
	await expect
		.poll(() =>
			page.evaluate(
				async ([version, path]) =>
					!!(await (await caches.open(`entry-pages-${version}`)).match(path)),
				[versions[1], album]
			)
		)
		.toBe(true);
	const savedImages = await page.evaluate(
		async () =>
			(await (await caches.open('saved-albums-v1')).keys()).filter((request) =>
				new URL(request.url).pathname.startsWith('/images/')
			).length
	);
	expect(savedImages).toBeGreaterThan(0);
	await page.goto(origin + '/fieldbook/');
	await expect(page.locator('.fieldbook-list')).toContainText(museum.name);
	await expect(page.locator('.fieldbook-list')).toContainText('Available offline');
	await page.goto(origin + '/collection/');
	await context.setOffline(true);
	await page.goto(origin + album);
	// The album's page was refreshed for the new build just above: offline it
	// must open from that copy, never fall back to the /offline/ page.
	await expect(page.locator('meta[name="collection-build"]')).toHaveAttribute(
		'content',
		versions[1]
	);
	await expect(
		page.getByRole('button', { name: 'View image full screen', exact: true })
	).toBeEnabled();
	await page.goto(origin + new URL(unvisited.url).pathname);
	await expect(
		page.getByRole('heading', { name: 'This entry is not available offline yet' })
	).toBeVisible();
	await page.goto(origin + '/collection/');
	await expect(page.locator('.collection-page')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Photos', exact: true })).toBeEnabled();
	await context.setOffline(false);
	await page.goto(origin + album);
	await expect
		.poll(() =>
			page.evaluate(
				async ([version, path]) =>
					!!(await (await caches.open(`entry-pages-${version}`)).match(path)),
				[versions[1], album]
			)
		)
		.toBe(true);
	await context.setOffline(true);
	await page.reload();
	await expect(page.locator('.gallery-counter')).toHaveText(`1 / ${museum.images.length}`);
	await expect(
		page.getByRole('button', { name: 'View image full screen', exact: true })
	).toBeEnabled();
	console.log(
		`Offline upgrade passed: ${versions[0]} → ${versions[1]}; the page being read was left alone, old HTML retired, saved album kept its images and refreshed its page, new shell works offline.`
	);
} finally {
	await browser?.close();
	if (server) await new Promise((resolve) => server.close(resolve));
	await rm(temporary, { recursive: true, force: true });
}

expect(JSON.parse(await readFile(join(originalBuild, 'collection.json'), 'utf8')).build).toBe(
	originalVersion
);
