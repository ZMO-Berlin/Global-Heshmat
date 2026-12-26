"""Write the data of the website's Memoir page (/memoir/).

Reads extraction/entities.json (see build_review.py), extraction/geocoding.json
(see geocode.py), the run records and the editors' corrections in
extraction/overrides.json, and writes src/lib/data/memoir.json: the kept
entities (proposed drops, and organisations without a catalogue link, left
out), their book pages and catalogue links, coordinates for places and the
counts the page's methodology cites. No passage of the book is copied into it:
the paragraphs that name each entity, with the spans of its forms, go to
src/lib/data/memoir-passages.json, which the page fetches only when a reader
opens a passage.

Corrections are never made in the generated files, which the earlier steps
rewrite: they go into overrides.json, applied here last (see apply_overrides).

    python build_site_data.py
"""

import csv
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

from build_review import OUT, TYPE_ORDER
from build_review import entity as aggregate

HERE = Path(__file__).parent
TARGET = HERE.parent.parent / "src" / "lib" / "data" / "memoir.json"
PASSAGES = TARGET.with_name("memoir-passages.json")
RECORDS = TARGET.with_name("memoir-records.json")
OVERRIDES = OUT / "overrides.json"
YEAR = re.compile(r"^(\d{4})")
# What an editor can set for one entity in overrides.json; "note" says why, for the next editor.
OVERRIDE_FIELDS = {"name", "nameAr", "description", "lat", "lng", "places", "drop", "keep", "merge", "pending", "note"}


class OverrideError(ValueError):
    pass


def key(entity: dict) -> str:
    """How overrides.json names an entity: its type and English name as the extraction gave them."""
    return f"{entity['type']}: {entity['name_en']}"


def dropped(entity: dict) -> bool:
    return (entity.get("consolidation") or {}).get("action") == "drop"


def check_overrides(overrides: dict, by_key: dict) -> None:
    for name, fields in overrides.items():
        if name not in by_key:
            raise OverrideError(f"overrides.json: no entity {name!r} in entities.json")
        unknown = set(fields) - OVERRIDE_FIELDS
        if unknown:
            raise OverrideError(f"overrides.json: {name!r} has unknown fields {sorted(unknown)}")
        if not isinstance(fields.get("pending", False), bool):
            raise OverrideError(f"overrides.json: {name!r} needs pending as true or false")
        if ("lat" in fields) != ("lng" in fields):
            raise OverrideError(f"overrides.json: {name!r} needs both lat and lng")
        if "lat" in fields and by_key[name]["type"] != "place":
            raise OverrideError(f"overrides.json: {name!r} is not a place")
        if "lat" in fields and not (
            not isinstance(fields["lat"], bool)
            and not isinstance(fields["lng"], bool)
            and isinstance(fields["lat"], (int, float))
            and isinstance(fields["lng"], (int, float))
            and -90 <= fields["lat"] <= 90
            and -180 <= fields["lng"] <= 180
        ):
            raise OverrideError(f"overrides.json: {name!r} has lat/lng outside -90..90 / -180..180")
        if (
            by_key[name]["type"] == "organisation"
            and not by_key[name]["record"]
            and not fields.get("drop")
            and "merge" not in fields
        ):
            raise OverrideError(f"overrides.json: {name!r} is an unlinked organisation the page does not show")
        if "places" in fields:
            if by_key[name]["type"] != "exhibition":
                raise OverrideError(f"overrides.json: {name!r} is not an exhibition")
            places = fields["places"]
            if not (isinstance(places, list) and places and all(str(p).startswith("place: ") for p in places)):
                raise OverrideError(f"overrides.json: {name!r} needs places as a list of \"place: …\" keys")
        # "drop": false is no drop; only a reason (or true) drops.
        if fields.get("drop") and (fields.get("keep") or "merge" in fields):
            raise OverrideError(f"overrides.json: {name!r} cannot be dropped and also kept or merged")


def correction_counts(overrides: dict) -> tuple[int, int]:
    """How many corrections an editor made or confirmed, and how many still await one (`pending`)."""
    pending = sum(1 for fields in overrides.values() if fields.get("pending"))
    return len(overrides) - pending, pending


def apply_overrides(entities: list[dict], overrides: dict, paragraphs: dict) -> tuple[list[dict], dict, int]:
    """The entities to publish after the editors' corrections, each one's edits, and the hand-placed places.

    Each override is keyed by "type: name" as in entities.json, so it survives the renumbering
    of ids when the extraction is re-run. Overrides are checked: a key that names no entity, an
    unknown field, or a merge into an entity that is not published stops the build rather than
    being skipped. `drop` (the reason) leaves an entity out and `keep: true` publishes a
    proposed drop; `merge` names the entity this one belongs to, whose name, type and record
    are kept while the mentions are pooled; `name`, `nameAr` and `description` replace the
    extraction's; `lat` and `lng` place a place by hand; `places` names where an exhibition
    was held (see exhibition_places).
    """
    by_key = {key(e): e for e in entities}
    if len(by_key) != len(entities):
        repeated = sorted(k for k, n in Counter(key(e) for e in entities).items() if n > 1)
        # An override could not say which of them it means.
        raise OverrideError(f"entities.json: keys used by more than one entity: {repeated}")
    check_overrides(overrides, by_key)

    def published(entity: dict) -> bool:
        fields = overrides.get(key(entity), {})
        if fields.get("drop") or "merge" in fields:
            return False
        return bool(fields.get("keep")) or not dropped(entity)

    kept = {key(e): e for e in entities if published(e)}
    for name, fields in overrides.items():
        if "merge" not in fields:
            continue
        target = kept.get(fields["merge"])
        if target is None:
            raise OverrideError(f"overrides.json: {name!r} merges into {fields['merge']!r}, which is not published")
        if target["type"] == "organisation" and not target["record"]:
            # build() leaves out an organisation with no catalogue link: both would vanish.
            raise OverrideError(
                f"overrides.json: {name!r} merges into {fields['merge']!r}, an organisation the page does not show"
            )
        pooled = aggregate(target["type"], target["mentions"] + by_key[name]["mentions"], paragraphs)
        pooled.update({f: target[f] for f in ("id", "name_en", "name_ar", "record", "consolidation") if f in target})
        kept[fields["merge"]] = pooled

    edits = {kept[name]["id"]: fields for name, fields in overrides.items() if name in kept}
    placed = sum(1 for fields in edits.values() if "lat" in fields and not fields.get("pending"))
    return [kept[key(e)] for e in entities if key(e) in kept], edits, placed


def place_ids(kept: list[dict], overrides: dict) -> dict[str, str]:
    """The published id of each place key, a key merged into another place giving that one's."""
    ids = {key(e): e["id"] for e in kept if e["type"] == "place"}
    for name, fields in overrides.items():
        if name.startswith("place: ") and fields.get("merge") in ids:
            ids[name] = ids[fields["merge"]]
    return ids


def exhibition_places(entity: dict, fields: dict, ids: dict[str, str]) -> list[str]:
    """The published places an exhibition was held in, as ids.

    The extraction's link is often the country where the book names the city ("Budapest,
    1957" → Hungary); an editor's `places` replaces it and must name published places.
    Places of the extraction that are not published (a proposed drop) are left out.
    """
    if "places" in fields:
        missing = [p for p in fields["places"] if p not in ids]
        if missing:
            raise OverrideError(f"overrides.json: {key(entity)!r} names places that are not published: {missing}")
        wanted = [ids[p] for p in fields["places"]]
    else:
        wanted = [ids[k] for name in entity["places"] if (k := f"place: {name}") in ids]
    return list(dict.fromkeys(wanted))


def build(inputs: dict) -> tuple[dict, dict]:
    """memoir.json and memoir-passages.json, as data, from the pipeline's committed files."""
    entities, geocoding, book = inputs["entities"], inputs["geocoding"], inputs["book"]
    mentions, consolidation, page_map = inputs["mentions"], inputs["consolidation"], inputs["pageMap"]
    paragraphs = {p["id"]: p for p in book["paragraphs"]}

    kept, edits, placed = apply_overrides(entities, inputs["overrides"], paragraphs)
    ids = place_ids(kept, inputs["overrides"])
    items = []
    for entity in kept:
        # Organisations appear on the page only through the collection record they are linked to.
        if entity["type"] == "organisation" and not entity["record"]:
            continue
        fields = edits.get(entity["id"], {})
        item = {
            "id": entity["id"],
            "type": entity["type"],
            "name": fields.get("name", entity["name_en"]),
            "nameAr": fields.get("nameAr", entity["name_ar"]),
            "mentions": len(entity["mentions"]),
            "pages": entity["printedPages"],
        }
        # The page describes people only; other descriptions stay in entities.json.
        if entity["type"] == "person":
            item["description"] = fields.get("description", entity["descriptions"][0])
        if entity["record"]:
            item["record"] = entity["record"]
        years = sorted({int(m.group(1)) for d in entity["dates"] if (m := YEAR.match(d))})
        if years:
            item["years"] = years
        if entity["type"] == "exhibition" and (held := exhibition_places(entity, fields, ids)):
            item["places"] = held
        if entity["type"] == "place":
            geo = geocoding.get(entity["name_en"]) or {}
            if "lat" in fields:
                # Placed by an editor: no OpenStreetMap object stands behind the point.
                item.update(level=geo.get("level") or "city", lat=fields["lat"], lng=fields["lng"])
            elif geo.get("result"):
                item.update(
                    level=geo["level"],
                    lat=geo["result"]["lat"],
                    lng=geo["result"]["lng"],
                    osm=geo["result"]["osm"],
                )
        items.append(item)

    counts = Counter(e["type"] for e in kept)
    confirmed, pending = correction_counts(inputs["overrides"])
    data = {
        "book": {
            "title": "Tajārubī fī al-fann wa-al-ḥayāh",
            "titleAr": "تجاربى فى الفن والحياة",
            "translation": "My experiences in art and life",
            "publisher": "al-Hayʾa al-Miṣriyya al-ʿĀmma lil-Kitāb",
            "publisherEn": "Egyptian General Book Organization",
            "year": 1997,
            "doi": "https://doi.org/10.58144/20240607-000",
        },
        "method": {
            "model": consolidation["model"],
            "date": consolidation["consolidatedAt"][:10],
            "pdfPages": max(int(row["source_pdf_page"]) for row in page_map),
            "pages": len(page_map),
            "sections": len(book["sections"]),
            "paragraphs": len(book["paragraphs"]),
            "mentions": len(mentions),
            "notFound": sum(1 for m in mentions if m["problems"]),
            "firstPass": sum(len(g["members"]) for g in consolidation["groups"]),
            "merges": sum(1 for g in consolidation["groups"] if len(g["members"]) > 1),
            "drops": sum(1 for e in entities if dropped(e)),
            "entities": len(kept),
            "placesLocated": sum(1 for i in items if "lat" in i),
            "queriesByHand": sum(1 for g in geocoding.values() if g.get("queryByHand")),
            "placesByHand": placed,
            "corrections": confirmed,
            "correctionsPending": pending,
        },
        "counts": {t: counts[t] for t in TYPE_ORDER},
        "entities": items,
    }
    return data, build_passages(items, {e["id"]: e for e in kept}, book)


def load_inputs() -> dict:
    # One row per page of the book, each from a page or half-spread of the scan.
    with (HERE / "page-map.csv").open(encoding="utf-8", newline="") as file:
        page_map = list(csv.DictReader(file))
    overrides = json.loads(OVERRIDES.read_text(encoding="utf-8")) if OVERRIDES.exists() else {}
    return {
        "entities": json.loads((OUT / "entities.json").read_text(encoding="utf-8")),
        "geocoding": json.loads((OUT / "geocoding.json").read_text(encoding="utf-8"))["places"],
        "book": json.loads((HERE / "paragraphs.json").read_text(encoding="utf-8")),
        "mentions": json.loads((OUT / "mentions.json").read_text(encoding="utf-8")),
        "consolidation": json.loads((OUT / "consolidation.json").read_text(encoding="utf-8")),
        "pageMap": page_map,
        "overrides": overrides.get("entities", {}),
    }


def collation(text: str) -> tuple[str, str]:
    """Sort like the site's `localeCompare(…, 'en')`: accents and case second."""
    bare = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    return bare.casefold(), text


def records_index(data: dict) -> dict:
    """memoir-records.json: for each catalogue record, the names the memoir gives it.

    Record pages ("In the memoir") import this small file rather than memoir.json. A
    work's or person's own names come before those of the building or site it stands
    in, then the most mentioned first.
    """

    def rank(entity: dict) -> int:
        return 0 if entity["type"] in ("artwork", "person") else 1

    linked = sorted(
        (e for e in data["entities"] if e.get("record")),
        key=lambda e: (rank(e), -e["mentions"], collation(e["name"])),
    )
    records: dict[str, list[dict]] = {}
    for e in linked:
        records.setdefault(e["record"], []).append(
            {f: e[f] for f in ("id", "type", "name", "nameAr", "mentions", "pages")}
        )
    book = data["book"]
    return {
        "book": {"title": book["title"], "year": book["year"], "doi": book["doi"]},
        "records": dict(sorted(records.items(), key=lambda item: collation(item[0]))),
    }


def memoir_json(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, indent="\t") + "\n"


def passages_json(passages: dict) -> str:
    return json.dumps(passages, ensure_ascii=False, separators=(",", ":")) + "\n"


def main() -> None:
    try:
        data, passages = build(load_inputs())
    except OverrideError as error:
        sys.exit(str(error))
    TARGET.write_text(memoir_json(data), encoding="utf-8", newline="\n")
    print(
        f"{len(data['entities'])} entities ({dict(data['counts'])}), {data['method']['corrections']} corrected by an editor,"
        f" {data['method']['correctionsPending']} corrections to confirm"
        f" -> {TARGET.relative_to(HERE.parent.parent)}"
    )
    records = records_index(data)
    RECORDS.write_text(memoir_json(records), encoding="utf-8", newline="\n")
    print(f"{len(records['records'])} catalogue records named -> {RECORDS.relative_to(HERE.parent.parent)}")
    PASSAGES.write_text(passages_json(passages), encoding="utf-8", newline="\n")
    missing = sum(len(p["missing"]) for ps in passages["entities"].values() for p in ps)
    print(
        f"{sum(len(ps) for ps in passages['entities'].values())} passages in {len(passages['paragraphs'])} paragraphs,"
        f" {missing} forms not found -> {PASSAGES.relative_to(HERE.parent.parent)}"
    )


# Arabic letters that OCR and spelling write either way: the normalised match
# folds each into one letter (one character for one, so offsets carry over).
FOLD = str.maketrans({"ة": "ه", "ى": "ي", "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ئ": "ي"})
MARKS = re.compile(r"[ً-ْٰـ]")  # short vowels, shadda, sukun, tatweel
LETTER = re.compile(r"\w")
# Proclitics a name can carry in the text: wa-, fa-, bi-, li-, ka- and the article (بالقاهرة).
PROCLITICS = set("وفبلكال")


def fold(text: str) -> tuple[str, list[int]]:
    """The text with variants folded and marks dropped, and each kept character's offset."""
    chars, offsets = [], []
    for i, char in enumerate(text):
        if MARKS.match(char):
            continue
        chars.append(char.translate(FOLD))
        offsets.append(i)
    return "".join(chars), offsets


def at_word(text: str, start: int, end: int) -> bool:
    """Whether text[start:end] ends a word and begins one, after at most three proclitic letters."""
    if end < len(text) and LETTER.match(text[end]):
        return False
    lead = start
    while lead > 0 and LETTER.match(text[lead - 1]):
        lead -= 1
    return start - lead <= 3 and all(c in PROCLITICS for c in text[lead:start])


def find(form: str, text: str) -> list[tuple[int, int]]:
    """Where a form occurs in a paragraph, exactly and with spelling variants folded.

    Both searches always run: a paragraph can spell the same name both ways
    (الاستاد and الإستاد), and an exact match must not hide the variant. The
    spans may overlap; merge() joins them.
    """
    form = re.sub(r"\s+", " ", form).strip()
    if not form:
        return []
    # li- before the article drops its alif: الدانمارك → للدانمارك.
    forms = [form, "ل" + form[1:]] if form.startswith("ال") else [form]
    spans = [
        (m.start(), m.end())
        for f in forms
        for m in re.finditer(re.escape(f), text)
        if at_word(text, m.start(), m.end())
    ]
    folded, offsets = fold(text)
    for f in forms:
        needle = fold(f)[0]
        if not needle:
            continue
        # Whitespace in the OCR can be a line break or a doubled space.
        pattern = r"\s+".join(re.escape(part) for part in needle.split(" "))
        for m in re.finditer(pattern, folded):
            start, end = offsets[m.start()], offsets[m.end() - 1] + 1
            if at_word(text, start, end) and (start, end) not in spans:
                spans.append((start, end))
    return sorted(spans)


def merge(spans: list[tuple[int, int]]) -> list[list[int]]:
    merged: list[list[int]] = []
    for start, end in sorted(spans):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


def build_passages(items: list[dict], entities: dict[str, dict], book: dict) -> dict:
    """The book's text for the Memoir page's passage dialog, loaded only when a reader opens one.

    For each entity on the page, one passage per paragraph that names it, in the book's
    order: the spans of every form of the name the extraction recorded, and the forms it
    quoted from that paragraph but that cannot be found there. Only paragraphs that some
    passage points to are copied.
    """
    paragraphs = {p["id"]: p for p in book["paragraphs"]}
    used: set[str] = set()
    out: dict[str, list[dict]] = {}
    for item in items:
        entity = entities[item["id"]]
        quoted: dict[str, list[str]] = {}
        for mention in entity["mentions"]:
            forms = quoted.setdefault(mention["paragraph_id"], [])
            if mention["surface"] not in forms:
                forms.append(mention["surface"])
        passages = []
        for pid in sorted(quoted):
            text = paragraphs[pid]["text"]
            spans = {form: find(form, text) for form in dict.fromkeys(entity["surfaces"] + quoted[pid])}
            passages.append(
                {
                    "p": pid,
                    "marks": merge([span for found in spans.values() for span in found]),
                    "missing": [form for form in quoted[pid] if not spans[form]],
                }
            )
            used.add(pid)
        out[item["id"]] = passages
    return {
        "sections": {s["id"]: s["title"] for s in book["sections"]},
        "paragraphs": {
            pid: {
                "section": paragraphs[pid]["section"],
                "pages": paragraphs[pid]["printedPages"],
                "text": paragraphs[pid]["text"],
            }
            for pid in sorted(used)
        },
        "entities": out,
    }


if __name__ == "__main__":
    main()
