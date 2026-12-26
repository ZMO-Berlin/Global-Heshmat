import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false }));

const THIS_BUILD = 'this-build';
/** A worker of some build, which answers and takes over like src/service-worker/. */
class FakeWorker extends EventTarget {
	state = 'installed';
	messages: string[] = [];
	constructor(
		readonly version: string,
		private container: FakeContainer
	) {
		super();
	}
	postMessage({ type }: { type: string }, [port]: MessagePort[] = []) {
		this.messages.push(type);
		if (type === 'GET_VERSION') port.postMessage(this.version);
		if (type === 'SKIP_WAITING') this.container.control(this);
	}
}
class FakeRegistration extends EventTarget {
	waiting: FakeWorker | null = null;
	installing: FakeWorker | null = null;
	install(worker: FakeWorker) {
		this.installing = worker;
		this.dispatchEvent(new Event('updatefound'));
		this.installing = null;
		this.waiting = worker;
		worker.dispatchEvent(new Event('statechange'));
	}
}
class FakeContainer extends EventTarget {
	controller: FakeWorker | null = null;
	registration = new FakeRegistration();
	register = vi.fn(async () => this.registration);
	getRegistration = async () => this.registration;
	control(worker: FakeWorker) {
		worker.state = 'activated';
		this.controller = worker;
		this.dispatchEvent(new Event('controllerchange'));
	}
}

let container: FakeContainer;
let location: { reload: ReturnType<typeof vi.fn>; assign: ReturnType<typeof vi.fn> };
/** A fresh module per test: it holds one page's state. */
async function load() {
	vi.resetModules();
	return import('./register');
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
const url = new URL('https://example.org/memoir?from=menu#places');
const canonical = new URL('https://example.org/memoir/?from=menu#places');

beforeEach(() => {
	container = new FakeContainer();
	container.controller = new FakeWorker(THIS_BUILD, container);
	location = { reload: vi.fn(), assign: vi.fn() };
	vi.stubGlobal('__BUILD_ID__', THIS_BUILD);
	vi.stubGlobal('navigator', { serviceWorker: container });
	vi.stubGlobal('location', location);
});
afterEach(() => vi.unstubAllGlobals());

describe('an update that installs while a page is read', () => {
	it('waits, and takes effect with the next move to another section', async () => {
		const { registerSW, updateBefore } = await load();
		registerSW();
		await settled();
		expect(updateBefore(url)).toBe(false);
		const next = new FakeWorker('next-build', container);
		container.registration.install(next);
		await settled();
		expect(next.messages).toEqual(['GET_VERSION']);
		expect(location.reload).not.toHaveBeenCalled();

		expect(updateBefore(url)).toBe(true);
		await settled();
		expect(next.messages).toContain('SKIP_WAITING');
		expect(location.assign).toHaveBeenCalledWith(canonical);
	});
	it('takes over quietly when the page is already of the new build', async () => {
		container.controller = new FakeWorker('old-build', container);
		const { registerSW, updateBefore } = await load();
		registerSW();
		await settled();
		container.registration.install(new FakeWorker(THIS_BUILD, container));
		await settled();
		expect(container.controller.version).toBe(THIS_BUILD);
		expect(location.reload).not.toHaveBeenCalled();
		expect(updateBefore(url)).toBe(false);
	});
	it('catches an update that finished installing before registerSW attached', async () => {
		const { updateOnLoad, registerSW, updateBefore } = await load();
		await updateOnLoad();
		const next = new FakeWorker('next-build', container);
		container.registration.install(next);
		registerSW();
		await settled();
		expect(next.messages).toEqual(['GET_VERSION']);
		expect(location.reload).not.toHaveBeenCalled();
		expect(updateBefore(url)).toBe(true);
		await settled();
		expect(next.messages).toContain('SKIP_WAITING');
		expect(location.assign).toHaveBeenCalledWith(canonical);
	});
	it('catches an update already installing when registerSW attaches', async () => {
		const { updateOnLoad, registerSW, updateBefore } = await load();
		await updateOnLoad();
		const next = new FakeWorker('next-build', container);
		next.state = 'installing';
		container.registration.installing = next;
		registerSW();
		await settled();
		next.state = 'installed';
		container.registration.installing = null;
		container.registration.waiting = next;
		next.dispatchEvent(new Event('statechange'));
		await settled();
		expect(updateBefore(url)).toBe(true);
		await settled();
		expect(location.assign).toHaveBeenCalledWith(canonical);
	});
	it('catches a cross-tab controller change during the delay before registerSW', async () => {
		const { updateOnLoad, reloadIfOutdated, updateBefore } = await load();
		await updateOnLoad();
		container.control(new FakeWorker('next-build', container));
		await settled();
		expect(reloadIfOutdated()).toBe(true);
		expect(location.reload).toHaveBeenCalledOnce();
		expect(updateBefore(url)).toBe(true);
	});
});

describe('an update another tab took', () => {
	it('does not reload the page, but the next section loads as a new document', async () => {
		const { registerSW, updateBefore } = await load();
		registerSW();
		await settled();
		container.control(new FakeWorker('next-build', container));
		await settled();
		expect(location.reload).not.toHaveBeenCalled();
		expect(updateBefore(url)).toBe(true);
		await settled();
		expect(location.assign).toHaveBeenCalledWith(canonical);
	});
	it('does not wait for a worker that is already in charge', async () => {
		const { registerSW, updateBefore } = await load();
		registerSW();
		await settled();
		const next = new FakeWorker('next-build', container);
		container.registration.install(next);
		await settled();
		container.control(next);
		await settled();
		expect(updateBefore(url)).toBe(true);
		await settled();
		expect(next.messages).not.toContain('SKIP_WAITING');
		expect(location.assign).toHaveBeenCalledWith(canonical);
	});
	it('reloads only when a reader asks again for a part that is gone', async () => {
		const { registerSW, reloadIfOutdated } = await load();
		registerSW();
		await settled();
		expect(reloadIfOutdated()).toBe(false);
		expect(location.reload).not.toHaveBeenCalled();
		container.control(new FakeWorker('next-build', container));
		await settled();
		expect(location.reload).not.toHaveBeenCalled();
		expect(reloadIfOutdated()).toBe(true);
		expect(location.reload).toHaveBeenCalledOnce();
	});
});

describe('a page loaded while an update waits', () => {
	it('takes the update at once', async () => {
		const next = new FakeWorker('next-build', container);
		container.registration.waiting = next;
		const { updateOnLoad } = await load();
		await updateOnLoad();
		expect(next.messages).toContain('SKIP_WAITING');
		expect(location.reload).toHaveBeenCalledOnce();
	});
	it('does nothing on a first visit', async () => {
		container.controller = null;
		const { updateOnLoad, registerSW, updateBefore } = await load();
		await updateOnLoad();
		registerSW();
		await settled();
		container.control(new FakeWorker(THIS_BUILD, container));
		await settled();
		expect(location.reload).not.toHaveBeenCalled();
		expect(updateBefore(url)).toBe(false);
	});
});

it('registers once, and again only after a failure', async () => {
	container.register.mockRejectedValueOnce(new Error('offline'));
	const { registerSW } = await load();
	registerSW();
	await settled();
	registerSW();
	registerSW();
	await settled();
	expect(container.register).toHaveBeenCalledTimes(2);
});
