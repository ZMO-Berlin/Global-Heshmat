<script lang="ts">
	import { resolve } from '$app/paths';
	import MemoirPages from './MemoirPages.svelte';
	import { aboutContent as about } from '#lib/data/about.js';
	import { entryByKey } from '#lib/data/entries.js';
	import { memoirEntities } from '#lib/data/memoir.js';
	import type { OpenPassage } from '#lib/data/memoir-text.js';
	import { unrecordedWorks } from '#lib/data/memoir-view.js';
	import { mailtoHref } from '#lib/utils/mailto.js';
	import { countLabel } from '#lib/utils/text.js';

	let { onopen }: { onopen: OpenPassage } = $props();

	// Works the book names that have no record here: leads for the missing-works search.
	const works = unrecordedWorks(memoirEntities, entryByKey);
	const contact = mailtoHref(
		about.contactEmail,
		'Global Heshmat — a work named in the memoir',
		'Work named in the memoir:\n\nSame as a work in the collection, or where it is now:\n\nSource:\n'
	);
	// "1954, 1968 · 2 mentions · " before the page buttons.
	const meta = (work: (typeof works)[number]) =>
		[
			...(work.years?.length ? [work.years.join(', ')] : []),
			countLabel(work.mentions, 'mention'),
			...(work.mentions ? [''] : [])
		].join(' · ');
</script>

<section id="unrecorded" aria-labelledby="unrecorded-heading">
	<h3 id="unrecorded-heading">Not yet in the collection</h3>
	<p>
		The book names {countLabel(works.length, 'work')} that this collection has no record of. They are
		leads for the search for <a href={resolve('/missing')}>Heshmat’s missing works</a>. Some may be
		works already recorded here under another name: the names are the method’s English renderings,
		not titles an editor has checked. If you can match one to a record, or know where one is, please
		<a href={contact}>write to the research team</a>.
	</p>
	<ul class="works">
		{#each works as work (work.id)}<li>
				<span class="name" dir="auto">{work.name}</span>
				<span class="name-ar" lang="ar" dir="rtl">{work.nameAr}</span>
				<span class="meta">
					{meta(work)}{#if work.mentions}<MemoirPages entity={work} {onopen} />{/if}
				</span>
			</li>{/each}
	</ul>
</section>

<style>
	.works {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: var(--space-4) var(--space-7);
		margin-top: var(--space-4);
	}
	.works li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
	}
	.name {
		font: var(--weight-semibold) var(--text-lg) / var(--leading-snug) var(--font-display);
	}
	.name-ar {
		color: var(--color-text-secondary);
	}
	.meta {
		flex-basis: 100%;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
</style>
