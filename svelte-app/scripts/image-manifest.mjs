import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { VARIANTS, imageStem, assertUniqueStems, scaledSize } from './image-variants.mjs';

const defaultRoot = fileURLToPath(new URL('../', import.meta.url));
export async function generateImageManifest(
	check = false,
	{ root = defaultRoot, logger = console } = {}
) {
	const measured = {};
	// One content version per image, over all its variants: it becomes the
	// ?v= of every derivative URL, so browsers and the service worker can cache
	// an image for as long as it is unchanged, across deployments.
	const versions = {};
	for (const { dir, size } of VARIANTS) {
		const folder = join(root, 'static/images', dir);
		const files = (await readdir(folder)).filter((file) => file.endsWith('.webp')).sort();
		assertUniqueStems(files);
		for (const file of files) {
			if (file !== file.normalize('NFC')) throw new Error(`Non-NFC image filename: ${file}`);
			const source = join(folder, file);
			// Buffer input prevents libvips from retaining a file handle between watch rebuilds.
			const bytes = await readFile(source);
			const { width, height } = await sharp(bytes).metadata();
			if (!width || !height) throw new Error(`Cannot read image dimensions: ${file}`);
			if (Math.max(width, height) > size)
				throw new Error(
					`Oversized ${dir} derivative: ${file} (${width} × ${height}; maximum ${size})`
				);
			const stem = imageStem(file);
			measured[stem] ??= {};
			measured[stem][dir] = { size: [width, height], bytes: bytes.length };
			(versions[stem] ??= createHash('sha256')).update(bytes);
		}
	}
	/** @type {Record<string, import('../src/lib/media/variants.js').ManifestEntry>} */
	const manifest = {};
	for (const [stem, variants] of Object.entries(measured)) {
		if (VARIANTS.some(({ dir }) => !variants[dir]))
			throw new Error(`Incomplete derivatives: ${stem}`);
		const { size } = variants.full;
		const exact = Object.fromEntries(
			Object.entries(variants)
				.filter(([dir, variant]) => String(variant.size) !== String(scaledSize(size, dir)))
				.map(([dir, variant]) => [dir, variant.size])
		);
		manifest[stem] = {
			v: versions[stem].digest('hex').slice(0, 8),
			size,
			saved: variants.thumb.bytes + variants.web.bytes,
			...(Object.keys(exact).length && { exact })
		};
	}
	// One image per line: short, and a readable diff.
	const lines = Object.entries(manifest).map(
		([stem, entry]) => `\t${JSON.stringify(stem)}: ${JSON.stringify(entry)}`
	);
	const output = `{\n${lines.join(',\n')}\n}\n`;
	const destination = join(root, 'src/lib/data/image-manifest.json');
	if (check) {
		if ((await readFile(destination, 'utf8')).replaceAll('\r\n', '\n') !== output) {
			throw new Error('Image manifest is stale. Run npm run images:manifest.');
		}
	} else {
		await mkdir(dirname(destination), { recursive: true });
		const temporary = `${destination}.${process.pid}.tmp`;
		try {
			await writeFile(temporary, output);
			await rename(temporary, destination);
		} finally {
			await rm(temporary, { force: true });
		}
	}
	logger.log(`Image manifest: ${Object.keys(manifest).length} images verified.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	await generateImageManifest(process.argv.includes('--check'));
}
