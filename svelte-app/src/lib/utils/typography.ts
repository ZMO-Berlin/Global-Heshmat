/**
 * Typographic quotes for editorial prose. Editors may type straight quotes,
 * or a backtick for an apostrophe; readers always see curly ones. Applied
 * when the data loads, so every surface (cards, albums, search, SEO,
 * exports) shows the same text. Slugs are unaffected: slugify() turns every
 * quote into the same hyphen.
 */

/** Tags are swapped for private-use characters while quotes are converted,
 * so attribute quotes (href="…") are never touched. A tag that breaks the line
 * (`<br>`, `<p>`, `<li>`…) gets one from a second range: a quote after it opens,
 * as after a space, while one after `</em>` still closes. */
const TAG = /<[^>]*>/g;
const BREAK_TAG = /^<\/?(?:br|p|div|li|ul|ol|h[1-6]|blockquote)\b/i;
const INLINE = 0xe000;
const BREAK = 0xf000;
const PLACEHOLDER = /[-]/g;
/** An opening quote follows the start, a space, a bracket, a dash, a slash or
 * a line break, optionally through inline tags (`<em>"Love"</em>`). */
const BEFORE = String.raw`(^|[\s([{—–/-])([-]*)`;
/** Through inline tags only. */
const TAGS = String.raw`([-]*)`;

function convert(text: string): string {
	return (
		text
			// An apostrophe inside a word, typed as ' or `: l’Homme, Egypt’s, 1970’s.
			.replace(/(?<=[\p{L}\p{N}])['`](?=[\p{L}\p{N}])/gu, '’')
			// Elided decades: ’70s.
			.replace(/'(?=\d0s\b)/g, '’')
			.replace(new RegExp(`${BEFORE}"`, 'gu'), '$1$2“')
			// A single quote nested at the start of a double one: “‘Hello,’ he said”.
			.replace(new RegExp(`${BEFORE}'`, 'gu'), '$1$2‘')
			.replace(new RegExp(`(“)${TAGS}'`, 'gu'), '$1$2‘')
			// …and the reverse: ‘“Love” she called it’.
			.replace(new RegExp(`(‘)${TAGS}"`, 'gu'), '$1$2“')
			// Everything left closes: end quotes and plural possessives (Heshmats’).
			.replace(/'/g, '’')
			.replace(/"/g, '”')
	);
}

export function smartQuotes(html: string): string {
	if (!/['"`]/.test(html)) return html;
	const tags: string[] = [];
	const text = html.replace(TAG, (tag) => {
		const index = tags.push(tag) - 1;
		return String.fromCharCode((BREAK_TAG.test(tag) ? BREAK : INLINE) + index);
	});
	return convert(text).replace(PLACEHOLDER, (c) => {
		const code = c.charCodeAt(0);
		return tags[code - (code >= BREAK ? BREAK : INLINE)];
	});
}

/** Fields that hold reader-facing prose, at any depth of a record. */
const PROSE = new Set([
	'name',
	'displayTitle',
	'siteName',
	'district',
	'aliases',
	'desc',
	'address',
	'years',
	'imageCaption',
	'videoCaption',
	'caption',
	'alt',
	'credit',
	'rights',
	'rightsHolder',
	'label',
	'title',
	'description',
	'fromName',
	'paragraphs',
	'notes',
	'text'
]);

/** A copy of an editorial record with smart quotes in its prose fields. */
export function typeset<T>(value: T, key = ''): T {
	if (typeof value === 'string') return (PROSE.has(key) ? smartQuotes(value) : value) as T;
	if (Array.isArray(value)) return value.map((item) => typeset(item, key)) as T;
	if (value && typeof value === 'object')
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeset(v, k)])) as T;
	return value;
}

const count = (text: string, mark: string) => text.split(mark).length - 1;

/** Quote and caption problems no converter can settle: they need an editor. */
export function proseProblems(text: string, key = ''): string[] {
	const prose = text.replace(TAG, ' ');
	const problems: string[] = [];
	// German „…“ quotation is deliberate in German passages; leave it to the editor.
	const german = prose.includes('„');
	if (!german && /[\p{L}\p{N}.,;:!?)]“(?=[\s.,;:!?)]|$)/u.test(prose))
		problems.push('a closing quote is typed as an opening “');
	if (/(?:^|[\s(])”(?=\p{L})/u.test(prose))
		problems.push('an opening quote is typed as a closing ”');
	if (!german && count(prose, '“') !== count(prose, '”'))
		problems.push('a quotation is not closed (or not opened)');
	if (/^caption$|^imageCaption$/.test(key) && /^\S*_\S*(\s|$)/.test(prose))
		problems.push('the caption looks like a filename');
	if (/\bHeshamt\b|\bHashmat\b/i.test(prose)) problems.push('the artist’s name may be misspelled');
	return problems;
}

/** Every prose field of a record that has a problem, as "field: problem". */
export function typographyIssues(value: unknown, key = ''): string[] {
	if (typeof value === 'string')
		return PROSE.has(key) ? proseProblems(value, key).map((problem) => `${key}: ${problem}`) : [];
	if (Array.isArray(value)) return value.flatMap((item) => typographyIssues(item, key));
	if (value && typeof value === 'object')
		return Object.entries(value).flatMap(([k, v]) => typographyIssues(v, k));
	return [];
}
