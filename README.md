# What Is Reality? Companion website

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/HCIstudio/reality/deploy.yml?label=Github%20Actions%20Deployment)

Companion website to the CHI 2027 paper *What Is Reality? Consolidating Definitions and Taxonomies of Augmented, Virtual, and Mixed Reality Experiences in Human-Computer Interaction*.

The site explains the YARD framework (Yet Another Realities Disambiguation), offers a term finder, a searchable glossary of 'reality' terms, and an interactive citation map of the publications in our literature review.

**Live site:** https://hcistudio.github.io/reality/ (later at hcistudio.org/reality)

## Contributing

The glossary and the literature map are meant to stay up to date. Please use the issue forms:

- [Suggest a publication](../../issues/new?template=suggest-work.yml)
- [Suggest a glossary term or definition](../../issues/new?template=suggest-term.yml)
- [Report an error](../../issues/new?template=correction.yml)

Pull requests are welcome too. Every pull request is built by the [check workflow](.github/workflows/check.yml), which validates new entries against the content schemas.

## The data

Every publication on the literature map is one JSON file in [`src/content/publications/`](src/content/publications/). The map and the glossary are both built from these files. The website also offers [everything as a single JSON file](https://hcistudio.github.io/reality/literature.json). You are welcome to reuse the data under [CC BY 4.0](LICENSE-CONTENT).

```jsonc
{
  "title": "Recent Advances in Augmented Reality",
  "authors": [{ "family": "Azuma", "given": "R." }],
  "year": 2001,
  "type": "article",            // article, paper, chapter, book, report, other
  "venue": "IEEE Computer Graphics and Applications",
  "doi": "10.1109/38.963459",   // or "url" if there is no DOI

  // Role in the review of the paper. Leave "corpus" and "foundThrough" out for new publications.
  "corpus": "second-pass",      // first-pass, second-pass, glossary, background
  "lineage": "system",          // historical, experience, system, consolidation, examination, metaverse, new-terms
  "foundThrough": { "method": "backward-citation", "from": ["billinghurstSurveyAugmentedReality2015"] },

  // The terms it defines, how, and which earlier definition it builds on.
  "definitions": [
    {
      "term": "ar",             // file name in src/content/glossary/
      "relations": ["adapted"], // independent, adapted, adopted, related, specialized, other
      "buildsOn": [{ "term": "ar", "publication": "azumaSurveyAugmentedReality1997" }]
    }
  ],

  // The publications on the map that it cites, and how we know.
  "cites": [{ "publication": "azumaSurveyAugmentedReality1997", "evidence": "reference-list" }]
}
```

The paper assigns a lineage only to the 58 works it discusses. We sorted the glossary sources for this website, by these rules:

- A work that proposes its own kind of ‘reality’ is under `new-terms`.
- A work that uses, reviews, or narrows down an established term (such as Tangible Augmented Reality) is under `consolidation`.
- A work that compares or reorganizes the terms themselves is under `examination`.
- `historical`, `experience`, `system`, and `metaverse` follow the descriptions in the paper.

`evidence` is one of:

| Value | Meaning |
|---|---|
| `reference-list` | Found in the reference list the publisher deposited, and checked for the paper |
| `checked-in-pdf` | Looked up in the publication itself |
| `discussed-in-text` | Discussed in the text of the publication, but missing from its references |
| `openalex` | Added automatically from the references OpenAlex resolved |
| `crossref` | Added automatically from Crossref, matched by DOI or exact title |

The citations among the 58 works discussed in the paper were checked one by one. The figure in the paper shows 162 of them; the others were found later. They are a lower bound: some citations are certainly still missing.

### Adding a publication

1. Create `src/content/publications/<id>.json`. The id is up to you, for example `lastnameFirstWords2027` (letters, digits, and hyphens).
2. Fill in the fields above and set `"addedAfterPaper": true`. The website then marks the publication with an asterisk, because it is not part of the published paper. Leave out `corpus` and `foundThrough`. Set `lineage` if one of them fits.
3. If it defines a term that is not in the glossary yet, add `src/content/glossary/<term>.json` with `"term"`, `"abbreviation"` (or `null`), and `"addedAfterPaper": true`.
4. If other publications on the map cite it, add it to their `cites`.

Do the same to add a definition to a publication that is already there, with `"addedAfterPaper": true` on that definition. The build stops with an explanation when an entry is incomplete or points to something that does not exist.

### Updating citations

```bash
npm run data:citations            # add citation counts and missing citations from OpenAlex and Crossref
npm run data:citations -- --dry   # only show what would change
```

The script never changes or removes citations that are already recorded. If it adds a wrong one, delete it and list the publication in `"doesNotCite"` of the citing work, so that it does not come back. Works without a DOI are looked up by their `"openalex"` id (such as `"W1593163947"`), if they have one.

## How the site is built

The site uses [Astro](https://astro.build), a static site generator. Every page is plain HTML; JavaScript is only loaded where a page needs it (the hero animation, the glossary search, the literature map, and later the term finder). Styling is plain CSS in [`src/styles/global.css`](src/styles/global.css).

```
src/pages/               one file per page; framework.mdx is Markdown with components
src/pages/glossary/      glossary index and one generated page per term
src/content/publications/  one JSON file per publication, the source of the map and the glossary
src/content/glossary/    one JSON file per term with its name and abbreviation
src/content.config.ts    schemas for both collections
src/consts.ts            links and paper metadata (authors, DOI, BibTeX)
src/data/                loads and checks the data; hero words, recommendations, outline of the framework
src/scripts/             the interactive literature map
scripts/                 import from the paper's LaTeX source, citation update
```

### Editing text

- **Framework walkthrough:** edit [`src/pages/framework.mdx`](src/pages/framework.mdx). It is Markdown; HTML and components can be used in between.
- **Overview page:** [`src/pages/index.astro`](src/pages/index.astro).
- **Paper metadata, authors, DOI, BibTeX:** [`src/consts.ts`](src/consts.ts).

### Importing from the paper source

The entries from the paper are generated from its LaTeX source and a CSV file with the checked citations:

```bash
npm run data:paper -- path/to/latex-folder path/to/citations.csv
```

The import overwrites what comes from the paper. It keeps everything marked `"addedAfterPaper": true`, citations from OpenAlex and Crossref, citation counts, and DOIs and OpenAlex ids added by hand. After the paper is published, edit the JSON files directly instead.

### Running locally

Requires Node.js 22.23 or newer (24 recommended).

```bash
npm install
npm run dev       # development server at http://localhost:4321/reality/
npm run build     # static build into dist/
npm run preview   # serve the build
```

## Deployment

Every push to `main` deploys the site to GitHub Pages through the [deploy workflow](.github/workflows/deploy.yml). The site URL and base path can be changed with the repository variables `SITE_URL` and `BASE_PATH`.

## License

- **Code** (the website, scripts, and workflows) is licensed under the [Apache License 2.0](LICENSE).
- **Content** (texts, glossary data, and publication entries in `src/content/`) is licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE-CONTENT). Please cite the paper when you reuse it.

Quoted definitions and figures from other publications remain under the terms of their original authors and publishers and are used here as citations. They are not covered by the licenses above.

Copyright 2026 the authors of *What Is Reality?* and the contributors to this repository.
