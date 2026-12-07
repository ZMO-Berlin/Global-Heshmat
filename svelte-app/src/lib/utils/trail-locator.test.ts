import { describe, expect, it } from 'vitest';
import { placeName, stepRanges, trailLocator, type LocatorStop } from './trail-locator';

const stop = (city: string, country: string, lat: number, lng: number): LocatorStop => ({
	city,
	country,
	lat,
	lng
});

describe('stepRanges', () => {
	it('joins runs of three or more and lists the rest', () => {
		expect(stepRanges([1, 2, 3, 5])).toBe('1–3, 5');
		expect(stepRanges([1, 2, 4])).toBe('1, 2, 4');
		expect(stepRanges([7])).toBe('7');
	});
});

describe('placeName', () => {
	it('drops the district', () => {
		expect(placeName('Cairo (Zamalek)')).toBe('Cairo');
		expect(placeName('Paris')).toBe('Paris');
	});
});

describe('trailLocator', () => {
	const world = [
		stop('Cairo (Zamalek)', 'Egypt', 30.04, 31.22),
		stop('Paris', 'France', 48.86, 2.29),
		stop('Cairo (Heliopolis)', 'Egypt', 30.09, 31.34),
		stop('Beijing', 'China', 39.92, 116.4)
	];

	it('merges nearby stops, keeps trail order and names each place', () => {
		const { points, description } = trailLocator(world);
		expect(points.map((p) => p.label)).toEqual(['Cairo 1, 3', 'Paris 2', 'Beijing 4']);
		expect(description).toBe(
			'Where the 4 stops are: Cairo, stops 1, 3; Paris, stop 2; Beijing, stop 4. Beijing is pinned to the edge, beyond the frame.'
		);
	});

	it('keeps every point and label anchor inside the frame', () => {
		const { width, height, points } = trailLocator(world);
		for (const p of points) {
			expect(p.x).toBeGreaterThanOrEqual(0);
			expect(p.x).toBeLessThanOrEqual(width);
			expect(p.y).toBeGreaterThanOrEqual(0);
			expect(p.y).toBeLessThanOrEqual(height);
		}
		expect(points.find((p) => p.label.startsWith('Beijing'))!.anchor).toBe('end');
		expect(points.find((p) => p.label.startsWith('Paris'))!.anchor).toBe('start');
	});

	it('fits the frame to the main group and pins distant stops to its edge', () => {
		const europe = [
			stop('Hasselt', 'Belgium', 50.92, 5.33),
			stop('Malmö', 'Sweden', 55.58, 12.98),
			stop('Selb', 'Germany', 50.19, 12.12),
			stop('Warsaw', 'Poland', 52.23, 21.02),
			stop('Boston (Massachusetts)', 'United States', 42.34, -71.09),
			stop('Budapest', 'Hungary', 47.49, 19.07),
			stop('Paris', 'France', 48.86, 2.29),
			stop('Beijing', 'China', 39.92, 116.4)
		];
		const { width, points } = trailLocator(europe);
		const boston = points.find((p) => p.place === 'Boston')!;
		const beijing = points.find((p) => p.place === 'Beijing')!;
		expect([boston.edge, boston.anchor, boston.x]).toEqual(['left', 'start', 8]);
		expect([beijing.edge, beijing.anchor, beijing.x]).toEqual(['right', 'end', width - 8]);
		// The six European cities stay apart.
		expect(points.filter((p) => !p.edge)).toHaveLength(6);
	});

	it('names a place once, then gives only the steps', () => {
		const { points } = trailLocator([
			stop('Cairo (Giza)', 'Egypt', 29.95, 30.89),
			stop('Hurghada', 'Egypt', 27.26, 33.81),
			stop('Cairo (Heliopolis)', 'Egypt', 30.13, 31.4)
		]);
		expect(points.map((p) => p.label)).toEqual(['Cairo 1', 'Hurghada 2', '3']);
	});

	it('within one place, labels only the steps and does not blow up a tiny spread', () => {
		const { points, description } = trailLocator([
			stop('Selb', 'Germany', 50.171, 12.127),
			stop('Selb', 'Germany', 50.159, 12.146),
			stop('Selb', 'Germany', 50.1711, 12.1271)
		]);
		expect(points.map((p) => p.label)).toEqual(['1, 3', '2']);
		expect(description).toBe('The 3 stops in Selb, numbered in trail order.');
	});

	it('names a merged group by its country, or by its two places', () => {
		const egypt = trailLocator([
			stop('Cairo', 'Egypt', 30.05, 31.24),
			stop('10th of Ramadan City', 'Egypt', 30.3, 31.78),
			stop('Paris', 'France', 48.86, 2.29)
		]);
		expect(egypt.points[0].label).toBe('Egypt 1, 2');
		const lowlands = trailLocator([
			stop('Hasselt', 'Belgium', 50.92, 5.33),
			stop('Susteren', 'Netherlands', 51.06, 5.85),
			stop('Cairo', 'Egypt', 30.05, 31.24)
		]);
		expect(lowlands.points[0].label).toBe('Hasselt, Susteren 1, 2');
	});

	it('moves overlapping labels apart', () => {
		const { points } = trailLocator([
			stop('A', 'X', 0, 0),
			stop('B', 'Y', 0.3, 3),
			stop('C', 'Z', 0, 35)
		]);
		const [a, b] = points;
		expect(Math.abs(a.labelY - b.labelY)).toBeGreaterThan(12.99);
	});

	it('keeps every label inside the frame, flipping its side or growing the frame', () => {
		const extent = (p: { x: number; label: string; r: number; anchor: string }) => {
			const w = p.label.length * 6.2 + p.r + 4;
			return p.anchor === 'start' ? [p.x, p.x + w] : [p.x - w, p.x];
		};
		// A long name just left of the middle, and a stack of nearby labels at the bottom.
		const { width, height, points } = trailLocator([
			stop('Alexandria Corniche', 'X', 10, 0.9),
			stop('West', 'Y', 0, -3),
			stop('Far east', 'Z', 0, 3.4),
			stop('Low one', 'Q', -0.2, 1),
			stop('Low two', 'R', -0.3, 1.6),
			stop('Low three', 'S', -0.4, 2.2)
		]);
		for (const p of points) {
			const [left, right] = extent(p);
			expect(left).toBeGreaterThanOrEqual(0);
			expect(right).toBeLessThanOrEqual(width);
			expect(p.labelY).toBeLessThanOrEqual(height - 3);
		}
	});

	it('draws nothing for an empty trail', () => {
		expect(trailLocator([]).points).toEqual([]);
	});
});
