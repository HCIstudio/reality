import { getCollection, type CollectionEntry } from "astro:content";

export type Term = CollectionEntry<"glossary">;

/** All terms, sorted, with "builds on" and "built on by" links resolved. */
export async function loadGlossary() {
  const terms = (await getCollection("glossary")).sort((a, b) =>
    a.data.term.localeCompare(b.data.term, "en", { sensitivity: "base" })
  );
  const byId = new Map(terms.map((t) => [t.id, t]));
  const parents = new Map<string, Term[]>();
  const children = new Map<string, Term[]>(terms.map((t) => [t.id, []]));
  for (const t of terms) {
    const ids = [...new Set(t.data.definitions.flatMap((d) => d.parents))].filter(
      (id) => id !== t.id && byId.has(id)
    );
    parents.set(t.id, ids.map((id) => byId.get(id)!));
    for (const id of ids) children.get(id)!.push(t);
  }
  return { terms, byId, parents, children };
}

export const doiUrl = (doi?: string | null) =>
  !doi ? null : doi.startsWith("http") ? doi : `https://doi.org/${doi}`;

export const termLabel = (t: Term) =>
  t.data.abbreviation ? `${t.data.term} (${t.data.abbreviation})` : t.data.term;
