// Links and paper metadata used across the site.

const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

/** Internal link that respects the deployment base path. */
export const href = (path = "") => `${base}${path.replace(/^\//, "")}`;

export const repo = "https://github.com/HCIstudio/reality";

export const issues = {
  newWork: `${repo}/issues/new?template=suggest-work.yml`,
  newTerm: `${repo}/issues/new?template=suggest-term.yml`,
  correction: `${repo}/issues/new?template=correction.yml`,
};

export const paper = {
  title:
    "What Is Reality? Consolidating Definitions and Taxonomies of Augmented, Virtual, and Mixed Reality Experiences in Human-Computer Interaction",
  shortTitle: "What Is Reality?",
  venue: "CHI 2027",
  venueLong: "Proceedings of the 2027 CHI Conference on Human Factors in Computing Systems",
  authors: [] as { name: string; orcid?: string; affiliation?: string }[],
  // Each link appears under the hero as soon as it is set.
  pdf: null as string | null, // author version
  acm: null as string | null, // ACM Digital Library page
  doi: null as string | null, // e.g. "10.1145/..."
  bibtex: null as string | null,
};

export const lab = { name: "HCIstudio", url: "https://hcistudio.org" };

// Reading order of the site, used for the previous and next links at the end of each page.
export const sequence = [
  { label: "Overview", path: "" },
  { label: "The framework, step by step", path: "framework/" },
  { label: "Term finder", path: "finder/" },
  { label: "Glossary", path: "glossary/" },
  { label: "Literature map", path: "literature/" },
];

export const nav = [
  { label: "Framework", path: "framework/" },
  { label: "Term finder", path: "finder/" },
  { label: "Glossary", path: "glossary/" },
  { label: "Literature map", path: "literature/" },
];
