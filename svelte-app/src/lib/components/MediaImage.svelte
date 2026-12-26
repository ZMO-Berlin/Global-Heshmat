<script lang="ts">
	import { onMount } from 'svelte';
	import { ImageOff } from '@lucide/svelte';
	import {
		thumbUrl,
		webUrl,
		fullUrl,
		cardSrcSet,
		srcSet,
		imageDimensions
	} from '#lib/utils/image.js';
	let {
		src,
		alt = '',
		size = 'card',
		sizes = '100vw',
		priority = false,
		low = false,
		fit = 'contain'
	}: {
		src: string;
		alt?: string;
		size?: 'card' | 'web' | 'full';
		sizes?: string;
		priority?: boolean;
		/** Supporting imagery (thumbnail strips): yields bandwidth to the main
		 * photo even when it is on screen, where Chrome would otherwise raise it. */
		low?: boolean;
		fit?: 'contain' | 'cover';
	} = $props();
	let failed = $state(false);
	let img: HTMLImageElement | undefined = $state();
	const dimensions = $derived(imageDimensions(src, size === 'card' ? 'thumb' : size));
	$effect(() => {
		void src;
		failed = false;
	});
	onMount(() => {
		// An eager SSR image can fail before Svelte attaches `onerror`.
		if (img?.complete && img.naturalWidth === 0) failed = true;
	});
</script>

<span class="media" class:failed>
	<img
		bind:this={img}
		src={size === 'card' ? thumbUrl(src) : size === 'full' ? fullUrl(src) : webUrl(src)}
		srcset={size === 'card' ? cardSrcSet(src) : srcSet(src)}
		{sizes}
		{alt}
		width={dimensions.width}
		height={dimensions.height}
		loading={priority ? 'eager' : 'lazy'}
		fetchpriority={priority ? 'high' : low ? 'low' : 'auto'}
		decoding="async"
		style:object-fit={fit}
		onerror={() => (failed = true)}
		onload={() => (failed = false)}
	/>
	{#if failed}<span class="media-error" role="img" aria-label={alt || 'Image unavailable'}>
			<ImageOff size={24} aria-hidden="true" /><span>Image unavailable</span>
		</span>{/if}
</span>

<style>
	.media {
		display: grid;
		grid-template-areas: 'image';
		width: 100%;
		height: 100%;
		min-height: 0;
		background: var(--color-surface-image);
		overflow: hidden;
	}
	img {
		grid-area: image;
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
	}
	.failed img {
		visibility: hidden;
	}
	.media-error {
		grid-area: image;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-3);
		color: var(--color-text-secondary);
		font: var(--text-sm) var(--font-body);
	}
</style>
