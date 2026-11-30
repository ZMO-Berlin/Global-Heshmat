import type { DocumentaryMetadata } from '#lib/data/types.js';
import { isToBeFound, type Entry } from './collection.js';
export function locationZoom(item: DocumentaryMetadata): number {
	return item.locationPrecision === 'exact'
		? 14
		: item.locationPrecision === 'approximate'
			? 12
			: item.locationPrecision === 'city' || item.locationPrecision === 'last-known'
				? 10
				: 11;
}
/** The documented location precision, or undefined when none is recorded. */
export function precisionLabel(item: DocumentaryMetadata): string | undefined {
	const labels = {
		exact: 'Documented location',
		approximate: 'Approximate location',
		city: 'City-level location',
		'last-known': 'Last known location'
	};
	return item.locationPrecision && labels[item.locationPrecision];
}
/**
 * Whether the evidence panel has anything to show under its heading. Most
 * records document nothing yet; then only the correction link is shown.
 */
export function hasEvidence(item: Entry): boolean {
	return !!precisionLabel(item) || isToBeFound(item) || !!item.updatedOn || !!item.sources?.length;
}
