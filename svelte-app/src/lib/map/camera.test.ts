import { describe, expect, it } from 'vitest';
import { uncoveredOffset } from './camera';

const map = { left: 0, top: 128, right: 1440, bottom: 852 };

describe('uncoveredOffset', () => {
	it('keeps the centre without a panel', () => {
		expect(uncoveredOffset(map, undefined)).toEqual([0, 0]);
	});
	it('centres beside a panel on the right', () => {
		expect(uncoveredOffset(map, { left: 980, top: 128, right: 1440, bottom: 852 })).toEqual([
			-230, 0
		]);
	});
	it('puts the point left of the panel on a narrow tablet', () => {
		const tablet = { left: 0, top: 128, right: 820, bottom: 1120 };
		const panel = { left: 360, top: 128, right: 820, bottom: 1120 };
		const [x] = uncoveredOffset(tablet, panel);
		expect(820 / 2 + x).toBeLessThan(panel.left);
	});
	it('centres above a sheet as wide as the map', () => {
		const phone = { left: 0, top: 128, right: 390, bottom: 784 };
		expect(uncoveredOffset(phone, { left: 0, top: 384, right: 390, bottom: 784 })).toEqual([
			0, -200
		]);
	});
	it('does not shift under a panel that covers the whole map', () => {
		expect(uncoveredOffset(map, map)).toEqual([0, 0]);
	});
});
