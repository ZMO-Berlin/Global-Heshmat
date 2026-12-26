import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import {
	entryImages,
	mediaId,
	legacyMediaId,
	matchesMediaId,
	entryKey,
	isToBeFound,
	type Entry
} from '#lib/utils/collection.js';
import type { PeopleContext, Person, SourceReference } from '#lib/data/types.js';
import { typographyIssues } from '#lib/utils/typography.js';
import { youTubeId } from '#lib/utils/video.js';
import { isoToday } from '#lib/utils/date.js';
/** Image metadata the editorial report counts per record when it is missing. */
const IMAGE_FIELDS = ['alt', 'credit', 'date', 'rights'] as const;
export interface DataIssue {
	record: string;
	severity: 'error' | 'warning';
	message: string;
}
export function validDate(value: string, full = false): boolean {
	if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value) || (full && value.length !== 10)) return false;
	const normalized =
		value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value;
	const date = new Date(normalized);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === normalized;
}
export function safeUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
	} catch {
		return false;
	}
}
/** `utm_source=chatgpt.com` and the like record how a link was found, not what it cites. */
export function trackingParameter(value: string): string | undefined {
	try {
		return [...new URL(value).searchParams.keys()].find((key) =>
			/^(?:utm_\w+|fbclid|gclid)$/i.test(key)
		);
	} catch {
		return undefined;
	}
}
type Report = (message: string, severity?: DataIssue['severity']) => void;
function checkUrl(url: string, label: string, issue: Report) {
	const tracking = trackingParameter(url);
	if (!safeUrl(url)) issue(`Unsafe ${label}: ${url}`);
	else if (tracking) issue(`Remove the tracking parameter "${tracking}" from ${url}`);
}
function checkSource(source: SourceReference, issue: Report, today: string) {
	if (!source.label.trim()) issue('Source label is empty');
	if (source.url) checkUrl(source.url, 'source URL', issue);
	if (source.checkedOn && !validDate(source.checkedOn, true))
		issue(`Invalid verification date: ${source.checkedOn}`);
	else if (source.checkedOn && source.checkedOn > today)
		issue(`Verification date is in the future: ${source.checkedOn}`);
	else if (
		source.checkedOn &&
		Date.parse(today) - Date.parse(source.checkedOn) > 2 * 365.25 * 86400000
	)
		issue(`Source last checked more than two years ago: ${source.label}`, 'warning');
}
export function validatePerson(
	person: Person,
	today = isoToday(),
	entryKeys?: ReadonlySet<string>
): DataIssue[] {
	const issues: DataIssue[] = [];
	const issue: Report = (message, severity = 'error') =>
		issues.push({ record: `person:${person.slug}`, severity, message });
	for (const text of person.paragraphs)
		if (/\(\s*Sources?:/i.test(text))
			issue('Move the "(Source: …)" citation out of the passage text into `sources`');
	for (const text of [...person.paragraphs, ...person.notes])
		for (const url of text.match(/https?:\/\/[^\s)]+/g) ?? []) {
			const tracking = trackingParameter(url);
			if (tracking) issue(`Remove the tracking parameter "${tracking}" from ${url}`);
		}
	if (entryKeys)
		for (const key of person.relatedEntries)
			if (!entryKeys.has(key)) issue(`Unknown related entry: ${key}`);
	for (const source of person.sources) checkSource(source, issue, today);
	for (const problem of typographyIssues(person)) issue(`Typography — ${problem}`, 'warning');
	return issues;
}
/**
 * A passage shared by several profiles (`people/_contexts.ts`): every slug must
 * name a profile, or the passage silently shows on none.
 */
export function validateContexts(
	contexts: readonly PeopleContext[],
	slugs: ReadonlySet<string>
): DataIssue[] {
	const issues: DataIssue[] = [];
	const ids = new Set<string>();
	for (const context of contexts) {
		const issue: Report = (message, severity = 'error') =>
			issues.push({ record: `people-context:${context.id}`, severity, message });
		if (!context.id.trim() || ids.has(context.id)) issue('Empty or duplicate context ID');
		ids.add(context.id);
		if (context.people.length < 2) issue('A shared passage must list at least two profiles');
		for (const slug of context.people)
			if (!slugs.has(slug)) issue(`Unknown People profile: ${slug}`);
		if (new Set(context.people).size !== context.people.length) issue('A profile is listed twice');
		if (!context.paragraphs.length || context.paragraphs.some((text) => !text.trim()))
			issue('Empty passage paragraph');
		if (context.sourceParagraphs.some((n) => !Number.isSafeInteger(n) || n < 0))
			issue('Source paragraph numbers must be non-negative integers');
		for (const text of context.paragraphs)
			for (const url of text.match(/https?:\/\/[^\s)]+/g) ?? []) {
				const tracking = trackingParameter(url);
				if (tracking) issue(`Remove the tracking parameter "${tracking}" from ${url}`);
			}
		for (const problem of typographyIssues(context)) issue(`Typography — ${problem}`, 'warning');
	}
	return issues;
}
/**
 * The entry as the editor wrote it: buildIndex derives a legacy record's album
 * from `image` + `imageCaption`, which the entry keeps too, so that caption is
 * checked once, under the field the editor typed.
 */
function typographyFields(item: Entry): Entry {
	const [first, ...rest] = item.images;
	const derived =
		'image' in item &&
		!rest.length &&
		first?.src === item.image &&
		first.caption === item.imageCaption &&
		Object.keys(first).every((key) => key === 'src' || key === 'caption');
	return derived ? { ...item, images: [] } : item;
}
export function validateEntry(item: Entry, today = isoToday()): DataIssue[] {
	const issues: DataIssue[] = [];
	const issue = (message: string, severity: DataIssue['severity'] = 'error') =>
		issues.push({ record: entryKey(item), severity, message });
	const coordinates = (lat: number, lng: number, label: string) => {
		if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180)
			issue(`Invalid ${label} coordinates`);
	};
	if (!Number.isSafeInteger(item.id) || item.id <= 0) issue('ID must be a positive integer');
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug))
		issue('Slug must be a safe permanent lowercase path segment');
	for (const field of ['name', 'country', 'city'] as const)
		if (!item[field].trim()) issue(`Missing ${field}`);
	coordinates(item.lat, item.lng, 'record');
	if (item.creationPlace) {
		if (!item.creationPlace.name.trim()) issue('Creation place requires a name');
		if (item.creationPlace.lat !== undefined || item.creationPlace.lng !== undefined)
			coordinates(item.creationPlace.lat!, item.creationPlace.lng!, 'creation place');
	}
	if ('movement' in item && item.movement) {
		coordinates(item.movement.fromLat, item.movement.fromLng, 'previous location');
		if (!Number.isInteger(item.movement.year) || item.movement.year < 1)
			issue('Movement year must be a positive integer');
	}
	const validateSource = (source: SourceReference) => checkSource(source, issue, today);
	for (const source of item.sources ?? []) validateSource(source);
	if (!item.sources?.length) issue('Structured source references missing', 'warning');
	if (!item.locationPrecision) issue('Location precision missing', 'warning');
	if (!item.entryKind) issue('Entity kind missing', 'warning');
	if (isToBeFound(item) && item.locationPrecision === 'exact')
		issue('Unlocated work cannot claim an exact current location; use last-known or approximate');
	if (item.updatedOn && (!validDate(item.updatedOn, true) || item.updatedOn > today))
		issue('Invalid record update date');
	const images = entryImages(item);
	const identities = new Map<string, number>();
	images.forEach((image, index) => {
		if (!image.src || /[\\/]/.test(image.src) || image.src !== image.src.normalize('NFC'))
			issue(`Unsafe or non-NFC image filename: ${image.src}`);
		for (const id of new Set([mediaId(image), legacyMediaId(image)])) {
			if (!id.trim() || [...id].some((character) => character.charCodeAt(0) < 32))
				issue('Media ID must be nonempty and printable');
			if (identities.has(id) && identities.get(id) !== index)
				issue(`Duplicate or ambiguous media ID: ${id}`);
			identities.set(id, index);
		}
		if (image.date && !validDate(image.date)) issue(`Invalid structured image date: ${image.date}`);
		if (image.sourceUrl) checkUrl(image.sourceUrl, 'image source URL', issue);
	});
	// One warning per field, not per image, so the research backlog is not buried
	// under image metadata no record fills yet. No `id` warning: mediaId() falls
	// back to the filename.
	for (const field of IMAGE_FIELDS) {
		const missing = images.filter((image) => !image[field]).length;
		if (missing)
			issue(
				missing === images.length
					? `${missing === 1 ? 'The image has' : `All ${missing} images have`} no ${field}`
					: `${missing} of ${images.length} images without ${field}`,
				'warning'
			);
	}
	if (
		item.coverImage &&
		!images.some(
			(image) => image.src === item.coverImage || matchesMediaId(image, item.coverImage!)
		)
	)
		issue('Cover does not resolve to an album image');
	if ('links' in item)
		for (const link of item.links ?? []) checkUrl(link.url, 'external URL', issue);
	if ('video' in item && item.video) {
		checkUrl(item.video, 'video URL', issue);
		// The page embeds YouTube only: any other link would render an empty block.
		if (safeUrl(item.video) && !youTubeId(item.video))
			issue(`Video URL is not a YouTube video (use videoFile for a local clip): ${item.video}`);
	}
	// Straight quotes and backtick apostrophes are converted at load; these need an editor.
	for (const problem of typographyIssues(typographyFields(item)))
		issue(`Typography — ${problem}`, 'warning');
	const eventIds = new Set();
	for (const event of item.events ?? []) {
		if (!event.id.trim() || eventIds.has(event.id))
			issue(`Empty or duplicate event ID: ${event.id}`);
		eventIds.add(event.id);
		if (
			!validDate(event.date) ||
			(event.endDate && (!validDate(event.endDate) || event.endDate < event.date))
		)
			issue(`Invalid event date interval: ${event.id}`);
		if (!event.sources.length) issue(`Event requires source references: ${event.id}`);
		event.sources.forEach(validateSource);
	}
	const allowed = new Set([
		'p',
		'br',
		'em',
		'strong',
		'b',
		'i',
		'u',
		'a',
		'span',
		'ul',
		'ol',
		'li',
		'sup',
		'sub'
	]);
	const fragment = parseFragment(item.desc, {
		onParseError: (error) => issue(`Malformed description HTML: ${error.code}`)
	});
	function walk(node: DefaultTreeAdapterMap['node']) {
		if ('tagName' in node) {
			if (!allowed.has(node.tagName))
				issue(`Unsupported description HTML element: ${node.tagName}`);
			for (const attr of node.attrs) {
				if (!['href', 'target', 'rel', 'lang', 'dir', 'title'].includes(attr.name))
					issue(`Unsupported HTML attribute: ${attr.name}`);
				if (attr.name === 'href') checkUrl(attr.value, 'description link', issue);
			}
			if (
				node.attrs.some((attr) => attr.name === 'target' && attr.value === '_blank') &&
				!node.attrs.some(
					(attr) => attr.name === 'rel' && attr.value.split(/\s+/).includes('noopener')
				)
			)
				issue('New-window link requires rel="noopener"');
		}
		if ('childNodes' in node) node.childNodes.forEach(walk);
	}
	walk(fragment);
	return issues;
}
