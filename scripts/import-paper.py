#!/usr/bin/env python3
"""Create the publication and term entries of the paper from its LaTeX source.

Usage:
    python3 scripts/import-paper.py <LaTeX folder> <citations.csv>

Writes one JSON file per publication to src/content/publications/ and one per
term to src/content/glossary/. The CSV holds the checked citations among the
works discussed in the paper (columns: citing, cited, evidence).

Running it again keeps everything the paper does not contain: entries,
definitions, and citations with "addedAfterPaper", citations found by
scripts/update-citations.mjs or checked by hand, citation counts, the lineages of
glossary sources, and DOIs and OpenAlex ids that were added by hand.
"""
import csv
import json
import re
import sys
from pathlib import Path

CONTENT = Path(__file__).resolve().parent.parent / "src" / "content"
PUBLICATIONS = CONTENT / "publications"
TERMS = CONTENT / "glossary"
SELF = "katinsWhatReality2027"

# Label of a section in the paper -> lineage of the works discussed there.
LINEAGE_OF_GROUP = {
    "historical": "Wheatstone '38, Baum '01, Sutherland '68, Krueger '77, Weiser '91, Feiner '92, Drascic '93, "
                  "Feiner '93, Mann '94, Bowskill '95, Caudell '95, Rolland '95, Starner '97, Mann '02",
    "experience": "Minsky '80, Naimark '91, Robinett '92, Sheridan '92, Steuer '92, Zeltzer '92, Slater '97, Slater '03",
    "system": "Caudell '92, Milgram '94(a), Milgram '94(b), Azuma '97, Azuma '01",
    "consolidation": "Gibson '84, Stephenson '92, Ishii '97, Brooks '99, Sherman '03, Bimber '05, Bowman '07, Jacob '08, "
                     "Carmigniani '11, Billinghurst '15, Cipresso '18, Suh '18, Xiong '21",
    "examination": "Farshid '18, Mann '18, Speicher '19, Skarbez '21, Rauschnabel '22, Skarbez '23, Laato '24, Han '26, Skarbez '26",
    "metaverse": "Smart '07, Dionisio '13, Dwivedi '22, Mystakidis '22, Park '22, Wang '23",
    "new-terms": "Paradiso '09, Ziker '21, Auda '23",
}
LINEAGE = {label.strip(): g for g, labels in LINEAGE_OF_GROUP.items() for label in labels.split(",")}

CHAPTERS = {
    "1_Introduction": "introduction", "2_StatusQuo": "status-quo", "3_Philosophy": "philosophy",
    "4_WorkingUnderstanding": "working-understanding", "5_YARD": "yard", "6_Discussion": "discussion",
    "7_Conclusion": "conclusion", "99_Appendix": "appendix", "99_Glossary": "glossary",
}

EVIDENCE = [  # text in the CSV -> value in the data
    ("discussed in the text", "discussed-in-text"),
    ("author checked the PDF", "checked-in-pdf"),
    ("reference list read in the PDF", "checked-in-pdf"),
    ("checked in the PDF", "checked-in-pdf"),
    ("deposited reference list", "reference-list"),
    ("raw-string scan", "reference-list"),
]

TYPES = {"article": "article", "inproceedings": "paper", "incollection": "chapter", "inbook": "chapter",
         "book": "book", "techreport": "report", "misc": "other"}


def read_group(s, i):
    """s[i] must be '{'. Return (content, index after closing brace)."""
    assert s[i] == "{", s[i : i + 20]
    depth, j = 0, i
    while j < len(s):
        c = s[j]
        if c == "\\":
            j += 2
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return s[i + 1 : j], j + 1
        j += 1
    raise ValueError("unbalanced braces")


def resolve_changes(s):
    out, i = [], 0
    pat = re.compile(r"\\ch(replaced|added|deleted)(\[[^\]]*\])?\s*(?=\{)")
    while True:
        m = pat.search(s, i)
        if not m:
            out.append(s[i:])
            return "".join(out)
        out.append(s[i : m.start()])
        first, j = read_group(s, m.end())
        if m.group(1) == "replaced":
            _, j = read_group(s, j)
            out.append(resolve_changes(first))
        elif m.group(1) == "added":
            out.append(resolve_changes(first))
        i = j


ACCENTS = {'"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "=": "\u0304", "c": "\u0327"}


def clean(s):
    import unicodedata
    s = re.sub(r"\\([\"'`^~=]|c\s)\{?([A-Za-z])\}?",
               lambda m: unicodedata.normalize("NFC", m.group(2) + ACCENTS[m.group(1).strip()]), s)
    for cmd, ch in {"ae": "æ", "AE": "Æ", "oe": "œ", "o": "ø", "O": "Ø", "aa": "å", "AA": "Å", "ss": "ß", "l": "ł"}.items():
        s = re.sub(r"\{?\\" + cmd + r"\b\}?", ch, s)
    s = re.sub(r"\\textsuperscript\{[^}]*\}|\$\^\{?TM\}?\$", "", s)
    s = re.sub(r"\\[a-zA-Z]+\*?\{([^{}]*)\}", r"\1", s)
    s = s.replace("~", " ").replace("\\&", "&").replace("---", "—").replace("--", "–")
    s = re.sub(r"\\[a-zA-Z]+", "", s)
    s = re.sub(r"[{}]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def read_bib(path):
    """Minimal BibTeX reader: key -> fields, with "type" and "authors"."""
    bib = {}
    text = Path(path).read_text(encoding="utf-8")
    for m in re.finditer(r"@(\w+)\s*\{\s*([^,\s]+)\s*,", text):
        start = text.index("{", m.start())
        try:
            body, _ = read_group(text, start)
        except ValueError:
            continue
        fields, i = {}, 0
        pattern = re.compile(r"([\w-]+)\s*=\s*")
        while f := pattern.search(body, i):
            rest = body[f.end():]
            if rest.startswith("{"):
                v, used = read_group(rest, 0)
            else:
                v = re.match(r'"[^"]*"|[^,]*', rest).group(0)
                used = len(v)
            i = f.end() + used
            fields.setdefault(f.group(1).lower(), v if f.group(1).lower() in ("author", "editor") else clean(v.strip('" ')))
        authors = []
        for a in re.split(r"\s+and\s+", fields.get("author") or fields.get("editor") or ""):
            a = a.strip()
            whole = a.startswith("{") and read_group(a, 0)[1] == len(a)
            a = clean(a)
            if not a:
                continue
            if whole and a == "Jamais Cascio":  # a person, written like an organization
                whole, a = False, "Cascio, Jamais"
            if whole:
                authors.append({"family": a})
            elif "," in a:
                family, given = [x.strip() for x in a.split(",", 1)]
                authors.append({"family": family, "given": given})
            else:
                *given, family = a.split()
                authors.append({"family": family, **({"given": " ".join(given)} if given else {})})
        fields.update(type=m.group(1).lower(), authors=authors)
        bib[publication_id(m.group(2))] = fields
    return bib


def publication_id(key):
    """BibTeX key without the characters that do not belong in a file name."""
    return re.sub(r"[^A-Za-z0-9-]", "", key)


def clean_venue(venue):
    """Drop places of publication and leftovers of library records."""
    if not venue or venue == "Unpublished":
        return None
    venue = re.sub(r"^IN (?=Proc)", "", venue)
    if " : " in venue:
        before, after = venue.split(" : ", 1)
        venue = before if "access" in before.lower() else after
    return venue


def cited(tex):
    return {publication_id(k) for g in re.findall(r"\\[Cc]ite[a-z]*\*?(?:\[[^\]]*\])*\{([^}]+)\}", tex) for k in g.split(",")}


def corpus_table(appendix, label):
    """Rows of a corpus table: key -> {year, foundThrough}."""
    rows = {}
    body = appendix[appendix.index(f"\\label{{{label}}}"):]
    for row in body[: body.index("\\end{tabularx}")].split("\\\\"):
        key = re.search(r"&\s*\\cite\{([^}]+)\}\s*&(.*)", row, re.S)
        if not key:
            continue
        year = re.search(r"(\d{4})\s*&", row).group(1)
        how = key.group(2)
        found = {"method": "scopus-query"}
        if m := re.search(r"\\provback\{\\cite\{([^}]+)\}\}", how):
            found = {"method": "backward-citation", "from": [publication_id(k) for k in m.group(1).split(",")]}
        elif m := re.search(r"\\provterm\{([^}]*)\}", how):
            found = {"method": "term-search", "query": clean(m.group(1))}
        rows[publication_id(key.group(1))] = {"year": int(year), "foundThrough": found}
    return rows


def short_labels(keys, pubs):
    """The labels used in the citation figure, such as "Azuma '97"."""
    labels = {f"{pubs[k]['authors'][0]['family']} '{pubs[k]['year'] % 100:02d}": k for k in keys}
    labels["Milgram '94(a)"] = "milgramTaxonomyMixedReality1994"
    labels["Milgram '94(b)"] = "milgramAugmentedRealityClass1994"
    return labels


def read_terms(tex):
    """The glossary: terms, and for each term its definitions in the order of the paper."""
    terms = []
    for m in re.finditer(r"\\glterm(?=\{)", tex):
        key, j = read_group(tex, m.end())
        display, j = read_group(tex, j)
        display = clean(display)
        abbr = None
        am = re.match(r"^(.*?)\s*\(([^()]+)\)$", display)
        # "(AR)", "(Holistic VR)", "(P)" are abbreviations; "(Sony)" is not.
        if am and (sum(c.isupper() for c in am.group(2)) != 1 or len(am.group(2)) == 1):
            display, abbr = am.group(1).strip(), am.group(2).strip()
        terms.append({"key": key, "term": display, "abbreviation": abbr, "start": j})
    for n, t in enumerate(terms):
        body = tex[t["start"] : terms[n + 1]["start"] if n + 1 < len(terms) else len(tex)]
        t["definitions"] = []
        for dm in re.finditer(r"\\glsrc(?=\{)", body):
            src, k = read_group(body, dm.end())
            right, _ = read_group(body, k)
            builds_on = []
            for pm in re.finditer(r"\\parentpill(?=\{)", right):
                term, q = read_group(right, pm.end())
                text, _ = read_group(right, q)
                work = next(iter(cited(text)), None)
                if not work and "Slater (2003)" in text:
                    work = "slater2003note"
                builds_on.append({"term": term, **({"publication": work} if work else {})})
            keys = [publication_id(k) for g in re.findall(r"\\cite\{([^}]+)\}", src) for k in g.split(",")]
            t["definitions"].append({
                "sources": keys, "label": clean(re.sub(r"\\cite\w*\{[^}]*\}", "", src)),
                "relations": list(dict.fromkeys(re.findall(r"\\pill\{([a-z]+)\}", right))), "buildsOn": builds_on,
            })
    return terms


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(folder, csv_path):
    folder = Path(folder)
    source = lambda p: re.sub(r"(?<!\\)%.*", "", resolve_changes(p.read_text(encoding="utf-8")))
    chapters = {name: source(folder / "chapters" / f"{f}.tex") for f, name in CHAPTERS.items()}
    bib = read_bib(next(folder.glob("*.bib")))
    first = corpus_table(chapters["appendix"], "tab:first-pass")
    second = corpus_table(chapters["appendix"], "tab:second-pass")
    terms = read_terms(chapters["glossary"])
    glossary_sources = {k for t in terms for d in t["definitions"] for k in d["sources"]}
    where = {}  # key -> chapters that cite it
    for name, tex in chapters.items():
        for k in cited(tex):
            where.setdefault(k, []).append(name)
    comparison = chapters["appendix"][chapters["appendix"].index("\\label{tab:lineage}"):]
    builds_on = {k for row in comparison.split("\\addlinespace")
                 for k in cited(re.split(r"&(?!\w)", re.sub(r"\\&", "", row))[0])}

    old = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in PUBLICATIONS.glob("*.json")}
    pubs = {}
    for k in where:
        b, table = bib[k], first.get(k) or second.get(k)
        corpus = "first-pass" if k in first else "second-pass" if k in second else "glossary" if k in glossary_sources else "background"
        year = re.search(r"\d{4}", b.get("year") or b.get("date", ""))
        venue = b.get("journal") or b.get("booktitle") or b.get("publisher") or b.get("institution") or b.get("series") \
            or b.get("howpublished")
        venue = clean_venue(venue)
        doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", b.get("doi", "")) or old.get(k, {}).get("doi")
        url = None if doi else b.get("url") or old.get(k, {}).get("url")
        pubs[k] = {
            "title": b["title"].rstrip(".").replace(" : ", ": "), "authors": b["authors"],
            "year": table["year"] if table else int(year.group(0)),
            "type": TYPES[b["type"]], "venue": venue, "doi": doi, "url": url, "openalex": old.get(k, {}).get("openalex"),
            "corpus": corpus,
            # The paper sorts only the works it discusses. The glossary sources were sorted for the website.
            "lineage": old.get(k, {}).get("lineage") if corpus == "glossary" else None, "foundThrough": table["foundThrough"] if table else None,
            "definitions": [], "cites": [],
        }
        if corpus == "background" and "philosophy" in where[k]:
            pubs[k]["topics"] = ["philosophy"]

    labels = short_labels([*first, *second], pubs)
    assert set(LINEAGE) <= set(labels), set(LINEAGE) - set(labels)
    for label, group in LINEAGE.items():
        pubs[labels[label]]["lineage"] = group
    with open(csv_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            evidence = next(v for text, v in EVIDENCE if text in ",".join([row["evidence"], *row.get(None, [])]))
            citing, target = labels[row["citing"]], labels[row["cited"]]
            if target in old.get(citing, {}).get("doesNotCite", []):
                print(f"Skipped: {row['citing']} does not cite {row['cited']}")
                continue
            pubs[citing]["cites"].append({"publication": target, "evidence": evidence})

    main_tex = (folder / "main.tex").read_text(encoding="utf-8")
    authors = [a.rsplit(" ", 1) for a in re.findall(r"^\\author\{([^}]+)\}", main_tex, re.M)]
    pubs[SELF] = {
        "title": clean(re.search(r"\\title\[[^\]]*\]\{([^}]+)\}", main_tex).group(1)),
        "authors": [{"family": f, "given": g} for g, f in authors], "year": 2027, "type": "paper",
        "venue": "Proceedings of the 2027 CHI Conference on Human Factors in Computing Systems",
        "doi": old.get(SELF, {}).get("doi"), "corpus": "this-paper", "lineage": None, "definitions": [],
        "cites": [{"publication": k, "evidence": "reference-list", "chapters": where[k],
                   **({"yardBuildsOnIt": True} if k in builds_on else {})} for k in sorted(where)],
    }

    TERMS.mkdir(parents=True, exist_ok=True)
    PUBLICATIONS.mkdir(parents=True, exist_ok=True)
    for f in [*TERMS.glob("*.json"), *PUBLICATIONS.glob("*.json")]:
        if not json.loads(f.read_text(encoding="utf-8")).get("addedAfterPaper"):
            f.unlink()
    for t in terms:
        other = []
        for d in t["definitions"]:
            entry = {"term": t["key"], "relations": d["relations"], "buildsOn": d["buildsOn"]}
            if d["sources"]:
                main_source, *also = d["sources"]
                pubs[main_source]["definitions"].append({**entry, **({"alsoIn": also} if also else {})})
            elif d["label"]:
                other.append({"label": d["label"], "relations": d["relations"]})
            else:  # our own description of the term
                pubs[SELF]["definitions"].append(entry)
        write(TERMS / f"{t['key']}.json", {"term": t["term"], "abbreviation": t["abbreviation"],
                                           **({"otherSources": other} if other else {})})
    for k, p in pubs.items():
        before = old.get(k, {})
        known = {c["publication"] for c in p["cites"]}
        p["definitions"] += [d for d in before.get("definitions", []) if d.get("addedAfterPaper")]
        p["cites"] += [c for c in before.get("cites", []) if c["publication"] not in known
                       and (c.get("addedAfterPaper") or c["evidence"] in ("openalex", "crossref", "checked-in-pdf"))]
        p["cites"].sort(key=lambda c: c["publication"].lower())
        for field in ("doesNotCite", "citationCount"):
            if field in before:
                p[field] = before[field]
        write(PUBLICATIONS / f"{k}.json", {key: v for key, v in p.items() if v is not None})
    review = [p for p in pubs.values() if p["corpus"] in ("first-pass", "second-pass", "glossary")]
    print(f"{len(pubs)} publications ({len(review)} in the review), {len(terms)} terms, "
          f"{sum(len(t['definitions']) for t in terms)} definitions, "
          f"{sum(len(p['cites']) for p in review)} citations within the review")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
