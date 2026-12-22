<script lang="ts">
	import { SITE_NAME } from '#lib/config.js';
	import { pageMeta, type PageDescription } from '#lib/utils/page-meta.js';

	const page: PageDescription = $props();
	const meta = $derived(pageMeta(page));
</script>

<svelte:head>
	<title>{meta.title}</title>
	<meta name="description" content={meta.description} />
	<link rel="canonical" href={meta.url} />
	<meta name="author" content="ZMO Berlin" />

	<!-- Link previews. Twitter reads the Open Graph tags for all but the card type. -->
	<meta property="og:type" content={meta.type} />
	<meta property="og:title" content={meta.title} />
	<meta property="og:description" content={meta.description} />
	<meta property="og:url" content={meta.url} />
	<meta property="og:image" content={meta.image.url} />
	<meta property="og:image:width" content={String(meta.image.width)} />
	<meta property="og:image:height" content={String(meta.image.height)} />
	<meta property="og:image:alt" content={meta.image.alt} />
	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:locale" content="en_GB" />
	<meta name="twitter:card" content="summary_large_image" />

	<!-- JSON-LD structured data. `<` is escaped so no data string (names and
	     descriptions are curated but free-form) can ever close the script tag
	     or open another element mid-payload. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script type="application/ld+json">' +
		JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c') +
		'</' +
		'script>'}
</svelte:head>
