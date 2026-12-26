import { dev } from '$app/env';

/**
 * Registers the Workbox worker built from src/service-worker/ at /sw.js and
 * brings the site up to date without interrupting a reader: no toast, and no
 * reload of the page being read.
 *
 * A new build's worker installs in the background and waits, so the open page
 * keeps the files of its own build. It takes over
 * - when a page is loaded while it waits (the next visit, or a reload), or
 * - when a menu link leads from one section of the site to another
 *   (`updateBefore`, called by the layout), which then loads as a new document.
 * Closing every tab of the site has the same effect.
 */
let registration: Promise<ServiceWorkerRegistration | undefined> | undefined;
/** The next build's worker, installed and waiting. */
let waiting: ServiceWorker | undefined;
/** Another tab moved the site to a build that is not this page's. */
let outdated = false;
/** This page asked for the change of worker and handles what follows. */
let taking = false;

const TAKEOVER_TIMEOUT_MS = 3000;

function send<T>(worker: ServiceWorker, type: string): Promise<T | undefined> {
	return new Promise((resolve) => {
		const { port1, port2 } = new MessageChannel();
		port1.onmessage = (event) => resolve(event.data as T);
		// A worker from before these messages never answers.
		setTimeout(() => resolve(undefined), 1000);
		worker.postMessage({ type }, [port2]);
	});
}
const isThisBuild = async (worker: ServiceWorker) =>
	(await send<string>(worker, 'GET_VERSION')) === __BUILD_ID__;

/** Resolves once the waiting worker controls the page, or after a short wait. */
function takeOver(worker: ServiceWorker): Promise<void> {
	taking = true;
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, TAKEOVER_TIMEOUT_MS);
		navigator.serviceWorker.addEventListener(
			'controllerchange',
			() => {
				clearTimeout(timer);
				resolve();
			},
			{ once: true }
		);
		worker.postMessage({ type: 'SKIP_WAITING' });
	});
}

/** A worker that finished installing while an older one is in charge. */
async function offer(worker: ServiceWorker, pageJustLoaded: boolean) {
	if (await isThisBuild(worker)) {
		// The network already served this build's page: only the worker is behind.
		await takeOver(worker);
		taking = false;
	} else if (pageJustLoaded) {
		await takeOver(worker);
		location.reload();
	} else waiting = worker;
}

let watchingController = false;

function watchController() {
	if (watchingController) return;
	watchingController = true;
	const { serviceWorker } = navigator;
	let controlled = !!serviceWorker.controller;
	serviceWorker.addEventListener('controllerchange', () => {
		const { controller } = serviceWorker;
		// The first worker of a first visit takes charge of its own build's page.
		if (controlled && !taking && controller)
			void isThisBuild(controller).then((same) => (outdated = !same));
		controlled = true;
	});
}

function trackInstalling(worker: ServiceWorker | null) {
	if (!worker) return;
	const { serviceWorker } = navigator;
	worker.addEventListener('statechange', () => {
		if (worker.state === 'installed' && serviceWorker.controller) void offer(worker, false);
	});
}

function watch(current: ServiceWorkerRegistration) {
	watchController();
	const { serviceWorker } = navigator;
	// A worker can finish or start installing during the delay before registerSW() runs.
	if (current.waiting && serviceWorker.controller) void offer(current.waiting, false);
	trackInstalling(current.installing);
	current.addEventListener('updatefound', () => trackInstalling(current.installing));
}

export function registerSW(): void {
	// The worker exists only in builds (`npm run build && npm run preview`).
	if (dev || !('serviceWorker' in navigator)) return;
	// Once per page, however many albums are saved. The offline client reports a
	// worker that never becomes ready; a failed registration may be retried.
	registration ??= navigator.serviceWorker
		.register('/sw.js', { scope: '/' })
		.then((current) => {
			watch(current);
			return current;
		})
		.catch(() => (registration = undefined));
}

/**
 * Called when a reader asks again for a part of the page that failed to load. If
 * the site has moved to another build, that part's file is gone and only a
 * reload brings it. Moves to other pages need no such care: SvelteKit loads the
 * target as a new document when its files are missing.
 */
export function reloadIfOutdated(): boolean {
	if (outdated) location.reload();
	return outdated;
}

/**
 * Called as soon as a page has loaded: when an update was already waiting, this
 * is the moment to take it, before anyone reads.
 */
export async function updateOnLoad(): Promise<void> {
	if (dev || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
	watchController();
	const current = await navigator.serviceWorker.getRegistration();
	if (current?.waiting) await offer(current.waiting, true);
}

/**
 * Whether a move to `url` should load it as a new document because the site was
 * updated meanwhile; if so it is on its way and the caller cancels its own.
 */
export function updateBefore(url: URL): boolean {
	const worker = waiting;
	if (!worker && !outdated) return false;
	waiting = undefined;
	// The address the page is built and stored under: menu links leave out the
	// final slash, which costs a redirect online and finds nothing offline.
	const target = new URL(url);
	if (!target.pathname.endsWith('/')) target.pathname += '/';
	// Another tab may have put the worker in charge already.
	const ready = worker?.state === 'installed' ? takeOver(worker) : Promise.resolve();
	void ready.then(() => location.assign(target));
	return true;
}
