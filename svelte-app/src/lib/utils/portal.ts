/**
 * Svelte action that moves an element to the end of `document.body`, so a
 * full-screen overlay escapes its ancestors' stacking and containing blocks.
 * The entry panel's CSS transform otherwise turns `position: fixed` into
 * "fixed to the panel", and its z-index keeps the overlay under the header
 * and filter bar. Apply with `use:portal` on the overlay's root element.
 */
export function portal(node: HTMLElement) {
	document.body.appendChild(node);
	return {
		destroy() {
			node.remove();
		}
	};
}
