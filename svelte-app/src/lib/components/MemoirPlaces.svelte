<script lang="ts">
	import LoadFailed from './LoadFailed.svelte';
	import LazyMemoirMap from './LazyMemoirMap.svelte';
	import MemoirPages from './MemoirPages.svelte';
	import { ofType, type MemoirEntity } from '#lib/data/memoir.js';
	import type { OpenPassage } from '#lib/data/memoir-text.js';
	import { splitPlaces } from '#lib/data/memoir-view.js';
	import { countLabel } from '#lib/utils/text.js';

	let { onopen }: { onopen: OpenPassage } = $props();

	const { places, mapped, wider } = splitPlaces(ofType('place'));
	const byName = [...places].sort((a, b) => a.name.localeCompare(b.name, 'en'));

	// The place whose companions are listed below the map: chosen on the map or
	// in the menu, which stay in step.
	let chosen = $state<MemoirEntity>();
	let status = $state('');
	const choiceId = $props.id();
	let map = $state<{ show: (id: string | undefined) => void }>();
	// The list and its code load on the first choice, like the passages it reads.
	type NamedWith = (typeof import('./MemoirNamedWith.svelte'))['default'];
	let MemoirNamedWith = $state<NamedWith>();
	let listFailed = $state(false);
	function loadList() {
		listFailed = false;
		import('./MemoirNamedWith.svelte')
			.then((module) => (MemoirNamedWith = module.default))
			.catch(() => (listFailed = true));
	}
	$effect(() => {
		if (chosen && !MemoirNamedWith && !listFailed) loadList();
	});
	function choose(id: string) {
		chosen = places.find((place) => place.id === id);
		map?.show(chosen?.id);
	}

	const osmUrl = (osm: string) => `https://www.openstreetmap.org/${osm}`;
	const levelLabel: Record<string, string> = {
		country: 'country',
		region: 'region',
		city: 'city',
		district: 'district',
		street: 'street or square',
		site: 'site'
	};
</script>

<section id="places" aria-labelledby="places-heading">
	<h2 id="places-heading">Places</h2>
	<p>
		{countLabel(
			mapped.length,
			'city, district, street or site',
			'cities, districts, streets and sites'
		)}
		the book names, each circle sized by how often. Select one for its pages. Positions are automatic
		and approximate.
	</p>
	<LazyMemoirMap
		bind:this={map}
		height="clamp(320px, 55vh, 520px)"
		fallback="Every place is also listed below."
		places={mapped}
		onselect={(place) => (chosen = place)}
	/>
	<h3 id="named-with-heading">Named in the same passages</h3>
	<p>
		Choose a place, on the map or here, to list the people, exhibitions and works the book names in
		the same paragraphs. Being named together says where the text brings them together, not that
		they were related.
	</p>
	<p class="choose">
		<label for={choiceId}>Place</label>
		<select
			id={choiceId}
			value={chosen?.id ?? ''}
			onchange={(event) => choose(event.currentTarget.value)}
		>
			<option value="">Choose a place</option>
			{#each byName as place (place.id)}<option value={place.id}>{place.name}</option>{/each}
		</select>
	</p>
	<!-- Only the one-line summary is announced, not the whole list. -->
	<p class="sr-only" role="status">{chosen ? status : ''}</p>
	<!-- No remount on a new place: the list derives from the place, and the
	     passages stay loaded. -->
	{#if chosen && MemoirNamedWith}<MemoirNamedWith
			place={chosen}
			{onopen}
			bind:status
		/>{:else if chosen && listFailed}<LoadFailed
			what="The list"
			onretry={loadList}
		/>{:else if chosen}<p>Loading the passages&hellip;</p>{/if}
	<h3>Countries and regions</h3>
	<ul class="chips">
		{#each wider as place (place.id)}<li>
				<span dir="auto">{place.name}</span>
				<span class="count" aria-label={countLabel(place.mentions, 'mention')}>
					{place.mentions}
				</span>
			</li>{/each}
	</ul>
	<details>
		<summary>All {places.length} places, with their pages</summary>
		<table>
			<thead>
				<tr>
					<th scope="col">Place</th><th scope="col">Arabic</th><th scope="col">Kind</th><th
						scope="col"
					>
						Mentions
					</th><th scope="col">Book pages</th>
				</tr>
			</thead>
			<tbody>
				{#each places as place (place.id)}<tr>
						<th scope="row" dir="auto">
							{#if place.osm}<a href={osmUrl(place.osm)} rel="external">
									{place.name}
								</a>{:else}{place.name}{/if}
						</th>
						<td lang="ar" dir="rtl">{place.nameAr}</td>
						<td>{place.level ? levelLabel[place.level] : 'not located'}</td>
						<td class="num">{place.mentions}</td>
						<td><MemoirPages entity={place} shown={12} {onopen} /></td>
					</tr>{/each}
			</tbody>
		</table>
	</details>
</section>

<style>
	.choose {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-2);
		color: var(--color-text-secondary);
	}
	.choose select {
		min-height: 44px;
		max-width: 100%;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
	}
	h3 {
		margin: var(--space-6) 0 var(--space-3);
		font: var(--weight-semibold) var(--text-sm) var(--font-body);
		letter-spacing: var(--tracking-wider);
		text-transform: uppercase;
		color: var(--color-accent-text);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		list-style: none;
	}
	.chips li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		font-size: var(--text-sm);
	}
	.count {
		min-width: 1.75em;
		padding: 0 var(--space-1-5);
		border-radius: var(--radius-pill);
		background: var(--color-accent-light);
		color: var(--color-accent-text);
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	details {
		margin-top: var(--space-5);
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		color: var(--color-primary-text);
		cursor: pointer;
	}
	table {
		width: 100%;
		margin-top: var(--space-3);
		border-collapse: collapse;
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: var(--space-2) var(--space-3) var(--space-2) 0;
		border-bottom: 1px solid var(--color-border-light);
		text-align: start;
		vertical-align: baseline;
	}
	thead th {
		color: var(--color-text-muted);
		font-weight: var(--weight-medium);
	}
	tbody th {
		font-weight: var(--weight-medium);
	}
	td[lang='ar'] {
		font-size: var(--text-base);
	}
	.num {
		text-align: end;
	}
	@media (max-width: 600px) {
		table thead {
			display: none;
		}
		table,
		tbody,
		tr,
		th,
		td {
			display: block;
		}
		tr {
			padding-block: var(--space-2);
			border-bottom: 1px solid var(--color-border-light);
		}
		th,
		td {
			padding: 0;
			border: 0;
		}
	}
</style>
