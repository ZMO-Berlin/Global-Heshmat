import { imageStem, scaledSize, type ManifestEntry } from '#lib/media/variants.js';
import manifest from '#lib/data/image-manifest.json';
import { coverImage } from './collection';
type Variant = 'thumb' | 'preview' | 'web' | 'full';
type Dimensions = { width: number; height: number };
const images = manifest as unknown as Record<string, ManifestEntry>;
const stem = imageStem;
function url(src: string, variant: Variant): string {
	const name = stem(src);
	// Interior commas are valid in srcset URLs. Keep them literal so SvelteKit's
	// decodeURI-based prerender crawler can match the static filename.
	const path = `/images/${variant}/${encodeURIComponent(name).replace(/%2C/g, ',')}.webp`;
	// The content version lets caches keep an image until it actually changes.
	const version = images[name]?.v;
	return version ? `${path}?v=${version}` : path;
}
export const thumbUrl = (src: string) => url(src, 'thumb');
export const webUrl = (src: string) => url(src, 'web');
export const fullUrl = (src: string) => url(src, 'full');
function entry(src: string): ManifestEntry {
	const found = images[stem(src)];
	if (!found) throw new Error(`Missing media metadata: ${src}`);
	return found;
}
export function imageDimensions(src: string, variant: Variant = 'web'): Dimensions {
	const { size, exact } = entry(src);
	const [width, height] = exact?.[variant] ?? scaledSize(size, variant);
	return { width, height };
}
/** What the image takes in a saved album: its thumbnail and its reading size. */
export const savedImageBytes = (src: string): number => entry(src).saved;
function candidates(src: string, variants: Variant[]): string {
	const widths = new Map<number, string>();
	for (const variant of variants) {
		const { width } = imageDimensions(src, variant);
		if (!widths.has(width)) widths.set(width, url(src, variant));
	}
	return [...widths].map(([width, source]) => `${source} ${width}w`).join(', ');
}
export const srcSet = (src: string) => candidates(src, ['preview', 'web', 'full']);
// Cards and Photos-mode tiles stop at the 800px preview: their slots are at
// most ~350 CSS px, so a 3x phone would otherwise fetch 1200px web files for
// every cover (about 2.4x the bytes) for no visible gain.
export const cardSrcSet = (src: string) => candidates(src, ['thumb', 'preview']);
export function leadImage(item: Parameters<typeof coverImage>[0]): string | undefined {
	return coverImage(item)?.src;
}
