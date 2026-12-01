<script lang="ts">
	import { trailLocator, type LocatorStop } from '#lib/utils/trail-locator.js';

	// Where a trail's stops are, as a static sketch from their coordinates: no
	// basemap and no map library, so /trails/ downloads no map. The numbers are
	// the stops' places in the reading sequence, not a route.
	let { stops }: { stops: LocatorStop[] } = $props();
	const locator = $derived(trailLocator(stops));
	// A small triangle pointing off the frame, for stops beyond it.
	const arrow = (x: number, y: number, side: 'left' | 'right') => {
		const tip = side === 'left' ? x - 4 : x + 4;
		const back = side === 'left' ? x + 4 : x - 4;
		return `M${tip} ${y}L${back} ${y - 5}L${back} ${y + 5}Z`;
	};
</script>

{#if locator.points.length}<figure class="locator">
		<svg viewBox="0 0 {locator.width} {locator.height}" role="img" aria-label={locator.description}>
			<rect
				class="frame"
				x="0.5"
				y="0.5"
				width={locator.width - 1}
				height={locator.height - 1}
				rx="6"
			/>
			{#each locator.points as point (point.steps[0])}{#if point.edge}<path
						class="edge"
						d={arrow(point.x, point.y, point.edge)}
					/>{:else}<circle cx={point.x} cy={point.y} r={point.r} />{/if}<text
					x={point.anchor === 'start' ? point.x + point.r + 4 : point.x - point.r - 4}
					y={point.labelY}
					text-anchor={point.anchor}
				>
					{point.label}
				</text>{/each}
		</svg>
		<figcaption>
			Where the stops are, numbered in the trail’s order{locator.points.some((p) => p.edge)
				? '; an arrow points to stops beyond the frame'
				: ''}.
		</figcaption>
	</figure>{/if}

<style>
	.locator {
		margin: var(--space-4) 0 0;
	}
	svg {
		display: block;
		width: 100%;
		max-width: 300px;
		height: auto;
		overflow: visible;
	}
	.frame {
		fill: var(--color-surface);
		stroke: var(--color-border);
	}
	circle,
	.edge {
		fill: var(--color-accent);
		fill-opacity: 0.85;
		stroke: var(--color-surface);
		stroke-width: 1.5;
	}
	text {
		fill: var(--color-ink);
		font: var(--weight-medium) 11px var(--font-body);
		paint-order: stroke;
		stroke: var(--color-surface);
		stroke-width: 3px;
		stroke-linejoin: round;
	}
	figcaption {
		margin-top: var(--space-1);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
	}
</style>
