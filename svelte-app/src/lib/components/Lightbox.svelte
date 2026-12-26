<script lang="ts">
	import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from '@lucide/svelte';
	import type { ArtworkImage } from '#lib/data/types.js';
	import MediaCaption from './MediaCaption.svelte';
	import MediaImage from './MediaImage.svelte';
	import { imageAlt, mediaId } from '#lib/utils/collection.js';
	import { trapFocus } from '#lib/utils/focus-trap.js';
	import { portal } from '#lib/utils/portal.js';
	import { imageDimensions, srcSet } from '#lib/utils/image.js';
	import { fitWithin, zoomScale } from '#lib/utils/zoom.js';
	import { onMount, onDestroy, tick } from 'svelte';

	let {
		images,
		name,
		current = $bindable(0),
		onclose,
		onchange
	}: {
		images: ArtworkImage[];
		name: string;
		current: number;
		onclose: () => void;
		onchange?: (index: number) => void;
	} = $props();

	const multi = $derived(images.length > 1);

	let overlayEl: HTMLDivElement;

	function show(index: number) {
		zoomed = undefined;
		current = index;
		onchange?.(index);
	}
	const next = () => show((current + 1) % images.length);
	const prev = () => show((current - 1 + images.length) % images.length);

	// Zoom: the stage becomes a scroll container around an enlarged photograph,
	// so touch, trackpad and keyboard pan it natively; a mouse can also drag it.
	const SIZES = '(max-width: 768px) 95vw, 85vw';
	let stage: HTMLDivElement;
	/** The enlarged photograph's size in CSS pixels; undefined while it fits the stage. */
	let zoomed = $state<{ width: number; height: number }>();
	const dimensions = $derived(imageDimensions(images[current].src, 'full'));
	/** Where the photograph lies while it fits the stage, in viewport coordinates. */
	function fitted() {
		const box = stage.getBoundingClientRect();
		const size = fitWithin(dimensions, box);
		return {
			...size,
			left: box.left + (box.width - size.width) / 2,
			top: box.top + (box.height - size.height) / 2
		};
	}
	/** Enlarge around a point of the photograph (fractions of its size), or fit it again. */
	async function toggleZoom(x = 0.5, y = 0.5) {
		if (zoomed) {
			zoomed = undefined;
			return;
		}
		const fit = fitted();
		const scale = zoomScale(dimensions.width, fit.width);
		zoomed = { width: fit.width * scale, height: fit.height * scale };
		await tick();
		stage.scrollTo(
			x * zoomed.width - stage.clientWidth / 2,
			y * zoomed.height - stage.clientHeight / 2
		);
		stage.focus({ preventScroll: true });
	}
	function handleStageClick(event: MouseEvent) {
		if (swiped || dragged) return;
		if (zoomed) return void toggleZoom();
		const fit = fitted();
		const x = (event.clientX - fit.left) / fit.width;
		const y = (event.clientY - fit.top) / fit.height;
		// Around the photograph the stage looks like the backdrop, so it acts like it.
		if (x < 0 || x > 1 || y < 0 || y > 1) onclose();
		else void toggleZoom(x, y);
	}
	let drag: { x: number; y: number; left: number; top: number } | null = null;
	let dragged = false;
	function handleStageDown(event: PointerEvent) {
		dragged = false;
		if (!zoomed || event.pointerType !== 'mouse' || event.button !== 0) return;
		drag = {
			x: event.clientX,
			y: event.clientY,
			left: stage.scrollLeft,
			top: stage.scrollTop
		};
		stage.setPointerCapture(event.pointerId);
	}
	function handleStageMove(event: PointerEvent) {
		if (!drag) return;
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		if (Math.hypot(dx, dy) > 4) dragged = true;
		stage.scrollTo(drag.left - dx, drag.top - dy);
	}

	// The neighbours, so that stepping through an album does not wait. Off when
	// the visitor asked the browser to save data.
	$effect(() => {
		if (!multi) return;
		const { saveData } =
			(navigator as Navigator & { connection?: { saveData?: boolean } }).connection ?? {};
		if (saveData) return;
		const near = [current + 1, current - 1].map(
			(index) => images[(index + images.length) % images.length].src
		);
		const timer = setTimeout(() => {
			for (const src of near) {
				const image = new Image();
				image.sizes = SIZES;
				image.srcset = srcSet(src);
			}
		}, 500);
		return () => clearTimeout(timer);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.stopPropagation();
			if (zoomed) zoomed = undefined;
			else onclose();
		} else if (zoomed && document.activeElement === stage) {
			// The arrow keys pan the enlarged photograph.
		} else if (!multi) return;
		else if (e.key === 'ArrowRight') next();
		else if (e.key === 'ArrowLeft') prev();
	}

	// Swipe: one touch or pen contact moving mostly sideways. A second contact
	// (a pinch) cancels it, and the thumbnail strip keeps its own horizontal
	// scrolling. Mouse users have the arrow buttons and keys.
	const SWIPE_MIN_PX = 50;
	let contacts = 0;
	let swipe: { id: number; x: number; y: number } | null = null;
	let swiped = false;

	function handlePointerDown(e: PointerEvent) {
		swiped = false;
		if (e.pointerType === 'mouse') return;
		contacts++;
		swipe =
			multi && !zoomed && contacts === 1 && !(e.target as Element).closest('.lightbox-thumbs')
				? { id: e.pointerId, x: e.clientX, y: e.clientY }
				: null;
	}
	function handlePointerUp(e: PointerEvent) {
		if (e.pointerType !== 'mouse') contacts = Math.max(0, contacts - 1);
		if (swipe?.id !== e.pointerId) return;
		const dx = e.clientX - swipe.x;
		const dy = e.clientY - swipe.y;
		swipe = null;
		if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
		swiped = true;
		if (dx < 0) next();
		else prev();
	}
	function handlePointerCancel(e: PointerEvent) {
		if (e.pointerType !== 'mouse') contacts = Math.max(0, contacts - 1);
		if (swipe?.id === e.pointerId) swipe = null;
	}

	function handleOverlayClick(e: MouseEvent) {
		// A swipe that starts and ends on the backdrop must not also close it.
		if (swiped) swiped = false;
		else if (e.target === overlayEl) onclose();
	}

	onMount(() => {
		document.addEventListener('keydown', handleKeydown);
		document.body.style.overflow = 'hidden';
	});

	onDestroy(() => {
		if (typeof document === 'undefined') return;
		document.removeEventListener('keydown', handleKeydown);
		document.body.style.overflow = '';
	});
</script>

<!-- Backdrop click-to-close is a pointer convenience; keyboard users have the
     (initially focused) close button, Escape, and the arrow keys. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	class="lightbox-overlay"
	class:has-thumbs={multi}
	bind:this={overlayEl}
	onclick={handleOverlayClick}
	onpointerdown={handlePointerDown}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerCancel}
	role="dialog"
	aria-modal="true"
	aria-label="Image viewer: {name}"
	tabindex="-1"
	use:portal
	use:trapFocus
>
	<button class="lightbox-close" onclick={onclose} aria-label="Close">
		<X size={22} strokeWidth={2} />
	</button>
	<button
		class="lightbox-close lightbox-zoom"
		onclick={() => void toggleZoom()}
		aria-pressed={!!zoomed}
		aria-label="Zoom in"
	>
		{#if zoomed}<ZoomOut size={20} strokeWidth={2} />{:else}<ZoomIn
				size={20}
				strokeWidth={2}
			/>{/if}
	</button>

	{#if multi}
		<button class="lightbox-nav lightbox-nav-prev" onclick={prev} aria-label="Previous image">
			<ChevronLeft size={22} strokeWidth={2.5} />
		</button>
	{/if}

	<div class="lightbox-content">
		<!-- The lightbox stage is 85vw (95vw on a phone), so a wide or high-DPI
		     screen gets the 2000px candidate while a phone stays on the 1200px one. -->
		<!-- Clicking the photograph is a pointer convenience: the zoom button does
		     the same, and once enlarged the stage takes the focus and scrolls. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="lightbox-img"
			class:zoomed
			bind:this={stage}
			tabindex={zoomed ? 0 : -1}
			role={zoomed ? 'group' : undefined}
			aria-label={zoomed ? 'Enlarged photograph, scroll to move' : undefined}
			onclick={handleStageClick}
			onpointerdown={handleStageDown}
			onpointermove={handleStageMove}
			onpointerup={() => (drag = null)}
			onpointercancel={() => (drag = null)}
		>
			<div
				class="photograph"
				style:width={zoomed && `${zoomed.width}px`}
				style:height={zoomed && `${zoomed.height}px`}
			>
				<MediaImage
					src={images[current].src}
					alt={imageAlt(images[current], name)}
					size="full"
					sizes={zoomed ? `${Math.round(zoomed.width)}px` : SIZES}
					priority
				/>
			</div>
		</div>
		<!-- In flow under the image, so a short viewport cannot clip the counter;
		     announced when the image changes. -->
		<div class="lightbox-caption" aria-live="polite" aria-atomic="true">
			{#if multi}<div class="lightbox-counter">
					<span class="sr-only">Image</span>
					{current + 1} / {images.length}
				</div>{/if}
			<MediaCaption image={images[current]} fallback={name} />
		</div>
	</div>

	{#if multi}
		<button class="lightbox-nav lightbox-nav-next" onclick={next} aria-label="Next image">
			<ChevronRight size={22} strokeWidth={2.5} />
		</button>

		<div class="lightbox-thumbs">
			{#each images as img, i (mediaId(img))}
				<button
					type="button"
					class="lightbox-thumb"
					class:active={i === current}
					aria-label="Show image {i + 1} of {images.length}"
					aria-current={i === current}
					onclick={() => show(i)}
				>
					<MediaImage src={img.src} alt="" sizes="60px" fit="cover" low />
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	/* Full-screen image viewer. The overlay is teleported to <body> on mount,
	   which does not affect scoping — the class travels with the element. */
	/* ═══════════════════════════════════════════
	   Lightbox
	   ═══════════════════════════════════════════ */
	.lightbox-overlay {
		position: fixed;
		inset: 0;
		z-index: var(--z-lightbox);
		background: var(--scrim-lightbox);
		display: flex;
		flex-direction: column;
		align-items: center;
		/* `safe` centring degrades to start-alignment when the stage plus its
		   counter, caption and thumb strip exceed a short viewport, so the
		   overflow lands at the bottom where it can be scrolled to rather than
		   above the top edge where it is unreachable. */
		justify-content: safe center;
		overflow-y: auto;
		padding: var(--space-5) 0 var(--space-3);
		/* What the caption takes under the photograph, with the padding. */
		--stage-rest: 116px;
		animation: fadeIn var(--duration-slow) var(--ease-out);
		/* Horizontal drags reach the swipe handlers instead of panning the page. */
		touch-action: pan-y pinch-zoom;
	}

	/* A set also has the counter line and the thumbnail strip. */
	.lightbox-overlay.has-thumbs {
		--stage-rest: 206px;
	}

	.lightbox-close {
		position: absolute;
		top: 18px;
		right: 22px;
		width: 44px;
		height: 44px;
		border: 1px solid rgb(var(--color-on-dark-rgb) / 0.15);
		background: rgb(var(--color-on-dark-rgb) / 0.05);
		color: var(--color-on-dark);
		font-size: var(--text-3xl);
		cursor: pointer;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0.7;
		transition:
			background-color var(--duration-base) var(--ease-out),
			border-color var(--duration-base) var(--ease-out),
			opacity var(--duration-base) var(--ease-out);
		z-index: var(--z-lightbox-ui);
		backdrop-filter: blur(var(--scrim-blur-strong));
	}

	.lightbox-zoom {
		top: 74px;
	}

	.lightbox-close:hover {
		opacity: 1;
		background: rgb(var(--color-on-dark-rgb) / 0.12);
		border-color: rgb(var(--color-on-dark-rgb) / 0.3);
	}

	/* The stage is a column so the caption sits in flow under the image and the
	   overlay's centring accounts for its height. Only the image is capped at
	   a dynamic height so the caption and thumbnails stay in view without overflow. */
	.lightbox-content {
		position: relative;
		max-width: 85vw;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
	}

	.lightbox-img {
		width: 85vw;
		height: calc(100dvh - var(--stage-rest));
		min-height: 160px;
		overflow: hidden;
		border-radius: var(--radius-sm);
		cursor: zoom-in;
		user-select: none;
	}
	.lightbox-img.zoomed {
		display: flex;
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scrollbar-color: rgb(var(--color-on-dark-rgb) / 0.4) transparent;
		cursor: zoom-out;
		touch-action: pan-x pan-y pinch-zoom;
	}
	.photograph {
		width: 100%;
		height: 100%;
		flex-shrink: 0;
		margin: auto;
	}
	/* No mat around a photograph shown on the dark backdrop. */
	.photograph :global(.media) {
		background: none;
	}
	.photograph :global(img) {
		-webkit-user-drag: none;
	}
	.photograph :global(.media-error) {
		color: var(--color-on-dark);
	}

	/* width:0 + min-width:100% keeps the stage sized by the image alone, so a
	   long caption wraps at the image's width instead of stretching the stage
	   out towards 85vw and reading as detached from the photo. */
	.lightbox-caption {
		width: 0;
		min-width: 100%;
		text-align: center;
		color: rgb(var(--color-on-dark-rgb) / 0.7);
		font-family: var(--font-body);
		font-size: var(--text-md);
		font-style: normal;
		font-weight: normal;
		line-height: var(--leading-snug);
	}

	.lightbox-caption :global(.media-caption) {
		font-size: inherit;
	}

	.lightbox-counter {
		margin-bottom: var(--space-1);
		text-align: center;
		color: rgb(var(--color-on-dark-rgb) / 0.6);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		letter-spacing: var(--tracking-mono);
	}

	.lightbox-nav {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		width: 48px;
		height: 48px;
		border: 1px solid rgb(var(--color-on-dark-rgb) / 0.1);
		border-radius: 50%;
		background: rgb(var(--color-on-dark-rgb) / 0.06);
		color: var(--color-on-dark);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition:
			background-color var(--duration-base) var(--ease-out),
			border-color var(--duration-base) var(--ease-out);
		z-index: var(--z-lightbox-ui);
		backdrop-filter: blur(var(--scrim-blur-strong));
	}

	.lightbox-nav:hover {
		background: rgb(var(--color-on-dark-rgb) / 0.15);
		border-color: rgb(var(--color-on-dark-rgb) / 0.25);
	}

	/* The icon is a Lucide component, so its <svg> is compiled in that
	   component's scope, not ours — the selector must be :global(). */
	.lightbox-nav :global(svg) {
		width: 22px;
		height: 22px;
	}

	.lightbox-nav-prev {
		left: 24px;
	}

	.lightbox-nav-next {
		right: 24px;
	}

	.lightbox-thumbs {
		display: flex;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		max-width: 85vw;
		overflow-x: auto;
		margin-top: var(--space-3);
		background: rgb(var(--color-header-bg-rgb) / 0.7);
		border: 1px solid rgb(var(--color-on-dark-rgb) / 0.12);
		border-radius: var(--radius-md);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		scrollbar-width: thin;
		scrollbar-color: rgb(var(--color-on-dark-rgb) / 0.25) transparent;
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.3);
		flex-shrink: 0;
	}

	.lightbox-thumb {
		width: 60px;
		height: 42px;
		flex-shrink: 0;
		padding: 0;
		background: none;
		border-radius: var(--radius-sm);
		overflow: hidden;
		cursor: pointer;
		border: 2px solid transparent;
		opacity: 0.55;
		transition:
			border-color var(--duration-fast) var(--ease-out),
			opacity var(--duration-fast) var(--ease-out),
			transform var(--duration-fast) var(--ease-out);
	}

	.lightbox-thumb:hover {
		opacity: 0.85;
		transform: translateY(-2px);
	}

	.lightbox-thumb.active {
		opacity: 1;
		border-color: var(--color-accent);
		box-shadow: 0 0 0 1px var(--color-accent);
		transform: translateY(-2px);
	}

	/* A thumbnail that fails to load keeps MediaImage's icon, without the label
	   that would not fit in the strip. */
	.lightbox-thumb :global(.media-error) {
		padding: 0;
	}
	.lightbox-thumb :global(.media-error span) {
		display: none;
	}

	@media (max-width: 768px) {
		.lightbox-overlay {
			/* The buttons get a row of their own above the photograph. */
			padding: 64px 0 var(--space-2);
			--stage-rest: 150px;
		}

		.lightbox-overlay.has-thumbs {
			--stage-rest: 232px;
		}

		.lightbox-close {
			top: 10px;
			right: 12px;
		}

		.lightbox-zoom {
			right: 64px;
		}

		.lightbox-nav {
			width: 44px;
			height: 44px;
		}

		.lightbox-nav-prev {
			left: 10px;
		}

		.lightbox-nav-next {
			right: 10px;
		}

		.lightbox-content {
			max-width: 95vw;
		}

		.lightbox-img {
			width: 95vw;
		}

		.lightbox-thumbs {
			max-width: 95vw;
			padding: var(--space-1-5) var(--space-2);
			gap: var(--space-1-5);
			margin-top: var(--space-2);
		}

		.lightbox-thumb {
			width: 48px;
			height: 36px;
		}
	}
</style>
