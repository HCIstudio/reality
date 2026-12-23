import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// The publications are the single source of the literature map and the
// glossary. The README explains the format and how to add an entry.

const relation = z.enum(["independent", "adapted", "adopted", "related", "specialized", "other"]);
const id = z.string().regex(/^[A-Za-z0-9-]+$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// One JSON file per publication in src/content/publications/. The file name is its id.
const publications = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/publications", generateId: ({ entry }) => entry.replace(/\.json$/, "") }),
  schema: z.strictObject({
    title: z.string(),
    authors: z.array(z.strictObject({ family: z.string(), given: z.string().optional() })).min(1),
    year: z.number().int(),
    type: z.enum(["article", "paper", "chapter", "book", "report", "other"]),
    venue: z.string().optional(),
    doi: z.string().startsWith("10.").optional(),
    url: z.string().optional(),
    openalex: z.string().regex(/^W\d+$/).optional(), // OpenAlex id, only needed for works without a DOI
    // How the publication relates to the paper's review.
    corpus: z.enum(["this-paper", "first-pass", "second-pass", "glossary", "background"]).optional(),
    lineage: z
      .enum(["historical", "experience", "system", "consolidation", "examination", "metaverse", "new-terms"])
      .optional(),
    topics: z.array(z.string()).optional(),
    foundThrough: z
      .strictObject({
        method: z.enum(["scopus-query", "backward-citation", "term-search"]),
        from: z.array(id).optional(), // publications whose references led to it
        query: z.string().optional(),
      })
      .optional(),
    // Set for everything that is not part of the published paper.
    addedAfterPaper: z.boolean().default(false),
    // The terms this publication defines. The glossary is built from these.
    definitions: z
      .array(
        z.strictObject({
          term: id, // file name in src/content/glossary/
          relations: z.array(relation).default([]),
          buildsOn: z.array(z.strictObject({ term: id, publication: id.optional() })).default([]),
          alsoIn: z.array(id).optional(), // further publications that give the same definition
          quote: z.string().optional(),
          page: z.string().optional(),
          addedAfterPaper: z.boolean().default(false),
        })
      )
      .default([]),
    // Publications on the map that this one cites.
    cites: z
      .array(
        z.strictObject({
          publication: id,
          evidence: z.enum(["reference-list", "checked-in-pdf", "discussed-in-text", "openalex", "crossref"]),
          note: z.string().optional(),
          chapters: z.array(z.string()).optional(), // this paper only: where it cites the work
          yardBuildsOnIt: z.boolean().optional(), // this paper only: compared with YARD in the appendix
          addedAfterPaper: z.boolean().default(false),
        })
      )
      .default([]),
    // Checked and found to be wrong, so that the citation update does not add them again.
    doesNotCite: z.array(id).optional(),
    citationCount: z.strictObject({ count: z.number().int(), source: z.string(), date }).optional(),
  }),
});

// One JSON file per term in src/content/glossary/. It holds the name only;
// the definitions are in the publications.
const glossary = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/glossary" }),
  schema: z.strictObject({
    term: z.string(),
    abbreviation: z.string().nullable(),
    addedAfterPaper: z.boolean().default(false),
    // Sources that are not publications, such as product names.
    otherSources: z.array(z.strictObject({ label: z.string(), url: z.string().optional(), relations: z.array(relation).default([]) })).default([]),
  }),
});

export const collections = { glossary, publications };
