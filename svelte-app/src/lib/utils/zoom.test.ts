import { describe, expect, it } from 'vitest';
import { fitWithin, zoomScale } from './zoom';

describe('fitWithin', () => {
	it('is limited by the height for a portrait and by the width for a landscape', () => {
		const box = { width: 1000, height: 500 };
		expect(fitWithin({ width: 600, height: 1200 }, box)).toEqual({ width: 250, height: 500 });
		expect(fitWithin({ width: 4000, height: 1000 }, box)).toEqual({ width: 1000, height: 250 });
	});
});

describe('zoomScale', () => {
	it('shows the photograph at its own pixels between two and four times', () => {
		expect(zoomScale(2000, 800)).toBe(2.5);
	});
	it('doubles a photograph that is hardly larger than shown', () => {
		expect(zoomScale(700, 650)).toBe(2);
	});
	it('stops at four times on a phone', () => {
		expect(zoomScale(2000, 370)).toBe(4);
	});
});
