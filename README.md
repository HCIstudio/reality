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

## How the site is built

The site uses [Astro](https://astro.build), a static site generator. Every page is plain HTML; JavaScript is only loaded where a page needs it (the hero animation, glossary search, and later the term finder and the literature map). Styling is plain CSS in [`src/styles/global.css`](src/styles/global.css).

```
src/pages/               one file per page; framework.mdx is Markdown with components
src/pages/glossary/      glossary index and one generated page per term
src/content/glossary/    one JSON file per glossary term
src/content/publications/  one YAML file per publication (literature map)
src/content.config.ts    schemas for both collections
src/consts.ts            links and paper metadata (authors, DOI, BibTeX)
src/data/                hero words, recommendations, outline of the framework
scripts/                 extraction from the paper's LaTeX source
```

### Editing text

- **Framework walkthrough:** edit [`src/pages/framework.mdx`](src/pages/framework.mdx). It is Markdown; HTML and components can be used in between.
- **Overview page:** [`src/pages/index.astro`](src/pages/index.astro).
- **Paper metadata, authors, DOI, BibTeX:** [`src/consts.ts`](src/consts.ts).

### Updating the glossary from the paper source

The terms from the paper are generated from the LaTeX source:

```bash
python3 scripts/extract-glossary.py path/to/chapters/99_Glossary.tex path/to/references.bib
```

The script replaces all generated entries and keeps entries with `"addedAfterPaper": true`. Terms suggested after publication are added as new files with that flag.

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
