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
	const options = { ...(await resolveConfig(FILE)), filepath: FILE };
	const expected = await format(JSON.stringify(deriveRelations(people)), options);
	const current = await readFile(FILE, 'utf8').catch(() => '');
	if (check) {
		if (current.replace(/\r\n/g, '\n') !== expected) {
			console.error(
				'people-relations.json does not match the relatedEntries of the People profiles. Run: npm run data:relations'
			);
			process.exitCode = 1;
		} else console.log('People relations: people-relations.json is up to date.');
	} else if (current.replace(/\r\n/g, '\n') === expected) {
		console.log('people-relations.json is already up to date.');
	} else {
		await writeFile(FILE, expected);
		console.log('Wrote src/lib/data/people-relations.json.');
	}
} finally {
	await server.close();
}
