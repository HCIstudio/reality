import { getCollection, type CollectionEntry } from "astro:content";

export type Publication = CollectionEntry<"publications">;

/** The entry of the paper this website belongs to. */
export const thisPaper = "katinsWhatReality2027";

/** The lineages of Section 2 of the paper, in its order, then the remaining groups. */
export const groups = [
  { id: "historical", label: "Historical framing" },
  { id: "experience", label: "Defining by experience" },
  { id: "system", label: "Defining by system" },
  { id: "consolidation", label: "Consolidation and drift" },
  { id: "examination", label: "The field examines itself" },
  { id: "metaverse", label: "The Metaverse" },
  { id: "new-terms", label: "New terms" },
  { id: "glossary", label: "Further glossary sources" },
  { id: "philosophy", label: "Philosophy" },
  { id: "background", label: "Further background" },
  { id: "added", label: "Added after the paper" },
] as const;

/** How a publication relates to the paper. Every publication has exactly one role. */
export const roles = [
  { id: "first-pass", label: "First scoping pass" },
  { id: "second-pass", label: "Second scoping pass" },
  { id: "background", label: "Further papers cited in the text" },
  { id: "glossary", label: "Glossary sources" },
  { id: "added", label: "Added after the paper" },
] as const;

export const roleOf = ({ data }: Publication) =>
  data.addedAfterPaper || !data.corpus ? "added" : data.corpus;

export function groupOf({ data }: Publication) {
  if (data.lineage) return data.lineage;
  if (data.addedAfterPaper) return "added";
  if (data.corpus === "background") return data.topics?.includes("philosophy") ? "philosophy" : "background";
  return "glossary";
}

/** "Milgram and Kishino (1994)" */
export function authorYear({ data }: Publication) {
  const names = data.authors.map((a) => a.family);
  const who = names.length > 2 ? `${names[0]} et al.` : names.join(" and ");
  return `${who} (${data.year})`;
}

export const publicationUrl = ({ data }: Publication) =>
  data.doi ? `https://doi.org/${data.doi}` : (data.url ?? null);

/** All publications, oldest first. Stops the build when an entry points to something that does not exist. */
export async function loadPublications() {
  const publications = (await getCollection("publications")).sort(
    (a, b) => a.data.year - b.data.year || a.id.localeCompare(b.id, "en")
  );
  const byId = new Map(publications.map((p) => [p.id, p]));
  const terms = new Set((await getCollection("glossary")).map((t) => t.id));
  const errors: string[] = [];
  for (const { id, data } of publications) {
    const needPublication = (x: string, where: string) =>
      byId.has(x) || errors.push(`${id}.json: ${where} names the unknown publication "${x}"`);
    const needTerm = (x: string, where: string) =>
      terms.has(x) || errors.push(`${id}.json: ${where} names the unknown term "${x}"`);
    for (const c of data.cites) {
      needPublication(c.publication, "cites");
      if (c.publication === id) errors.push(`${id}.json: cites itself`);
    }
    for (const x of data.foundThrough?.from ?? []) needPublication(x, "foundThrough");
    for (const d of data.definitions) {
      needTerm(d.term, "definitions");
      for (const x of d.alsoIn ?? []) needPublication(x, "alsoIn");
      for (const b of d.buildsOn) {
        needTerm(b.term, "buildsOn");
        if (b.publication) needPublication(b.publication, "buildsOn");
      }
    }
    if (new Set(data.cites.map((c) => c.publication)).size < data.cites.length)
      errors.push(`${id}.json: lists a citation twice`);
  }
  if (errors.length) throw new Error(`Problems in src/content/publications/:\n  ${errors.join("\n  ")}`);
  return { publications, byId };
}
