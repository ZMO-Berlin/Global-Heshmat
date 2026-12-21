interface Size {
	width: number;
	height: number;
}

/** The size of a photograph scaled to fit inside a box, its proportions kept. */
export function fitWithin(photo: Size, box: Size): Size {
	const scale = Math.min(box.width / photo.width, box.height / photo.height);
	return { width: photo.width * scale, height: photo.height * scale };
}

/**
 * How much the zoom enlarges a photograph shown `shown` pixels wide: up to its
 * own pixels, but never less than double (a small scan) nor more than four
 * times (a large photograph on a phone).
 */
export function zoomScale(ownWidth: number, shown: number): number {
	return Math.min(4, Math.max(2, ownWidth / shown));
}
