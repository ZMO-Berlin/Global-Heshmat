/**
 * ============================================================
 *  PLACE OF RESIDENCE — DATA FILE TEMPLATE
 * ============================================================
 *
 *  A "Place of residence" is a city or building where Hassan Heshmat
 *  *lived or worked* (his hometown on the Nile, Cairo, Selb, …) — as
 *  distinct from where his artworks stand. These belong to the
 *  "Places of residence" category shown in the map legend and filter.
 *
 *  ── HOW TO ADD ONE ─────────────────────────────────────────
 *  1. Copy this file and rename it:  Residence NNN- Short Name.ts
 *     (e.g. "Residence 005- Cairo.ts"), following the existing files.
 *     Use the next free id/number. Keep the "Residence" prefix: it is
 *     what exempts the file from Prettier (see .prettierignore), so a
 *     file named otherwise fails the formatting check in CI.
 *  2. Fill in the fields below.
 *  3. (Optional) Drop a photo into  originals/  and regenerate the
 *     WebP derivatives — same process as artworks (see the repo README).
 *  4. Save. Every .ts file in this folder (except _template and index)
 *     is auto-collected via Vite's import.meta.glob — no registration.
 *
 *  ── NOTE ───────────────────────────────────────────────────
 *  Residences are plotted as blue diamonds. Nearby entries cluster
 *  together; a cluster containing a residence shows a diamond on its rim
 *  (so a diamond never hides a cluster count). They show on the default "all"
 *  view, under the "Places of residence" filter and under their country's
 *  filter (country chips count artworks and residences alike, see
 *  countries.ts). The "located" and "to be found" status filters are
 *  artwork-only, so residences hide there.
 *  Each one also gets its own prerendered page at /residences/<slug>/.
 *
 *  ── FIELD REFERENCE ────────────────────────────────────────
 *  id        Unique number (check the highest existing id, then +1).
 *  name      Place or building name (e.g. "School of Applied Arts").
 *  lat, lng  Coordinates in decimal degrees. In Google Maps, right-click
 *            the spot and click the coordinates to copy them.
 *  country   Country name.
 *  city      City or locality.
 *  years     Period of residence, e.g. "1957–1959" or "from 1948".
 *  desc      Short note — what the place was, or what he did there.
 *            HTML is allowed (<em>, <a href="">, …).
 *  slug          (optional) URL slug, e.g. 'hotel-schmidt-selb' for
 *                /residences/hotel-schmidt-selb/. Derived from `name` if
 *                omitted; set it to keep the URL stable when the name is
 *                corrected. Once published, never change it. The build
 *                fails if two residences resolve to the same slug.
 *  image         (optional) photo filename placed in originals/.
 *  imageCaption  (optional) credit line for that photo.
 *  images        (optional) several photos, each { src, caption? }, with
 *                `src` the filename in originals/. Preferred over `image`
 *                when present; the same gallery and lightbox as artworks.
 *                Images take the same optional fields as artwork images
 *                (alt, credit, date, sourceUrl, rights, …): see
 *                artworks/_template.ts and ArtworkImage in ../types.ts.
 *  trails        (optional) themed trails that include this place, as ids
 *                from src/lib/data/trail-themes.ts, e.g. ['east-west'].
 *
 *  DOCUMENTARY FIELDS  (optional. Only add verified information. The
 *  editorial report lists what is missing as research warnings:
 *  node scripts/validate-data.mjs --report report.json)
 *  entryKind     'work', 'ensemble', 'institution' or 'residence'. Warned
 *                when missing.
 *  locationPrecision
 *                How exact lat/lng is: 'exact', 'approximate', 'city' or
 *                'last-known' (shown as "Documented", "Approximate",
 *                "City-level" or "Last known location"). Warned when
 *                missing; a work still to be found cannot be 'exact'.
 *  sources       Documents the record relies on, listed under "Sources" in
 *                the evidence panel: { label, url?, checkedOn? }, with
 *                checkedOn as 'YYYY-MM-DD'. Warned when missing. No
 *                tracking parameters (utm_…, fbclid) in the URL; a check
 *                older than two years shows in the editorial report.
 *  updatedOn     'YYYY-MM-DD' of the last substantive change to the record,
 *                not in the future. Shown as "Record updated" and used as
 *                the year in the citation exports.
 *  events        Dated events in the record's history, listed in the
 *                evidence panel. Each has id (unique within the record),
 *                type ('commission', 'installation', 'relocation',
 *                'exhibition', 'residence' or 'observation'), title, date
 *                ('YYYY', 'YYYY-MM' or 'YYYY-MM-DD') and at least one
 *                source; optionally endDate (not before date), qualifier
 *                ('exact', 'approximate', 'before' or 'after') and
 *                description.
 *  displayTitle  Title shown instead of `name` where they differ; `name`
 *                is then shown beneath it.
 *  aliases       Other names the place is known by. Searchable.
 *  siteName      Building or site the record stands in. Searchable.
 *  district      District or neighbourhood. Searchable.
 *  coverImage    Which album image is the cover: an image's src or id. The
 *                build fails if it matches no image.
 *  creationPlace Where the work was made: { name, lat?, lng? }.
 *
 * ============================================================
 *  FILLED EXAMPLE (copy and adapt)
 * ============================================================
 */

import type { Residence } from '../types';

const residence: Residence = {
	id: 999, // REPLACE with the next free id — the build fails on a duplicate
	name: 'Staatliche Fachschule für Porzellan',
	lat: 50.1726,
	lng: 12.13,
	country: 'Germany',
	city: 'Selb',
	years: '1957',
	desc: 'Heshmat studied porcelain manufacturing here on a DAAD scholarship. Example entry — replace with a real residence.'

	// ── Documentary fields (see above) ──────────────────
	// entryKind: 'residence',
	// locationPrecision: 'exact',
	// sources: [
	// 	{ label: 'Museum catalogue, 1976, p. 12', url: 'https://example.com', checkedOn: '2026-11-30' }
	// ],
	// updatedOn: '2026-11-30',
	// events: [
	// 	{
	// 		id: 'studies',
	// 		type: 'residence',
	// 		title: 'Studies at the Fachschule',
	// 		date: '1957',
	// 		qualifier: 'approximate',
	// 		sources: [{ label: 'Museum catalogue, 1976, p. 12' }]
	// 	}
	// ],

	// ── Optional stable URL ─────────────────────────────
	// slug: 'fachschule-selb',

	// ── Optional photos (either one image, or several) ──
	// image: 'Fachschule Selb.jpg',
	// imageCaption: 'Photo: …'
	// images: [
	// 	{ src: 'Fachschule Selb.jpg', caption: 'Photo: …' },
	// 	{ src: 'Fachschule Selb II.jpg' }
	// ]
};

export default residence;
