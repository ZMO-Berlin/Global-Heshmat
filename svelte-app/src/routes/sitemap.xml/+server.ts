import { entries } from '#lib/data/entries.js';
import { people } from '#lib/data/people.js';
import { SITE_URL } from '#lib/config.js';
import { entryPath } from '#lib/utils/collection.js';
import { personPath } from '#lib/utils/people.js';
import { escapeXml } from '#lib/utils/xml.js';

// Prerender so the file is written once at build time and served as a
// static asset, not regenerated per request.
export const prerender = true;

// Addresses only: search engines ignore <priority> and <changefreq>, and no
// record has a reliable date of last change to offer as <lastmod>.
const PAGES = ['/', '/collection/', '/people/', '/trails/', '/memoir/', '/missing/'];

export function GET(): Response {
	const paths = [
		...PAGES,
		...people.map((person) => personPath(person.slug)),
		...entries.map(entryPath)
	];
	const body =
		`<?xml version="1.0" encoding="UTF-8"?>\n` +
		`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
		paths.map((path) => `  <url><loc>${escapeXml(SITE_URL + path)}</loc></url>`).join('\n') +
		`\n</urlset>\n`;

	// No Cache-Control: the route is prerendered to a static file, so the
	// hosting platform's own headers are what actually reach clients.
	return new Response(body, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8'
		}
	});
}
