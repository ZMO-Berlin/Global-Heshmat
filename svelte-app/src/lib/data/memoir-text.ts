// The book's text behind each Memoir name, fetched only when a reader opens a
// passage. Kept apart from memoir.ts so record pages can open passages without
// carrying every extracted name (memoir.json) in their JavaScript.
import passagesUrl from './memoir-passages.json?url';

export type MemoirType = 'person' | 'place' | 'organisation' | 'artwork' | 'exhibition';

/** What a page-number button and the passage dialog need of a name. */
export interface MemoirName {
	id: string;
	type: MemoirType;
	/** English or established Latin form, normalised by the model. */
	name: string;
	nameAr: string;
	/** How often the book names it. */
	mentions: number;
	/** Printed pages of the book. */
	pages: number[];
}

/** One paragraph that names an entity. */
export interface MemoirPassage {
	/** Paragraph id. */
	p: string;
	/** Where the forms of the name stand in its text: [start, end) offsets, in order. */
	marks: [number, number][];
	/** Forms the extraction quoted from this paragraph that its text does not hold. */
	missing: string[];
}

export interface MemoirPassages {
	/** Section headings, in Arabic. */
	sections: Record<string, string>;
	/** The uncorrected OCR text of each paragraph a passage points to. */
	paragraphs: Record<string, { section: string; pages: number[]; text: string }>;
	/** Each entity's passages, in the book's order. */
	entities: Record<string, MemoirPassage[]>;
}

let passages: Promise<MemoirPassages> | undefined;
export function loadPassages(): Promise<MemoirPassages> {
	passages ??= fetch(passagesUrl).then((response) => {
		if (!response.ok) throw new Error(`${response.status} ${passagesUrl}`);
		return response.json() as Promise<MemoirPassages>;
	});
	// A failed request (offline, say) is tried again on the next opening.
	passages.catch(() => (passages = undefined));
	return passages;
}

/** Opens the passage dialog at `page` (0: no printed page), or at `paragraph` when given. */
export type OpenPassage = (
	name: MemoirName,
	page: number,
	opener: HTMLButtonElement,
	paragraph?: string
) => void;
