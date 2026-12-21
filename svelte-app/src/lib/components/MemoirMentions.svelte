<script lang="ts">
	import LoadFailed from './LoadFailed.svelte';
	import { tick, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import MemoirPages from './MemoirPages.svelte';
	import { memoirBookRef as book, memoirNamesFor } from '#lib/data/memoir-records.js';
	import type { MemoirName } from '#lib/data/memoir-text.js';
	import { countLabel } from '#lib/utils/text.js';

	// "In the memoir" on a record page: the names Heshmat's autobiography uses for
	// this work, residence or person, each with its pages. A page opens the passage;
	// the dialog's code and the book's text load only then.
	let { record, subject }: { record: string; subject: string } = $props();

	const names = $derived(memoirNamesFor(record));
	// Names the extraction gave to the building or site a work stands in.
	const siteName = (name: MemoirName) => record.startsWith('artwork:') && name.type !== 'artwork';

	type PassageDialog = Component<{
		entity: MemoirName;
		page: number;
		doi: string;
		onclose: () => void;
	}>;
	let Passage = $state<PassageDialog>();
	let reading = $state<{ entity: MemoirName; page: number; opener: HTMLButtonElement }>();
	let failed = $state<{ entity: MemoirName; page: number; opener: HTMLButtonElement }>();
	async function open(entity: MemoirName, page: number, opener: HTMLButtonElement) {
		failed = undefined;
		try {
			// Offline, or once a deployment has replaced the chunk, the import fails.
			Passage ??= (await import('./MemoirPassage.svelte')).default;
		} catch {
			failed = { entity, page, opener };
			return;
		}
		reading = { entity, page, opener };
	}
	async function close() {
		const opener = reading?.opener;
		reading = undefined;
		await tick();
		opener?.focus();
	}
</script>

{#if names.length}<section class="memoir-mentions" aria-labelledby="memoir-mentions-heading">
		<h2 id="memoir-mentions-heading">In the memoir</h2>
		<p>
			Heshmat’s autobiography, <cite>{book.title}</cite> ({book.year}), names {subject}:
		</p>
		<ul>
			{#each names as name (name.id)}<li>
					<span class="name" dir="auto">{name.name}</span>
					<span class="name-ar" lang="ar" dir="rtl">{name.nameAr}</span>
					{#if siteName(name)}<span class="site">the building or site</span>{/if}
					<span class="refs">
						{countLabel(name.mentions, 'mention')}{name.mentions
							? ' · '
							: ''}{#if name.mentions}<MemoirPages entity={name} onopen={open} />{/if}
					</span>
				</li>{/each}
		</ul>
		{#if failed}<div role="alert">
				<LoadFailed
					what="The passage"
					onretry={() => failed && void open(failed.entity, failed.page, failed.opener)}
				/>
			</div>{/if}
		<p class="note">
			The names were found by an experimental, AI-assisted method that an editor has not yet
			checked. See the <a href={resolve('/memoir')}>Memoir page</a> for how it was done.
		</p>
	</section>{/if}
{#if reading && Passage}<Passage
		entity={reading.entity}
		page={reading.page}
		doi={book.doi}
		onclose={close}
	/>{/if}

<style>
	.memoir-mentions {
		border-top: 1px solid var(--color-border);
		margin-top: var(--space-5);
		padding-top: var(--space-4);
	}
	h2 {
		font: var(--weight-semibold) var(--text-2xl) var(--font-display);
	}
	ul {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--space-3);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
	}
	.name {
		font-weight: var(--weight-semibold);
	}
	.name-ar {
		font-size: var(--text-lg);
		color: var(--color-text-secondary);
	}
	.site {
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
	.refs {
		flex-basis: 100%;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
	.note {
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}
	.note a {
		color: var(--color-primary-text);
		text-underline-offset: 3px;
	}
</style>
