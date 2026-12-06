<script lang="ts">
	import Modal from '#lib/components/Modal.svelte';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { aboutContent as about } from '#lib/data/about.js';
	import zmoLogo from '#lib/assets/logo-zmo-small.webp';

	const store = getBrowseStore();
</script>

<Modal open={store.aboutOpen} title={about.title} onclose={() => (store.aboutOpen = false)}>
	<p>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<strong>{@html about.intro}</strong><br />{about.subtitle}
	</p>

	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<p>{@html about.context}</p>

	{#each about.paragraphs as paragraph, i (i)}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<p>{@html paragraph}</p>
	{/each}

	<p>
		More information:<br />
		<a href={about.publicationUrl} target="_blank" rel="noopener noreferrer external">
			{about.publicationLabel}
		</a>
		{#each about.moreInfo as link (link.url)}
			<br />
			<a href={link.url} target="_blank" rel="noopener noreferrer external">{link.label}</a>
		{/each}
	</p>

	<h3>Videos</h3>
	<div class="videos">
		{#each about.videos as video (video.url)}
			<a href={video.url} target="_blank" rel="noopener noreferrer external">
				&#9654; {video.label}
			</a>
		{/each}
	</div>

	<div class="impressum">
		<!-- The ZMO credit lives here on phones and tablets, where the tab bar
		     replaces the footer that carries it on desktop. -->
		<a
			class="zmo-logo"
			href={about.impressum.website}
			target="_blank"
			rel="noopener noreferrer external"
		>
			<img
				src={zmoLogo}
				alt="Leibniz-Zentrum Moderner Orient (ZMO)"
				width="80"
				height="74"
				loading="lazy"
			/>
		</a>
		<strong>Impressum</strong><br />
		Idea &amp; Research:
		<a href={about.impressum.ideaResearch.url} target="_blank" rel="noopener noreferrer external">
			{about.impressum.ideaResearch.name}
		</a>, {about.impressum.ideaResearch.affiliation}<br />
		Configuration:
		{#each about.impressum.configuration as person, i (person.name)}
			{#if i},
			{/if}
			{#if person.url}
				<a href={person.url} target="_blank" rel="noopener noreferrer external">{person.name}</a>
			{:else}
				{person.name}
			{/if}
		{/each}
		<br />
		Development:
		<a href={about.impressum.development.url} target="_blank" rel="noopener noreferrer external">
			{about.impressum.development.name}
		</a>, {about.impressum.development.affiliation}<br />
		With contributions from {about.impressum.contributions}<br />
		<a href={about.impressum.website} target="_blank" rel="noopener noreferrer external">
			www.zmo.de
		</a><br /><br />
		{about.impressum.thanks}
	</div>
</Modal>

<style>
	/* The modal chrome styles the shared prose (paragraphs, links, h3); the
	   About-only blocks are styled here, where their markup lives. */
	.videos {
		margin-top: var(--space-3);
	}

	.videos a {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin: var(--space-2) 0;
		padding: var(--space-2-5) var(--space-4);
		background: var(--color-surface-warm);
		border-radius: var(--radius-sm);
		border: 1px solid var(--color-border);
		text-decoration: none;
		font-size: var(--text-base);
		font-weight: var(--weight-medium);
		transition:
			background-color var(--duration-base) var(--ease-out),
			border-color var(--duration-base) var(--ease-out),
			color var(--duration-base) var(--ease-out);
	}

	/* Ink on the accent tint: --color-accent-text reads at only 4.33:1 on it. */
	.videos a:hover {
		background: var(--color-accent-light);
		border-color: var(--color-accent);
		color: var(--color-ink);
	}

	.impressum {
		margin-top: var(--space-7);
		padding-top: var(--space-5-5);
		border-top: 1px solid var(--color-border);
		font-size: var(--text-base);
		color: var(--color-text-muted);
		line-height: var(--leading-relaxed);
	}

	.zmo-logo {
		display: block;
		width: fit-content;
		margin-bottom: var(--space-3);
	}
	.zmo-logo img {
		display: block;
	}
</style>
