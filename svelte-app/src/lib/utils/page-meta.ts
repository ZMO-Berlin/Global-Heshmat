import {
	ARTIST,
	PUBLISHER,
	SITE_DESCRIPTION,
	SITE_NAME,
	SITE_TAGLINE,
	SITE_URL,
	absoluteUrl
} from '#lib/config.js';
import { coverImage, entryPath, imageAlt, type Entry } from './collection';
import { imageDimensions, webUrl } from './image';
import { entryStructuredData } from './structured-data';
import { plainText } from './text';

/** What a route says about itself to search engines and link previews. */
export interface PageDescription {
	/** A record page: everything follows from the record. */
	entry?: Entry;
	/** Any other page: its own title, description and path, e.g. "/collection/". */
	title?: string;
	description?: string;
	path?: string;
	/** JSON-LD for the page's subject (a person, the memoir), in place of the WebSite. */
	structuredData?: Record<string, unknown>;
}
export interface PageMeta {
	title: string;
	description: string;
	url: string;
	type: 'article' | 'website';
	image: { url: string; width: number; height: number; alt: string };
	jsonLd: Record<string, unknown>;
}

const DESCRIPTION_LENGTH = 200;
const truncate = (text: string) =>
	text.length <= DESCRIPTION_LENGTH ? text : text.slice(0, DESCRIPTION_LENGTH - 1).trimEnd() + '…';

/** static/og-image.png, the preview of every page without a photograph of its own. */
const SITE_IMAGE = {
	url: `${SITE_URL}/og-image.png`,
	width: 1200,
	height: 630,
	alt: `${SITE_NAME} — ${SITE_TAGLINE}`
};
const website = {
	'@context': 'https://schema.org',
	'@type': 'WebSite',
	name: SITE_NAME,
	alternateName: SITE_TAGLINE,
	description: SITE_DESCRIPTION,
	url: SITE_URL,
	inLanguage: 'en',
	about: {
		'@type': 'Person',
		name: ARTIST.name,
		birthDate: ARTIST.birthDate,
		deathDate: ARTIST.deathDate,
		nationality: ARTIST.nationality,
		jobTitle: ARTIST.jobTitle
	},
	publisher: { '@type': 'Organization', name: PUBLISHER.name, url: PUBLISHER.url }
};

export function pageMeta(page: PageDescription): PageMeta {
	const { entry } = page;
	if (entry) {
		const cover = coverImage(entry);
		return {
			title: `${entry.name} — ${SITE_NAME}`,
			description: truncate(
				`${entry.name} — ${entry.city}, ${entry.country}. ${plainText(entry.desc)}`
			),
			url: absoluteUrl(entryPath(entry)),
			type: 'article',
			image: cover
				? {
						url: absoluteUrl(webUrl(cover.src)),
						...imageDimensions(cover.src),
						alt: imageAlt(cover, entry.name)
					}
				: SITE_IMAGE,
			jsonLd: entryStructuredData(entry)
		};
	}
	return {
		title: page.title ?? `${SITE_NAME} — ${SITE_TAGLINE}`,
		description: page.description ?? SITE_DESCRIPTION,
		url: page.path ? absoluteUrl(page.path) : `${SITE_URL}/`,
		type: 'website',
		image: SITE_IMAGE,
		jsonLd: page.structuredData ?? website
	};
}
