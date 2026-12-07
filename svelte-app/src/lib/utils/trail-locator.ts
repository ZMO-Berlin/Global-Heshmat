// A trail's stops as a small static locator: an equirectangular sketch of
// where they are, drawn from their coordinates alone (no basemap, no map
// library). Stops closer than a dot's reach merge into one labelled point.

export interface LocatorStop {
	lat: number;
	lng: number;
	city: string;
	country: string;
}

export interface LocatorPoint {
	x: number;
	y: number;
	r: number;
	/** 1-based positions in the trail. */
	steps: number[];
	/** Where the point's stops are: a place, a country or two places. */
	place: string;
	/** Set when the stops lie beyond the frame, on that side. */
	edge?: 'left' | 'right';
	/** "Cairo 1–3, 6"; only the steps when the trail is in one place or the place is already named. */
	label: string;
	/** Which side of the point the label sits on, so it stays inside the frame. */
	anchor: 'start' | 'end';
	labelY: number;
}

export interface Locator {
	width: number;
	height: number;
	points: LocatorPoint[];
	/** The same information as text, for the image's accessible name. */
	description: string;
}

const WIDTH = 300;
const PAD = 22;
const MERGE = 11;
/** Below this span (degrees) a single place is not blown up to the frame. */
const MIN_SPAN = 0.04;
const LINE = 13;
const CHAR = 6.2;
/** Room a label keeps from the frame: its baseline sits this far above the bottom. */
const MARGIN = 4;

const labelWidth = (p: { label: string; r: number }) => p.label.length * CHAR + p.r + 4;

/** "Cairo (Zamalek)" → "Cairo". */
export const placeName = (city: string) => city.replace(/\s*\(.*\)\s*$/, '');

/** [1, 2, 3, 5] → "1–3, 5". */
export function stepRanges(steps: number[]): string {
	const parts: string[] = [];
	for (let i = 0; i < steps.length; i++) {
		let j = i;
		while (j + 1 < steps.length && steps[j + 1] === steps[j] + 1) j++;
		parts.push(j - i >= 2 ? `${steps[i]}–${steps[j]}` : steps.slice(i, j + 1).join(', '));
		i = j;
	}
	return parts.join(', ');
}

function placeOf(stops: LocatorStop[]): string {
	const names = [...new Set(stops.map((s) => placeName(s.city)))];
	if (names.length === 1) return names[0];
	const countries = [...new Set(stops.map((s) => s.country))];
	if (countries.length === 1) return countries[0];
	return names.length === 2 ? names.join(', ') : countries.join(', ');
}

/** A gap in longitude this wide separates a far group from the rest (an ocean, a continent). */
const FAR = 40;

/**
 * The longitudes the frame is fitted to. When some stops lie an ocean or a
 * continent away from the rest (Boston and Beijing beside a European group),
 * fitting all of them would merge the group into one dot: the frame then covers
 * the largest group, and the others are pinned to its edge, pointing their way.
 */
function frameRange(lngs: number[]): [number, number] {
	const sorted = [...lngs].sort((a, b) => a - b);
	const groups: number[][] = [[sorted[0]]];
	for (const lng of sorted.slice(1)) {
		if (lng - groups.at(-1)!.at(-1)! > FAR) groups.push([lng]);
		else groups.at(-1)!.push(lng);
	}
	const largest = groups.reduce((best, group) => (group.length > best.length ? group : best));
	return [largest[0], largest.at(-1)!];
}

/**
 * The side a label sits on: towards the middle of the frame by default, the
 * other side when that one has no room for it.
 */
function labelAnchor(x: number, edge: LocatorPoint['edge'], width: number): 'start' | 'end' {
	if (edge) return edge === 'left' ? 'start' : 'end';
	const preferred = x <= WIDTH * 0.55 ? 'start' : 'end';
	const fits = (anchor: 'start' | 'end') =>
		anchor === 'start' ? x + width <= WIDTH - MARGIN : x - width >= MARGIN;
	if (fits(preferred)) return preferred;
	const other = preferred === 'start' ? 'end' : 'start';
	return fits(other) ? other : preferred;
}

export function trailLocator(stops: LocatorStop[]): Locator {
	if (!stops.length) return { width: WIDTH, height: 0, points: [], description: '' };
	const [lo, hi] = frameRange(stops.map((s) => s.lng));
	const inside = (s: LocatorStop) => s.lng >= lo && s.lng <= hi;
	const framed = stops.filter(inside);
	const meanLat = framed.reduce((sum, s) => sum + s.lat, 0) / framed.length;
	const k = Math.cos((meanLat * Math.PI) / 180);
	const xs = framed.map((s) => s.lng * k);
	const ys = framed.map((s) => -s.lat);
	const spanX = Math.max(Math.max(...xs) - Math.min(...xs), MIN_SPAN);
	const spanY = Math.max(Math.max(...ys) - Math.min(...ys), MIN_SPAN);
	const inner = WIDTH - 2 * PAD;
	const height = Math.round(Math.min(200, Math.max(110, (spanY / spanX) * inner + 2 * PAD)));
	const scale = Math.min(inner / spanX, (height - 2 * PAD) / spanY);
	const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
	const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
	const EDGE = 8;
	const at = (s: LocatorStop) => {
		const y = height / 2 + (-s.lat - cy) * scale;
		if (inside(s)) return { x: WIDTH / 2 + (s.lng * k - cx) * scale, y };
		return {
			x: s.lng < lo ? EDGE : WIDTH - EDGE,
			y: Math.min(height - EDGE, Math.max(EDGE, y))
		};
	};

	// Greedy in trail order: a stop joins the first group whose first stop is within
	// reach (on the same side of the frame).
	const groups: { x: number; y: number; members: number[] }[] = [];
	stops.forEach((s, i) => {
		const { x, y } = at(s);
		const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < MERGE);
		if (near) near.members.push(i);
		else groups.push({ x, y, members: [i] });
	});

	const onePlace = new Set(stops.map((s) => placeName(s.city))).size === 1;
	const named = new Set<string>();
	const points: LocatorPoint[] = groups.map(({ members }) => {
		const xy = members.map((i) => at(stops[i]));
		const x = xy.reduce((sum, p) => sum + p.x, 0) / xy.length;
		const y = xy.reduce((sum, p) => sum + p.y, 0) / xy.length;
		const steps = members.map((i) => i + 1);
		const place = placeOf(members.map((i) => stops[i]));
		const edge = inside(stops[members[0]])
			? undefined
			: stops[members[0]].lng < lo
				? 'left'
				: 'right';
		// A place is named once; its other points carry only their steps.
		const label =
			onePlace || named.has(place) ? stepRanges(steps) : `${place} ${stepRanges(steps)}`;
		named.add(place);
		return {
			x,
			y,
			r: edge ? 4 : 3.5 + Math.sqrt(steps.length) * 1.5,
			steps,
			place,
			edge,
			label,
			anchor: labelAnchor(
				x,
				edge,
				labelWidth({ label, r: edge ? 4 : 3.5 + Math.sqrt(steps.length) * 1.5 })
			),
			labelY: y + 4
		};
	});

	// Nudge labels on the same side apart vertically, top to bottom.
	const placed: LocatorPoint[] = [];
	for (const point of [...points].sort((a, b) => a.y - b.y)) {
		const extent = (p: LocatorPoint) => {
			const w = labelWidth(p);
			return p.anchor === 'start' ? [p.x, p.x + w] : [p.x - w, p.x];
		};
		const [left, right] = extent(point);
		for (const other of placed) {
			const [l, r] = extent(other);
			if (left < r && l < right && Math.abs(point.labelY - other.labelY) < LINE)
				point.labelY = other.labelY + LINE;
		}
		placed.push(point);
	}

	// Labels nudged below the last point would leave the frame: grow it instead.
	const lowest = Math.max(...points.map((p) => p.labelY));
	const frameHeight = Math.max(height, Math.ceil(lowest + MARGIN));

	const outside = points.filter((p) => p.edge).map((p) => p.place);
	const description = onePlace
		? `The ${stops.length} stops in ${placeName(stops[0].city)}, numbered in trail order.`
		: `Where the ${stops.length} stops are: ${points
				.map((p) => `${p.place}, ${p.steps.length === 1 ? 'stop' : 'stops'} ${stepRanges(p.steps)}`)
				.join(
					'; '
				)}.${outside.length ? ` ${outside.join(' and ')} ${outside.length === 1 ? 'is' : 'are'} pinned to the edge, beyond the frame.` : ''}`;
	return { width: WIDTH, height: frameHeight, points, description };
}
