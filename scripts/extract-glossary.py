#!/usr/bin/env python3
"""Extract the glossary of the paper into src/content/glossary/<id>.json.

Usage:
    python3 scripts/extract-glossary.py path/to/chapters/99_Glossary.tex path/to/references.bib

This first version extracts the term list, abbreviations, and for every
definition its cited source key, its tag (canonical, adapted, related, ...)
and the entries it points to as parents. The quoted definition texts are not
extracted yet (see PLAN.md).

Markup of the LaTeX changes package is resolved to the final text
(\\chreplaced{new}{old} -> new, \\chadded{x} -> x, \\chdeleted{x} -> removed).
"""
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "content" / "glossary"


# Pill macros in main.tex whose printed label differs from the macro name.
# \pcanonical prints "independent".
TAG_ALIASES = {"canonical": "independent", "special": "specialized", "top": "Top500"}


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


ACCENTS = {'"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "c": "\u0327"}


def clean(s):
    import unicodedata
    s = re.sub(r"\\([\"'`^~]|c\s)\{?([A-Za-z])\}?",
               lambda m: unicodedata.normalize("NFC", m.group(2) + ACCENTS[m.group(1).strip()]), s)
    for cmd, ch in {"ae": "æ", "AE": "Æ", "oe": "œ", "o": "ø", "O": "Ø", "aa": "å", "AA": "Å", "ss": "ß", "l": "ł"}.items():
        s = re.sub(r"\{?\\" + cmd + r"\b\}?", ch, s)
    s = re.sub(r"\\textsuperscript\{[^}]*\}|\$\^\{?TM\}?\$", "", s)
    s = re.sub(r"\\[a-zA-Z]+\*?\{([^{}]*)\}", r"\1", s)
    s = s.replace("~", " ").replace("\\&", "&").replace("--", "–")
    s = re.sub(r"\\[a-zA-Z]+", "", s)
    s = re.sub(r"[{}]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def read_bib(path):
    """Minimal BibTeX reader: key -> {author label, year, title, doi}."""
    bib = {}
    text = Path(path).read_text(encoding="utf-8")
    for m in re.finditer(r"@(\w+)\s*\{\s*([^,\s]+)\s*,", text):
        start = text.index("{", m.start())
        try:
            body, _ = read_group(text, start)
        except ValueError:
            continue
        fields = {}
        for f in re.finditer(r"(\w+)\s*=\s*", body):
            k = f.group(1).lower()
            rest = body[f.end():]
            if rest.startswith("{"):
                try:
                    v, _ = read_group(rest, 0)
                except ValueError:
                    continue
            else:
                v = re.match(r"[^,]*", rest).group(0)
            fields.setdefault(k, clean(v.strip('" ')))
        names = fields.get("author") or fields.get("editor") or ""
        authors = [a.strip() for a in re.split(r"\s+and\s+", names) if a.strip()]
        last = lambda a: a.split(",")[0].strip() if "," in a else a.split()[-1]
        if not authors:
            label = None
        elif len(authors) == 1:
            label = last(authors[0])
        elif len(authors) == 2:
            label = f"{last(authors[0])} and {last(authors[1])}"
        else:
            label = f"{last(authors[0])} et al."
        year = (re.search(r"\d{4}", fields.get("year", "") or fields.get("date", "")) or [None])[0]
        bib[m.group(2)] = {"authors": label, "year": year,
                           "title": fields.get("title"), "doi": fields.get("doi")}
    return bib


def main(path, bib_path):
    bib = read_bib(bib_path)
    tex = resolve_changes(Path(path).read_text(encoding="utf-8"))
    tex = re.sub(r"(?<!\\)%.*", "", tex)  # strip comments

    terms = []
    for m in re.finditer(r"\\glterm(?=\{)", tex):
        key, j = read_group(tex, m.end())
        display, j = read_group(tex, j)
        tag, j = read_group(tex, j)
        display = clean(display)
        abbr = None
        am = re.match(r"^(.*?)\s*\(([^()]+)\)$", display)
        # "(AR)", "(Holistic VR)", "(P)" are abbreviations; "(Sony)" is not.
        if am and sum(c.isupper() for c in am.group(2)) != 1 or am and len(am.group(2)) == 1:
            display, abbr = am.group(1).strip(), am.group(2).strip()
        terms.append({"key": key, "term": display, "abbreviation": abbr,
                      "tag": clean(tag) or None, "_start": j})

    for n, t in enumerate(terms):
        end = terms[n + 1]["_start"] if n + 1 < len(terms) else len(tex)
        body = tex[t.pop("_start") : end]
        defs = []
        for dm in re.finditer(r"\\glsrc(?=\{)", body):
            src, k = read_group(body, dm.end())
            right, _ = read_group(body, k)
            cite = re.search(r"\\cite[tp]?\{([^}]+)\}", src)
            tags = []
            for name in re.findall(r"\\p([a-z]+)\b", right):
                if name.startswith("arentpill") or name.endswith("deleted"):
                    continue  # \parentpill..., and deleted pills
                name = TAG_ALIASES.get(name.removesuffix("replaced"), name.removesuffix("replaced"))
                if name not in tags:
                    tags.append(name)
            parents = re.findall(r"\\parentpill\{([^}]+)\}", right)
            key = cite.group(1).split(",")[0].strip() if cite else None
            ref = bib.get(key, {})
            if ref.get("authors"):
                label = f"{ref['authors']} ({ref['year']})" if ref.get("year") else ref["authors"]
            else:
                label = clean(re.sub(r"\\cite[tp]?\{[^}]*\}|\\citeauthor\{[^}]*\}|\\citeyear\{[^}]*\}", "", src)) or None
            defs.append({
                "source": key,
                "sourceLabel": label,
                "title": ref.get("title"),
                "doi": ref.get("doi"),
                "tags": tags,
                "parents": parents,
            })
        t["definitions"] = defs
        t["letter"] = t["term"][:1].upper()

    OUT.mkdir(parents=True, exist_ok=True)
    # Remove previously generated files, keep entries added after publication.
    for f in OUT.glob("*.json"):
        if not json.loads(f.read_text(encoding="utf-8")).get("addedAfterPaper"):
            f.unlink()
    for t in terms:
        key = t.pop("key")
        t.pop("tag", None)
        (OUT / f"{key}.json").write_text(json.dumps(t, indent=2, ensure_ascii=False) + "\n",
                                         encoding="utf-8")
    print(f"wrote {len(terms)} terms, "
          f"{sum(len(t['definitions']) for t in terms)} definitions to {OUT}")

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
