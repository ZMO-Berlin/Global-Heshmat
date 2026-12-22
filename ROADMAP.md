# Roadmap

What comes next for Global Heshmat. The order comes from the repository review of 25 November 2026 (commit `c7efefc`) and the audit of 6 December 2026 (commit `7f59f61`). Each item is tracked as a GitHub issue; this file gives the order and the reasons. The issues hold the detail.

The rule for ordering new views: **those whose data is already published come first**, then those whose data is in the repository but not yet exported, then those that need editors to record something new.

Progress is tracked in the [milestones](https://github.com/ZMO-Berlin/Global-Heshmat/milestones). Update this file when the order changes or a section is finished.

## 1. Content corrections

One editorial item remains open from the November review:

| Issue                                                           | What                                         |
| --------------------------------------------------------------- | -------------------------------------------- |
| [#112](https://github.com/ZMO-Berlin/Global-Heshmat/issues/112) | Content corrections for the editors to check |

## 2. Memoir decision, then views that export existing data

The data for these views is in `svelte-app/docs/autobiography/extraction/` but not yet in what the site loads. Hand corrections now survive a rebuild ([#122](https://github.com/ZMO-Berlin/Global-Heshmat/issues/122)), so the pipeline is safe to re-run.

| Order | Issue                                                           | What                                                                                                          |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1     | [#123](https://github.com/ZMO-Berlin/Global-Heshmat/issues/123) | Record the remaining review decisions (follows [#80](https://github.com/ZMO-Berlin/Global-Heshmat/issues/80)) |
| 2     | [#119](https://github.com/ZMO-Berlin/Global-Heshmat/issues/119) | The memoir in reading order (chapter strip)                                                                   |
| 3     | [#121](https://github.com/ZMO-Berlin/Global-Heshmat/issues/121) | Chronology of residences, exhibitions and works                                                               |

#123 is a decision, not code. Publishing the transcribed passages was approved on 21 December 2026; the descriptions, the order of people and the review remain to be decided, and #119 depends on the answer about ranking people. Ten exhibition places are marked `pending` in `overrides.json` until an editor confirms them.

## 3. Views that need new editorial data

Each starts with an optional field that editors fill from documented evidence. Nothing is inferred.

| Issue                                                           | Field to add                     | What it makes possible                     |
| --------------------------------------------------------------- | -------------------------------- | ------------------------------------------ |
| [#124](https://github.com/ZMO-Berlin/Global-Heshmat/issues/124) | Year and material of a work      | Works on the chronology, a material filter |
| [#125](https://github.com/ZMO-Berlin/Global-Heshmat/issues/125) | Coordinates for People places    | A map of Heshmat's circle                  |
| [#126](https://github.com/ZMO-Berlin/Global-Heshmat/issues/126) | Dates and credits of photographs | A photo chronology, per-image rights       |

## Shipped

From the review of 21 December 2026:

- **Map**: a selected place is highlighted and stays clear of the detail panel; on phones the entry opens as a sheet under the map; clusters no longer take the colour of located works.
- **Reading**: an update of the site no longer reloads the page under the reader; page titles are the main headings; fieldbook actions confirm what they did, keep the focus and can be undone.
- **Appearance**: a lightbox without mats and with zoom, an Arabic typeface, a shorter collection overview on phones.
- **Weight**: a smaller image manifest on every page. Splitting the record texts out of the shared script would save about 8 KB of some 102 KB more, but search would then wait for them; left as it is.
- **Tests**: coverage thresholds, and tests for the offline client, updates, the fieldbook, the map layers and page metadata.

From the audit of 6 December 2026, [#140](https://github.com/ZMO-Berlin/Global-Heshmat/issues/140) to [#151](https://github.com/ZMO-Berlin/Global-Heshmat/issues/151): the map, the Memoir pipeline and passages, offline actions, accessibility, CI checks, structured data and housekeeping. Also the exhibition itinerary by decade ([#120](https://github.com/ZMO-Berlin/Global-Heshmat/issues/120)).

From the November review, closed between 1 and 2 December 2026:

- **Fixes and reliability**, [#99](https://github.com/ZMO-Berlin/Global-Heshmat/issues/99) to [#111](https://github.com/ZMO-Berlin/Global-Heshmat/issues/111): CSV coordinates, map tile errors, offline fallbacks, Memoir passages, Browse panel state, CI for data and image pushes, focus contrast, empty evidence headings, the editorial report, saved-album storage, the Playwright container tag, the privacy-enhanced YouTube embed and housekeeping.
- **Views from data already published**, [#113](https://github.com/ZMO-Berlin/Global-Heshmat/issues/113) to [#118](https://github.com/ZMO-Berlin/Global-Heshmat/issues/118): "In the memoir" on record pages, the memoir's works not yet in the collection, a record's trails with a map per trail, the collection at a glance, People by group, and the Memoir map cross-filter.
- **Memoir foundations**: hand corrections kept when the Memoir data is rebuilt ([#122](https://github.com/ZMO-Berlin/Global-Heshmat/issues/122)).

## Not planned

Considered and set aside, with the reason, so they are not proposed again without new data:

- **People network graph.** 12 record links and 5 see-also links are too few; People by group (#117) shows the same relations more clearly.
- **Memoir co-mention network of people.** Only 16 passages name two people.
- **Heatmap.** It would show the concentration in Cairo and hide the records.
- **Flow map or Sankey of relocations.** One relocation is recorded.
- **Word cloud of the memoir.** It tells readers little; the reading-order view (#119) is the lexical view worth having.

## Background

- The September 2026 review and what followed from it: [`docs/archive/`](docs/archive/) and [`docs/implementation-notes.md`](docs/implementation-notes.md).
- The Memoir pipeline: [`svelte-app/docs/autobiography/README.md`](svelte-app/docs/autobiography/README.md).
