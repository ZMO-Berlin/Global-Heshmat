import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The browser jobs run in Microsoft's Playwright image, which must match the
// locked @playwright/test: a dependency bump that forgets the image fails here,
// with the fix in the message, rather than as a browser-launch error in CI.
const workflow = readFileSync(
	new URL('../../../.github/workflows/ci.yml', import.meta.url),
	'utf8'
);
const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));

test('the CI Playwright image matches the locked @playwright/test', () => {
	const locked = lock.packages['node_modules/@playwright/test'].version;
	const tags = [...workflow.matchAll(/mcr\.microsoft\.com\/playwright:v([^\s-]+)-\w+/g)].map(
		(match) => match[1]
	);
	assert.equal(tags.length, 1, 'Define the Playwright image once in ci.yml (&playwright-image).');
	assert.equal(
		tags[0],
		locked,
		`ci.yml uses the Playwright image v${tags[0]}, but package-lock.json locks @playwright/test ${locked}: ` +
			`set the &playwright-image tag in .github/workflows/ci.yml to v${locked}.`
	);
	const jobs = workflow.match(/^\s+image: \*playwright-image$/gm)?.length ?? 0;
	assert.ok(jobs >= 1, 'The other browser jobs reuse the image with `image: *playwright-image`.');
});
