// The complete data set as one file, for reuse outside this website.
import type { APIRoute } from "astro";
import { loadPublications } from "../data/publications";
import { loadGlossary } from "../data/glossary";
import { paper, repo } from "../consts";

export const GET: APIRoute = async () => {
  const { publications } = await loadPublications();
  const { terms } = await loadGlossary();
  return new Response(
    JSON.stringify({
      about: `Publications and terms from "${paper.title}" (${paper.venue}) and later additions.`,
      source: repo,
      license: "CC BY 4.0",
      publications: publications.map(({ id, data }) => ({ id, ...data })),
      terms: terms.map(({ id, data }) => ({
        id, term: data.term, abbreviation: data.abbreviation, addedAfterPaper: data.addedAfterPaper,
      })),
    }),
    { headers: { "Content-Type": "application/json" } }
  );
};
