/**
 * Writes src/lib/data/people-relations.json: for each collection record, the
 * People profiles that list it in `relatedEntries`, in source-document order.
 * Record pages import this small index rather than every profile.
 *
 *   npm run data:relations           rewrite the file after editing a profile
 *   node scripts/people-relations.mjs --check
 *                                    fail if the file is out of date (validate:data)
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { createServer } from 'vite';

const FILE = fileURLToPath(new URL('../src/lib/data/people-relations.json', import.meta.url));
const check = process.argv.includes('--check');

/** @param {{ slug: string; name: string; relatedEntries: string[] }[]} people */
function deriveRelations(people) {
	/** @type {Record<string, { slug: string; name: string }[]>} */
	const relations = {};
	for (const person of people)
		for (const key of person.relatedEntries)
			(relations[key] ??= []).push({ slug: person.slug, name: person.name });
	return Object.fromEntries(Object.entries(relations).sort(([a], [b]) => a.localeCompare(b, 'en')));
}

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
	const { people } = await server.ssrLoadModule('/src/lib/data/people.ts');
	const relations = JSON.stringify(deriveRelations(people));
	const current = await readFile(FILE, 'utf8').catch(() => '');
	// Compare the data, not its layout: the formatting is Prettier's to check, and
	// a copy of the project without .prettierrc (test:upgrade) formats differently.
	let upToDate = false;
	try {
		upToDate = JSON.stringify(JSON.parse(current)) === relations;
	} catch {
		// Missing or unreadable: out of date.
	}
	if (check) {
		if (!upToDate) {
			console.error(
				'people-relations.json does not match the relatedEntries of the People profiles. Run: npm run data:relations'
			);
			process.exitCode = 1;
		} else console.log('People relations: people-relations.json is up to date.');
	} else if (upToDate) {
		console.log('people-relations.json is already up to date.');
	} else {
		const options = { ...(await resolveConfig(FILE)), filepath: FILE };
		await writeFile(FILE, await format(relations, options));
		console.log('Wrote src/lib/data/people-relations.json.');
	}
} finally {
	await server.close();
}
