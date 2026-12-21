<script lang="ts">
	import { X } from '@lucide/svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getFieldbook } from '#lib/stores/fieldbook.svelte.js';

	/** Long enough to read and to reach Undo; it waits while pointed at or focused. */
	const SHOWN_MS = 8000;
	const fieldbook = getFieldbook();
	const notice = $derived(fieldbook.notice);
	let held = $state(false);
	let element = $state<HTMLElement>();
	$effect(() => {
		if (!notice || held) return;
		const timer = setTimeout(() => fieldbook.dismissNotice(), SHOWN_MS);
		return () => clearTimeout(timer);
	});
	// The control that led here, so that focus returns to it with the notice gone.
	let origin: Element | null = null;
	$effect(() => {
		if (notice && !element?.contains(document.activeElement)) origin = document.activeElement;
	});
	function leave(action: () => void) {
		action();
		held = false;
		if (origin instanceof HTMLElement && origin !== document.body && origin.isConnected)
			origin.focus();
		else document.getElementById('main-content')?.focus();
	}
</script>

<!-- The live region is always present: one added together with its text is not announced. -->
<p class="sr-only" role="status">{notice?.text ?? ''}</p>
{#if notice}
	<div
		class="notice"
		bind:this={element}
		role="group"
		aria-label="Fieldbook"
		onpointerenter={() => (held = true)}
		onpointerleave={() => (held = false)}
		onfocusin={() => (held = true)}
		onfocusout={() => (held = false)}
	>
		<!-- Announced by the region above. -->
		<p aria-hidden="true">{notice.text}</p>
		{#if notice.undo}<button class="text" onclick={() => leave(notice.undo!)}>Undo</button>{/if}
		{#if page.route.id !== '/fieldbook'}<a class="text" href={resolve('/fieldbook')}>
				Open fieldbook
			</a>{/if}
		<button class="close" onclick={() => leave(fieldbook.dismissNotice)} aria-label="Dismiss">
			<X size={18} aria-hidden="true" />
		</button>
	</div>
{/if}

<style>
	.notice {
		position: fixed;
		bottom: calc(var(--footer-height) + var(--space-4));
		left: 50%;
		z-index: var(--z-search-results);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-2);
		width: max-content;
		max-width: min(640px, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
		border-radius: var(--radius-md);
		background: var(--color-header-bg);
		color: var(--color-header-text);
		box-shadow: var(--shadow-lg);
		font-size: var(--text-base);
		transform: translateX(-50%);
		animation: fadeIn var(--duration-base) var(--ease-out);
	}
	.notice :focus-visible {
		outline-color: var(--focus-ring-color-on-dark);
	}
	p {
		padding-block: var(--space-2);
		line-height: var(--leading-snug);
		overflow-wrap: anywhere;
	}
	.text,
	.close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.text {
		font-weight: var(--weight-medium);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.text:hover,
	.close:hover {
		background: rgb(var(--color-on-dark-rgb) / 0.12);
	}
	.close {
		margin-inline-start: auto;
	}
	@media (max-width: 600px) {
		.notice {
			width: calc(100vw - 2 * var(--space-3));
			bottom: calc(var(--footer-height) + var(--space-3));
		}
		p {
			flex: 1 1 100%;
			padding-bottom: 0;
		}
		.text {
			margin-inline-start: calc(-1 * var(--space-2));
		}
		.text + .text {
			margin-inline-start: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.notice {
			animation: none;
		}
	}
</style>
