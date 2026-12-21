<script lang="ts">
	import { resolve } from '$app/paths';
	import { relatedPeople } from '#lib/data/people-relations.js';
	import { trailsOf } from '#lib/data/trail-membership.js';
	import { getBrowseStore } from '#lib/stores/browse.svelte.js';
	import { entryKey, type Entry } from '#lib/utils/collection.js';

	// Where else the collection speaks of this entry: profiles and trails.
	let { item }: { item: Entry } = $props();
	const store = getBrowseStore();
	const people = $derived(relatedPeople(entryKey(item)));
	const trails = $derived(trailsOf(item));
</script>

{#if people.length}<section class="related related-people">
		<h2>People</h2>
		<ul>
			{#each people as person (person.slug)}<li>
					<a href={store.personHref(person)}>{person.name}</a>
				</li>{/each}
		</ul>
	</section>{/if}
{#if trails.length}<section class="related related-trails" aria-labelledby="entry-trails-heading">
		<h2 id="entry-trails-heading">Trails</h2>
		<p class="trails-intro">A stop on these reading sequences through the collection:</p>
		<ul>
			{#each trails as trail (trail.id)}<li>
					<a href="{resolve('/trails')}#{trail.id}">{trail.title}</a>
				</li>{/each}
		</ul>
	</section>{/if}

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
</style>
