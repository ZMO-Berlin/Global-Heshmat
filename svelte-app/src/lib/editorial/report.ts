import { entries } from '#lib/data/entries.js';
import { people, peopleContexts } from '#lib/data/people.js';
import { validateContexts, validateEntry, validatePerson } from './validate';
export function editorialReport() {
	const issues = [
		...entries.flatMap((item) => validateEntry(item)),
		...people.flatMap((person) => validatePerson(person)),
		...validateContexts(peopleContexts, new Set(people.map((person) => person.slug)))
	];
	return {
		generatedOn: new Date().toISOString(),
		records: entries.length + people.length,
		errors: issues.filter((issue) => issue.severity === 'error'),
		warnings: issues.filter((issue) => issue.severity === 'warning')
	};
}
