<script lang="ts">
	import type { Person } from '#lib/data/types.js';
	import { entryByKey } from '#lib/data/entries.js';
	import { circleCounts, groupPeople } from '#lib/utils/people.js';
	import { entryTitle, type Entry } from '#lib/utils/collection.js';
	import { countLabel } from '#lib/utils/text.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import TrailThumb from './TrailThumb.svelte';

	// Loaded by PeopleGroups.svelte when its disclosure first opens.
	let { people }: { people: readonly Person[] } = $props();
	const store = getBrowseStore();
	const sections = $derived(groupPeople(people));
	const counts = $derived(circleCounts(people));
	const records = (person: Person) =>
		person.relatedEntries.map(entryByKey).filter((entry): entry is Entry => entry !== undefined);
	const captionId = $props.id();
</script>

<figure aria-labelledby={captionId}>
	<figcaption id={captionId}>
		{countLabel(counts.profiles, 'profile')} in {countLabel(counts.groups, 'group')}, in the order
		of the source document. {countLabel(counts.linkedProfiles, 'profile')} name records in the collection
		({countLabel(counts.links, 'link')}), shown beside the name. A person listed in two groups
		appears in both.
	</figcaption>
	<ol class="groups">
		{#each sections as { group, members } (group.id)}
			<li class="group">
				<p class="group-name">
					{group.name}<span class="group-count">{members.length}</span>
				</p>
				<ul class="members">
					{#each members as person (person.slug)}
						{@const linked = records(person)}
						<li>
							<a class="member" href={store.personHref(person)}>{person.name}</a>
							{#if linked.length}<ul class="works" aria-label="Linked to">
									{#each linked as entry (entry.kind + entry.id)}<li>
											<a
												href={store.entryHref(entry, { view: 'gallery' })}
												title={entryTitle(entry)}
											>
												<TrailThumb item={entry} sizes="56px" /><span class="sr-only">
													{entryTitle(entry)}
												</span>
											</a>
										</li>{/each}
								</ul>{/if}
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ol>
</figure>

<style>
	figcaption {
		max-width: 75ch;
		margin-block: var(--space-4);
		font-size: var(--text-sm);
		color: var(--color-text-secondary);
	}
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
		gap: var(--space-4);
		list-style: none;
		padding: 0;
	}
	.group {
		padding: var(--space-3) var(--space-4) var(--space-4);
		border: 1px solid var(--color-border);
		border-top: 2px solid var(--color-accent);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	/* The section labels of the grouped list below, at card scale. */
	:global(.research-inner) .group-name {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		color: var(--color-accent-text);
		font-size: var(--text-xs);
		font-weight: var(--weight-semibold);
		letter-spacing: var(--tracking-wider);
		text-transform: uppercase;
	}
	.group-count {
		color: var(--color-text-muted);
		font-variant-numeric: tabular-nums;
	}
	.members {
		list-style: none;
		padding: 0;
	}
	.members > li + li {
		border-top: 1px solid var(--color-border-light);
	}
	.member {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		color: var(--color-primary-text);
		font: var(--weight-semibold) var(--text-lg) var(--font-display);
		text-underline-offset: 3px;
	}
	.works {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1-5);
		padding: 0 0 var(--space-2);
		list-style: none;
	}
	.works a {
		display: block;
		width: 56px;
		border-radius: var(--radius-sm);
	}
	.works a:hover {
		outline: 2px solid var(--color-accent);
		outline-offset: 1px;
	}
</style>
