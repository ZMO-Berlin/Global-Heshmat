/** Derivative geometry shared by the encoder, manifest checks and browser. */
export const VARIANTS = [
	{ dir: 'thumb', size: 400, quality: 75 },
	{ dir: 'preview', size: 800, quality: 72 },
	{ dir: 'web', size: 1200, quality: 80 },
	{ dir: 'full', size: 2000, quality: 80 }
];
/** @param {string} file */
export const imageStem = (file) => file.normalize('NFC').replace(/\.[^./\\]+$/, '');
/** @param {string[]} files */
export function assertUniqueStems(files) {
	const seen = new Map();
	for (const file of files) {
		const key = imageStem(file).toLocaleLowerCase('en');
		if (seen.has(key)) throw new Error(`Image filename collision: ${seen.get(key)} and ${file}`);
		seen.set(key, file);
	}
}

/** @typedef {[width: number, height: number]} Size */
/**
 * One image in src/lib/data/image-manifest.json. Every page downloads that file,
 * so it holds the full variant's size only; the smaller ones follow from it.
 * @typedef {object} ManifestEntry
 * @property {string} v hash of the variants' content, the ?v= of their URLs
 * @property {Size} size of the full variant
 * @property {number} saved bytes an offline album takes for it (thumb and web)
 * @property {Record<string, Size>} [exact] variants a pixel off the calculated size
 */
/**
 * A smaller variant's size, calculated from the full one. The encoder rounds from
 * the original instead, so now and then a side differs by a pixel: see `exact`.
 * @param {Size} full
 * @param {string} dir
 * @returns {Size}
 */
export function scaledSize([width, height], dir) {
	const limit = VARIANTS.find((variant) => variant.dir === dir)?.size ?? 0;
	const scale = Math.min(1, limit / Math.max(width, height));
	return [Math.round(width * scale), Math.round(height * scale)];
}
