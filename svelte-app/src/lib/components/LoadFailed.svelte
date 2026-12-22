<script lang="ts">
	// A part of the page that loads on demand and did not arrive: offline, or its
	// file was replaced by a site update.
	let { what, onretry }: { what: string; onretry: () => void } = $props();
	async function retry() {
		const offline = await import('#lib/offline/register.js').catch(() => undefined);
		// After an update the old file is gone for good: only the new page has it.
		if (!offline?.reloadIfOutdated()) onretry();
	}
</script>

<p>
	{what} could not be loaded. Check the connection and
	<button type="button" onclick={() => void retry()}> try again </button>.
</p>

<style>
	p button {
		min-height: 24px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-primary-text);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
</style>
