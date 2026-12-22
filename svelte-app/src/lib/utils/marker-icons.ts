/**
 * Marker shapes for the map, the legend and the collection list.
 *
 * Hue alone cannot tell the categories apart: simulating the palette under
 * dichromacy puts located (teal) and residence (blue) at ΔE 12.4 under
 * tritanopia — indistinguishable at an 8px marker — so colour cannot reliably
 * carry the meaning (WCAG 1.4.1, Use of Colour). Shape does the work and colour
 * reinforces it.
 *
 * MARKER_SPECS is the single source of truth: map-content.ts draws these shapes
 * onto a canvas and registers them as map images (registerMarkerIcons below),
 * while MarkerGlyph.svelte renders the same shapes as SVG for the legend, the
 * collection list, the gallery cards and the trail stops. Changing a shape here
 * changes all of them.
 */

export type MarkerKind = 'located' | 'search' | 'residence' | 'former';

export type MarkerShape = 'disc' | 'ring' | 'diamond' | 'dashed-ring';

export interface MarkerSpec {
	/** Geometry — the part that survives colour blindness, greyscale and glare. */
	shape: MarkerShape;
	/** CSS custom property supplying the fill/stroke colour. */
	colorToken: string;
	/** Legend wording, also the accessible name where a glyph stands alone. */
	label: string;
}

export const MARKER_SPECS: Record<MarkerKind, MarkerSpec> = {
	located: { shape: 'disc', colorToken: '--color-primary', label: 'Located artwork' },
	search: { shape: 'ring', colorToken: '--color-search', label: 'To be found' },
	residence: { shape: 'diamond', colorToken: '--color-residence', label: 'Place of residence' },
	former: { shape: 'dashed-ring', colorToken: '--color-text-muted', label: 'Former location' }
};

/** Map image ids, mirroring the marker kinds. */
export const MARKER_IMAGE_IDS: Record<MarkerKind, string> = {
	located: 'marker-located',
	search: 'marker-search',
	residence: 'marker-residence',
	former: 'marker-former'
};

/** The pin on the entry whose details are open. Drawn over the other markers. */
export const SELECTED_IMAGE_ID = 'marker-selected';

/** Drawn box in CSS pixels. Generous enough for the diamond's diagonal. */
export const MARKER_BOX = 24;

/**
 * Draw one marker shape into a 2D context, centred in a MARKER_BOX square that
 * has already been scaled by `pixelRatio`.
 *
 * `halo` is the outline colour: markers sit on a light basemap, so a white
 * outline is what separates them from the tiles underneath.
 */
export function drawMarker(
	ctx: CanvasRenderingContext2D,
	shape: MarkerShape,
	color: string,
	halo = '#ffffff'
): void {
	const c = MARKER_BOX / 2;
	ctx.lineJoin = 'round';

	switch (shape) {
		case 'disc': {
			ctx.beginPath();
			ctx.arc(c, c, 7.5, 0, Math.PI * 2);
			ctx.fillStyle = color;
			ctx.fill();
			ctx.lineWidth = 2.5;
			ctx.strokeStyle = halo;
			ctx.stroke();
			break;
		}
		case 'ring': {
			// A hollow target: pale centre, thick coloured rim, small core dot.
			// Reads as clearly "not filled in" — which is the point, the work
			// has not been found yet.
			ctx.beginPath();
			ctx.arc(c, c, 7.5, 0, Math.PI * 2);
			ctx.fillStyle = halo;
			ctx.fill();
			ctx.lineWidth = 3;
			ctx.strokeStyle = color;
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(c, c, 2.6, 0, Math.PI * 2);
			ctx.fillStyle = color;
			ctx.fill();
			break;
		}
		case 'diamond': {
			const r = 8.5;
			ctx.beginPath();
			ctx.moveTo(c, c - r);
			ctx.lineTo(c + r, c);
			ctx.lineTo(c, c + r);
			ctx.lineTo(c - r, c);
			ctx.closePath();
			ctx.fillStyle = color;
			ctx.fill();
			ctx.lineWidth = 2.5;
			ctx.strokeStyle = halo;
			ctx.stroke();
			break;
		}
		case 'dashed-ring': {
			// Matches the legend's dashed swatch (MarkerGlyph.svelte).
			ctx.beginPath();
			ctx.arc(c, c, 7, 0, Math.PI * 2);
			ctx.lineWidth = 2.5;
			ctx.strokeStyle = color;
			ctx.setLineDash([3.2, 2.8]);
			ctx.stroke();
			ctx.setLineDash([]);
			break;
		}
	}
}

/** The pin's drawn box in CSS pixels; its tip is at the bottom centre. */
const PIN = { width: 32, height: 42 };

/**
 * A map pin standing on the point, so that it marks the open entry without
 * covering the marker, or the cluster count, underneath.
 */
function drawPin(ctx: CanvasRenderingContext2D, fill: string, core: string): void {
	const c = PIN.width / 2;
	const r = 12.5;
	ctx.beginPath();
	ctx.moveTo(c, PIN.height - 2);
	ctx.bezierCurveTo(c - 3, PIN.height - 13, c - r, c + 9, c - r, c - 0.5);
	ctx.arc(c, c - 0.5, r, Math.PI, 0);
	ctx.bezierCurveTo(c + r, c + 9, c + 3, PIN.height - 13, c, PIN.height - 2);
	ctx.closePath();
	ctx.lineJoin = 'round';
	ctx.lineWidth = 4;
	ctx.strokeStyle = '#ffffff';
	ctx.stroke();
	ctx.fillStyle = fill;
	ctx.fill();
	ctx.beginPath();
	ctx.arc(c, c - 0.5, 5, 0, Math.PI * 2);
	ctx.fillStyle = core;
	ctx.fill();
}

/**
 * Render every marker shape and register it with the map under its image id.
 *
 * Drawn at the device pixel ratio so the shapes stay crisp on retina screens;
 * `colors` comes from the design tokens, so the map cannot drift from the
 * legend. Safe to call again after a style reload — existing images are
 * replaced rather than duplicated.
 */
export function registerMarkerIcons(
	map: {
		addImage: (id: string, img: ImageData, opts?: { pixelRatio?: number }) => void;
		hasImage: (id: string) => boolean;
		removeImage: (id: string) => void;
	},
	colors: Record<MarkerKind | 'pin' | 'pinCore', string>,
	pixelRatio = 2
): void {
	const register = (
		id: string,
		{ width, height }: { width: number; height: number },
		draw: (ctx: CanvasRenderingContext2D) => void
	) => {
		const canvas = document.createElement('canvas');
		canvas.width = width * pixelRatio;
		canvas.height = height * pixelRatio;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.scale(pixelRatio, pixelRatio);
		draw(ctx);
		if (map.hasImage(id)) map.removeImage(id);
		map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio });
	};
	const box = { width: MARKER_BOX, height: MARKER_BOX };
	for (const kind of Object.keys(MARKER_SPECS) as MarkerKind[])
		register(MARKER_IMAGE_IDS[kind], box, (ctx) =>
			drawMarker(ctx, MARKER_SPECS[kind].shape, colors[kind])
		);
	register(SELECTED_IMAGE_ID, PIN, (ctx) => drawPin(ctx, colors.pin, colors.pinCore));
}
