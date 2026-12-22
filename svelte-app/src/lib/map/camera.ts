/** The parts of a DOMRect the camera needs. */
export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/**
 * How far to shift the camera's target from the centre of the map so that it
 * lands in the middle of what a panel leaves uncovered: beside a panel on the
 * right, or above a sheet that spans the map's width. No shift when the panel
 * leaves (almost) nothing uncovered.
 */
export function uncoveredOffset(map: Box, panel: Box | undefined): [number, number] {
	if (!panel) return [0, 0];
	const width = map.right - map.left;
	const height = map.bottom - map.top;
	const coveredRight = Math.max(0, map.right - Math.max(panel.left, map.left));
	const coveredBottom = Math.max(0, map.bottom - Math.max(panel.top, map.top));
	if (coveredRight < width - 1) return [-coveredRight / 2, 0];
	if (coveredBottom < height - 1) return [0, -coveredBottom / 2];
	return [0, 0];
}
