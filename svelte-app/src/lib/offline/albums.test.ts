import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { artworks } from '#lib/data/artworks.js';
import { entryImages, entryKey, entryPath, type Entry } from '#lib/utils/collection.js';
import { albumMarker, entryCacheName, IMAGE_CACHE, SAVED_ALBUMS } from './keys';
import { albumAssets, albumAvailable, removeAlbum, saveAlbum } from './client';

vi.mock('./register', () => ({ registerSW: vi.fn() }));

const ORIGIN = 'https://example.org';
const BUILD = 'this-build';
/** Cache Storage, as far as the client uses it. */
class FakeCache {
	entries = new Map<string, Response>();
	private key = (request: string | Request) =>
		new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
	match = async (request: string | Request) => this.entries.get(this.key(request))?.clone();
	put = async (request: string | Request, response: Response) =>
		void this.entries.set(this.key(request), response);
	delete = async (request: string | Request) => this.entries.delete(this.key(request));
	keys = async () => [...this.entries.keys()].map((url) => new Request(url));
}
let stores: Map<string, FakeCache>;
let fetched: string[];
let broken: Set<string>;
let build: string;
const open = (name: string) => {
	if (!stores.has(name)) stores.set(name, new FakeCache());
	return stores.get(name)!;
};
const image = () => new Response('image', { headers: { 'Content-Type': 'image/webp' } });
const savedPaths = () =>
	[...open(SAVED_ALBUMS).entries.keys()].map((url) => url.slice(ORIGIN.length)).sort();

beforeEach(() => {
	stores = new Map();
	fetched = [];
	broken = new Set();
	build = BUILD;
	vi.stubGlobal('__BUILD_ID__', BUILD);
	vi.stubGlobal('location', { origin: ORIGIN });
	vi.stubGlobal('navigator', {
		serviceWorker: { ready: Promise.resolve() },
		storage: { persisted: async () => true }
	});
	vi.stubGlobal('caches', {
		open: async (name: string) => open(name),
		has: async (name: string) => stores.has(name)
	});
	vi.stubGlobal('window', { caches: {} });
	vi.stubGlobal('fetch', async (path: string) => {
		fetched.push(path);
		if (broken.has(path)) return new Response('', { status: 503 });
		return path.startsWith('/images/')
			? image()
			: new Response(`<meta name="collection-build" content="${build}" />`);
	});
});
afterEach(() => vi.unstubAllGlobals());

const albums = artworks.filter((item) => entryImages(item).length > 1);
const entry: Entry = albums[0];
const other = { ...albums[1], images: [entry.images[0], albums[1].images[0]] } as Entry;
const save = (item: Entry) => saveAlbum(item, () => {});

describe('saving an album', () => {
	it('stores its page and every image, and reports progress to the end', async () => {
		const progress: number[] = [];
		await saveAlbum(entry, (done) => progress.push(done));
		const assets = albumAssets(entry);
		expect(progress.at(-1)).toBe(assets.length);
		expect(savedPaths()).toEqual([...assets, albumMarker(entryKey(entry))].sort());
		expect(await open(entryCacheName(BUILD)).match(entryPath(entry))).toBeDefined();
		expect(await albumAvailable(entry)).toBe(true);
	});
	it('moves images already viewed instead of downloading them again', async () => {
		const [viewed] = albumAssets(entry);
		await open(IMAGE_CACHE).put(viewed, image());
		await save(entry);
		expect(fetched).not.toContain(viewed);
		expect(await open(IMAGE_CACHE).match(viewed)).toBeUndefined();
	});
	it('fails when an image does not arrive, and resumes where it stopped', async () => {
		const assets = albumAssets(entry);
		broken.add(assets.at(-1)!);
		await expect(save(entry)).rejects.toThrow('An image could not be saved');
		expect(await albumAvailable(entry)).toBe(false);
		broken.clear();
		fetched = [];
		await save(entry);
		expect(fetched).toEqual([assets.at(-1)]);
		expect(await albumAvailable(entry)).toBe(true);
	});
	it('refuses a page of another build', async () => {
		build = 'next-build';
		await expect(save(entry)).rejects.toThrow('This collection has been updated');
	});
	it('releases images the album no longer shows', async () => {
		await save(entry);
		const smaller = { ...entry, images: entry.images.slice(0, 1) } as Entry;
		await save(smaller);
		expect(savedPaths()).toEqual([...albumAssets(smaller), albumMarker(entryKey(entry))].sort());
	});
});

describe('removing an album', () => {
	it('keeps an image that another saved album shows', async () => {
		await save(entry);
		await save(other);
		await removeAlbum(entry);
		expect(await albumAvailable(entry)).toBe(false);
		expect(await albumAvailable(other)).toBe(true);
		await removeAlbum(other);
		expect(savedPaths()).toEqual([]);
	});
});

it('reports an album as missing once the browser dropped one of its images', async () => {
	await save(entry);
	await open(SAVED_ALBUMS).delete(albumAssets(entry)[0]);
	expect(await albumAvailable(entry)).toBe(false);
});
