<script lang="ts">
	import { ImageOff, X } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { entryImages, entryKey, entryTitle } from '#lib/utils/collection.js';
	import EntryTools from './EntryTools.svelte';
	import EvidencePanel from './EvidencePanel.svelte';
	import MemoirMentions from './MemoirMentions.svelte';
	import { relatedPeople as peopleFor } from '#lib/data/people-relations.js';
	import { trailsOf } from '#lib/data/trail-membership.js';
	import { resolve } from '$app/paths';
	import Gallery from './Gallery.svelte';
	import VideoPlayer from './VideoPlayer.svelte';
	import { aboutContent as about } from '#lib/data/about.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { youTubeId } from '#lib/utils/video.js';
	import { artworkInfoSubject, mailtoHref } from '#lib/utils/mailto.js';

	let { galleryView = false }: { galleryView?: boolean } = $props();
	const store = getBrowseStore();

	// The entry detail shows either an artwork or a place of residence (never
	// both — the store enforces that). The header (name) and image gallery are
	// shared; only the body details differ between the two. It is a panel over
	// the map in map view and the full album page in gallery view.
	const artwork = $derived(store.selectedArtwork);
	const residence = $derived(store.selectedResidence);
	const item = $derived(artwork ?? residence);
	const relatedPeople = $derived(item ? peopleFor(entryKey(item)) : []);
	const trails = $derived(item ? trailsOf(item) : []);

	const isSearch = $derived(artwork?.status === 'search');
	const tagClass = $derived(
		isSearch ? 'tag-search' : artwork?.movement ? 'tag-moved' : 'tag-located'
	);
	const tagText = $derived(isSearch ? 'To be found' : artwork?.movement ? 'Relocated' : 'Located');
	const images = $derived(item ? entryImages(item) : []);

	// Focus the entry heading when an item opens. Both routes into an entry
	// unmount whatever the user was on — a search result unmounts the input
	// they typed in, a collection-panel link unmounts the link itself — and
	// SvelteKit then resets focus to <body>, stranding a keyboard user at the
	// top of the document while the entry they opened sits below.
	//
	// Deferred to the next frame precisely because of that reset: focusing
	// synchronously in the effect happens first and gets overwritten.
	let headingEl: HTMLElement | undefined = $state();
	let lastId: string | null = null;

	$effect(() => {
		if (!item) {
			lastId = null;
			return;
		}
		if (entryKey(item) === lastId) return;
		lastId = entryKey(item);
		// No cleanup that cancels this frame: the effect re-runs when the store
		// settles, and cancelling on re-run would kill the pending focus before
		// it ever fired.
		requestAnimationFrame(() => {
			if (!store.photo) headingEl?.focus();
		});
	});

	function close() {
		// The selection is derived from the entry route's page data, so leaving
		// the route for the origin page closes the entry.
		void goto(store.closeHref, { reset: false });
	}
</script>

<aside
	class="entry-detail"
	class:gallery-view={galleryView}
	class:open={item !== null}
	aria-label={item ? `Details: ${item.name}` : 'Details'}
	inert={item === null}
>
	{#if item}
		<div class="entry-header">
			<h1 dir="auto" tabindex="-1" bind:this={headingEl}>{entryTitle(item)}</h1>
			<a
				class="btn-close"
				href={store.closeHref}
				onclick={(event) => {
					event.preventDefault();
					close();
				}}
				aria-label={store.closeLabel}
			>
				<X size={20} strokeWidth={2.25} />
			</a>
		</div>
		<div class="entry-body">
			{#if images.length > 0}
				<!-- Keyed so switching items rebuilds the gallery from image 0
				     instead of reusing the instance (whose index could point
				     past the end of a shorter image list). -->
				{#key entryKey(item)}
					<Gallery
						{images}
						name={item.name}
						sizes={galleryView
							? '(max-width: 768px) 100vw, (max-width: 1320px) 60vw, 792px'
							: '(max-width: 768px) 100vw, 460px'}
					/>
				{/key}
			{:else}
				<div class="entry-image">
					<div class="entry-image-placeholder">
						<ImageOff size={44} strokeWidth={1.75} />
						<span>Image coming soon</span>
					</div>
				</div>
			{/if}

			<div class="entry-content" id="details">
				{#if item.displayTitle}<p class="full-title" dir="auto">{item.name}</p>{/if}
				<a
					class="detail-map-link"
					href={store.entryHref(item, { view: galleryView ? 'map' : 'gallery' })}
				>
					{galleryView ? 'View on map' : 'View album'}
				</a>
				{#if artwork}
					<div class="entry-meta">
						<span class="tag {tagClass}">{tagText}</span>
						<span dir="auto">{artwork.city}, {artwork.country}</span>
					</div>
					<div class="entry-address" dir="auto">{artwork.address}</div>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- content is from our own data files, not user input -->
					<div class="entry-desc" dir="auto">{@html artwork.desc}</div>

					{#if artwork.movement}
						<div class="entry-movement">
							<strong>Relocated {artwork.movement.year}</strong><br />
							From: {artwork.movement.fromName}<br />
							To: {artwork.city}
						</div>
					{/if}

					{#if artwork.video}
						{@const videoId = youTubeId(artwork.video)}
						{#if videoId}
							<div class="entry-video">
								<!-- The privacy-enhanced host sets no cookies until the visitor plays. -->
								<iframe
									src="https://www.youtube-nocookie.com/embed/{videoId}"
									allowfullscreen
									loading="lazy"
									referrerpolicy="strict-origin-when-cross-origin"
									title="Video: {entryTitle(item)}"
								></iframe>
							</div>
						{/if}
					{/if}

					{#if artwork.videoFile}
						<VideoPlayer src={artwork.videoFile} caption={artwork.videoCaption} />
					{/if}

					{#if artwork.links && artwork.links.length > 0}
						<div class="entry-links">
							{#each artwork.links as link (link.url)}
								<a href={link.url} target="_blank" rel="noopener noreferrer external">
									{link.label} &rarr;
								</a>
							{/each}
						</div>
					{/if}

					{#if isSearch}
						<!-- The "location unconfirmed" statement lives in EvidencePanel below. -->
						<div class="entry-contact">
							Do you know where this artwork is? Please contact
							<a href={mailtoHref(about.contactEmail, artworkInfoSubject(artwork))}>
								{about.contactEmail}
							</a>
						</div>
					{/if}
				{:else if residence}
					<div class="entry-meta">
						<span class="tag tag-residence">Place of residence</span>
						<span dir="auto">{residence.city}, {residence.country}</span>
					</div>
					{#if residence.years}
						<div class="entry-address" dir="auto">{residence.years}</div>
					{/if}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- content is from our own data files, not user input -->
					<div class="entry-desc" dir="auto">{@html residence.desc}</div>
				{/if}
				{#if relatedPeople.length}<section class="related related-people">
						<h2>People</h2>
						<ul>
							{#each relatedPeople as person (person.slug)}<li>
									<a href={store.personHref(person)}>{person.name}</a>
								</li>{/each}
						</ul>
					</section>{/if}
				{#if trails.length}<section
						class="related related-trails"
						aria-labelledby="entry-trails-heading"
					>
						<h2 id="entry-trails-heading">Trails</h2>
						<p class="trails-intro">A stop on these reading sequences through the collection:</p>
						<ul>
							{#each trails as trail (trail.id)}<li>
									<a href="{resolve('/trails')}#{trail.id}">{trail.title}</a>
								</li>{/each}
						</ul>
					</section>{/if}
				{#key entryKey(item)}<MemoirMentions
						record={entryKey(item)}
						subject={artwork ? 'this work or its site' : 'this place'}
					/>{/key}
				<EvidencePanel {item} />
				{#key entryKey(item)}<EntryTools {item} />{/key}
			</div>
		</div>
	{/if}
</aside>

<style>
	.related {
		border-top: 1px solid var(--color-border);
		margin-top: var(--space-5);
		padding-top: var(--space-4);
	}
	.related h2 {
		font: var(--weight-semibold) var(--text-2xl) var(--font-display);
	}
	.trails-intro {
		margin-bottom: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
	.related ul {
		list-style: none;
		padding: 0;
	}
	.related a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--color-primary-text);
		text-underline-offset: 3px;
	}
	.full-title {
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		margin-bottom: var(--space-3);
	}
	.detail-map-link {
		display: inline-flex;
		min-height: 44px;
		align-items: center;
		color: var(--color-primary-text);
		text-underline-offset: 3px;
		margin-bottom: var(--space-3);
	}
	.entry-detail.gallery-view {
		--gallery-content-inset: 0px;
		width: 100%;
		box-shadow: none;
		background: var(--color-surface-warm);
	}
	.gallery-view .entry-header {
		max-width: 1320px;
		width: 100%;
		margin: auto;
	}
	.gallery-view .entry-body {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr);
		align-items: start;
		gap: var(--space-7);
		width: 100%;
		max-width: 1320px;
		margin: auto;
		padding: var(--space-5) var(--space-7) var(--space-8);
	}
	.gallery-view .entry-content {
		padding: 0;
	}
	@media (max-width: 768px) {
		.gallery-view .entry-body {
			display: block;
			padding: var(--space-4);
		}
		.gallery-view .entry-content {
			padding: var(--space-6) 0;
		}
	}

	/* Detail for the selected artwork or place of residence.
	   Rules reaching into .entry-desc are :global() because that block holds
	   {@html} from the data files, which Svelte's scoping class never touches. */
	/* ═══════════════════════════════════════════
	   Entry detail
	   ═══════════════════════════════════════════ */
	.entry-detail {
		--gallery-content-inset: var(--space-7);
		position: fixed;
		top: calc(var(--header-height) + var(--filter-height));
		right: 0;
		bottom: var(--footer-height);
		width: var(--detail-width);
		background: var(--color-surface);
		z-index: var(--z-detail);
		transform: translateX(100%);
		transition: transform var(--duration-slower) var(--ease-out);
		box-shadow: var(--shadow-detail);
		display: flex;
		flex-direction: column;
	}

	.entry-detail.open {
		transform: translateX(0);
	}

	.entry-header {
		padding: var(--space-5-5) var(--space-7) var(--space-4-5);
		border-bottom: 1px solid var(--color-border);
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		flex-shrink: 0;
	}

	/* Editorial accent rule under the title — a small museum-catalogue flourish
	   that visually anchors the article that follows. */
	.entry-header h1 {
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		font-weight: var(--weight-semibold);
		color: var(--color-ink);
		line-height: var(--leading-tight);
		letter-spacing: var(--tracking-tight);
		flex: 1;
		padding-right: var(--space-3-5);
		outline: none;
	}

	.entry-header h1::after {
		content: '';
		display: block;
		width: 40px;
		height: 2px;
		background: var(--color-accent);
		margin-top: var(--space-2-5);
		border-radius: 1px;
	}

	.entry-body {
		padding: 0 0 var(--space-7);
		overflow-y: auto;
		flex: 1;
		scrollbar-width: thin;
		scrollbar-color: var(--color-border) transparent;
	}

	.entry-image {
		width: 100%;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		background: var(--color-surface-image);
		position: relative;
	}

	.entry-image-placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		color: var(--color-text-placeholder);
	}

	/* The icon is a Lucide component, so its <svg> is compiled in that
	   component's scope, not ours — the selector must be :global(). */
	.entry-image-placeholder :global(svg) {
		width: 44px;
		height: 44px;
		margin-bottom: var(--space-2-5);
		opacity: 0.75;
	}

	.entry-image-placeholder span {
		font-family: var(--font-display);
		font-size: var(--text-md);
		font-style: italic;
	}

	.entry-content {
		padding: var(--space-5-5) var(--space-7);
	}

	.entry-meta {
		font-size: var(--text-base);
		color: var(--color-text-muted);
		margin-bottom: var(--space-4-5);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
	}

	.entry-meta .tag {
		padding: 3px var(--space-2-5);
		border-radius: var(--radius-sm);
		font-size: var(--text-xs);
		font-weight: var(--weight-semibold);
		letter-spacing: var(--tracking-wider);
		text-transform: uppercase;
	}

	.tag-located {
		background: var(--color-primary-light);
		color: var(--color-primary-text);
	}

	.tag-search {
		background: var(--color-search-light);
		color: var(--color-search-text);
	}

	.tag-moved {
		background: var(--color-moved-light);
		color: var(--color-moved-text);
	}

	/* No handpicked --color-residence-light exists, so derive a soft tint from the
	   residence rgb triplet (same approach as --color-accent-light). */
	.tag-residence {
		background: rgb(var(--color-residence-rgb) / 0.12);
		color: var(--color-residence);
	}

	.entry-desc {
		font-size: var(--text-md);
		line-height: var(--leading-prose);
		color: var(--color-text);
		margin-bottom: var(--space-5-5);
	}

	.entry-desc :global(a) {
		color: var(--color-primary-text);
		text-decoration-color: rgb(var(--color-primary-rgb) / 0.3);
		text-underline-offset: 2px;
		transition: text-decoration-color var(--duration-fast) var(--ease-out);
	}

	.entry-desc :global(a:hover) {
		text-decoration-color: var(--color-primary-text);
	}

	/* Addresses, Plus Codes and periods are reference data: upright in the UI
	   face, so street names and postcodes stay legible (the display italic
	   set them small, with old-style figures). */
	.entry-address {
		font-family: var(--font-body);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
		margin-bottom: var(--space-4-5);
		line-height: var(--leading-normal);
	}

	.entry-video {
		margin: var(--space-4-5) 0;
		border-radius: var(--radius-md);
		overflow: hidden;
		box-shadow: var(--shadow-sm);
	}

	.entry-video iframe {
		width: 100%;
		aspect-ratio: 16 / 9;
		border: none;
	}

	.entry-links {
		margin-top: var(--space-4-5);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1-5);
	}

	.entry-links a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: var(--space-1-5) var(--space-3-5);
		background: var(--color-surface-warm);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		color: var(--color-ink);
		text-decoration: none;
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		transition:
			background-color var(--duration-base) var(--ease-out),
			border-color var(--duration-base) var(--ease-out),
			color var(--duration-base) var(--ease-out);
	}

	.entry-links a:hover {
		background: var(--color-accent-light);
		border-color: var(--color-accent);
		color: var(--color-accent-text);
	}

	.entry-movement {
		margin: var(--space-4-5) 0;
		padding: var(--space-3-5) var(--space-4-5);
		background: var(--color-moved-light);
		border: 1px solid rgb(var(--color-moved-rgb) / 0.22);
		border-radius: var(--radius-md);
		font-size: var(--text-base);
		line-height: var(--leading-relaxed);
	}

	.entry-contact {
		margin-top: var(--space-5-5);
		padding: var(--space-3-5) var(--space-4-5);
		background: var(--color-search-light);
		border-radius: var(--radius-md);
		font-size: var(--text-base);
		line-height: var(--leading-relaxed);
		border: 1px solid rgb(var(--color-search-rgb) / 0.15);
	}

	.entry-contact a {
		color: var(--color-primary-text);
		font-weight: var(--weight-medium);
	}

	/* On phones the entry is a sheet that leaves the place in view above it; the
	   album page keeps the full height. */
	@media (max-width: 768px) and (min-height: 501px) {
		.entry-detail:not(.gallery-view) {
			--gallery-stage-height: clamp(180px, 28dvh, 260px);
			top: calc(var(--header-height) + var(--filter-height) + var(--map-peek));
			width: 100%;
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
			box-shadow: var(--shadow-lg);
			transform: translateY(100%);
			overflow: hidden;
		}
		.entry-detail.open:not(.gallery-view) {
			transform: none;
		}
		.entry-detail:not(.gallery-view) .entry-header {
			padding: var(--space-3) var(--space-4);
		}
		.entry-detail:not(.gallery-view) .entry-header h1 {
			font-size: var(--text-2xl);
		}
	}
</style>
