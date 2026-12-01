import { artworks } from './artworks';
import { residences } from './residences';
import { trailThemes } from './trail-themes';
import { placeTrailDefinitions } from './trail-membership';
import { entries as allEntries } from './entries';
import type { Entry } from '#lib/utils/collection.js';

export interface Trail {
	id: string;
	title: string;
	introduction: string;
	entries: Entry[];
}

/** Thematic sequences: entries join through their `trails` field (see trail-themes.ts). */
export const themeTrails: Trail[] = trailThemes.map((theme) => ({
	...theme,
	entries: allEntries.filter((item) => item.trails?.includes(theme.id))
}));

/**
 * Reading sequences based on existing record geography, not verified walking
 * routes: a place's residences, then its artworks.
 */
export const placeTrails: Trail[] = placeTrailDefinitions.map(
	({ id, title, introduction, includes }) => ({
		id,
		title,
		introduction,
		entries: [...residences, ...artworks].filter(includes)
	})
);
