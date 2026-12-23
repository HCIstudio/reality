import { getCollection } from "astro:content";
import { authorYear, loadPublications, publicationUrl } from "./publications";

/** All terms, sorted, with their definitions collected from the publications. */
export async function loadGlossary() {
  const { publications, byId: works } = await loadPublications();
  const terms = (await getCollection("glossary"))
    .map(({ id, data }) => ({
      id,
      data: {
        ...data,
        letter: data.term[0].toUpperCase(),
        definitions: [
          ...publications.flatMap((p) =>
            p.data.definitions
              .filter((d) => d.term === id)
              .map((d) => ({
                source: p.id as string | null,
                sourceLabel: [p, ...(d.alsoIn ?? []).map((x) => works.get(x)!)].map(authorYear).join(", "),
                title: p.data.title as string | null,
                url: publicationUrl(p),
                tags: d.relations,
                parents: d.buildsOn.map((b) => b.term),
                addedAfterPaper: p.data.addedAfterPaper || d.addedAfterPaper,
              }))
          ),
          ...data.otherSources.map((o) => ({
            source: null, sourceLabel: o.label, title: null, url: o.url ?? null,
            tags: o.relations, parents: [] as string[], addedAfterPaper: data.addedAfterPaper,
          })),
        ],
      },
    }))
    .sort((a, b) => a.data.term.localeCompare(b.data.term, "en", { sensitivity: "base" }));
  const byId = new Map(terms.map((t) => [t.id, t]));
  const parents = new Map<string, Term[]>();
  const children = new Map<string, Term[]>(terms.map((t) => [t.id, []]));
  for (const t of terms) {
    const ids = [...new Set(t.data.definitions.flatMap((d) => d.parents))].filter((id) => id !== t.id);
    parents.set(t.id, ids.map((id) => byId.get(id)!));
    for (const id of ids) children.get(id)!.push(t);
  }
  return { terms, byId, parents, children };
}

export type Term = {
  id: string;
  data: { term: string; abbreviation: string | null; letter: string; addedAfterPaper: boolean; definitions: Definition[] };
};
export type Definition = {
  source: string | null; sourceLabel: string; title: string | null; url: string | null;
  tags: string[]; parents: string[]; addedAfterPaper: boolean;
};

export const termLabel = (t: Term) =>
  t.data.abbreviation ? `${t.data.term} (${t.data.abbreviation})` : t.data.term;
