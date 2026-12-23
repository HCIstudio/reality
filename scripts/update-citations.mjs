// Add citation counts and missing citations from Crossref to the publication entries.
//
//   npm run data:citations            write the results to src/content/publications/
//   npm run data:citations -- --dry   only report what would change
//
// For every publication with a DOI, Crossref knows how often it is cited and,
// for many publishers, its reference list. A citation is added only when a
// reference names the DOI of another publication on the map, or its exact
// title. References that merely share an author and a year are not enough:
// checked by hand, most of those turned out to be different works.
// Citations that are already recorded are never changed or removed.
import { readdir, readFile, writeFile } from "node:fs/promises";

const folder = new URL("../src/content/publications/", import.meta.url);
const dry = process.argv.includes("--dry");
const today = new Date().toISOString().slice(0, 10);
const plain = (s = "") => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const works = new Map();
for (const file of (await readdir(folder)).filter((f) => f.endsWith(".json")).sort())
  works.set(file.slice(0, -5), JSON.parse(await readFile(new URL(file, folder), "utf8")));

const byDoi = new Map([...works].filter(([, w]) => w.doi).map(([id, w]) => [w.doi.toLowerCase(), id]));
// Titles that are long and unique enough to identify a work ("Metaverse" is not, nor is "A Survey of Augmented Reality").
const titles = new Map();
for (const [id, w] of works) titles.set(plain(w.title), [...(titles.get(plain(w.title)) ?? []), id]);
const byTitle = [...titles].filter(([t, ids]) => ids.length === 1 && t.split(" ").length >= 5).map(([t, [id]]) => [t, id]);

/** The publication on the map that a Crossref reference names, or undefined. */
function match(reference, citing) {
  const doi = reference.DOI?.toLowerCase();
  if (doi && byDoi.has(doi)) return byDoi.get(doi);
  const titled = plain(reference["article-title"] ?? reference["volume-title"]);
  const text = ` ${plain(reference.unstructured)} `;
  for (const [title, id] of byTitle) {
    if (id === citing) continue;
    if (titled ? titled === title : text.includes(` ${title} `) && text.includes(` ${plain(works.get(id).authors[0].family)} `)) return id;
  }
}

async function crossref(doi) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: { "User-Agent": "reality-literature-map (https://github.com/HCIstudio/reality)" },
    });
    if (response.status === 404) return null; // DOI registered elsewhere, for example at DataCite (arXiv)
    if (response.ok) return (await response.json()).message;
    if (attempt === 4) throw new Error(`Crossref answered ${response.status} for ${doi}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

let counted = 0, withList = 0;
const missing = [], added = [];
for (const [id, work] of works) {
  if (!work.doi) { missing.push(`${id}: no DOI`); continue; }
  const record = await crossref(work.doi);
  await new Promise((r) => setTimeout(r, 150));
  if (!record) { missing.push(`${id}: not in Crossref`); continue; }
  counted++;
  work.citationCount = { count: record["is-referenced-by-count"], source: "Crossref", date: today };
  if (record.reference?.length) withList++;
  const known = new Set(work.cites.map((c) => c.publication));
  for (const reference of record.reference ?? []) {
    const cited = match(reference, id);
    if (!cited || cited === id || known.has(cited)) continue;
    known.add(cited);
    work.cites.push({ publication: cited, evidence: "crossref" });
    added.push(`${id} -> ${cited}`);
  }
  work.cites.sort((a, b) => a.publication.toLowerCase().localeCompare(b.publication.toLowerCase(), "en"));
  if (!dry) await writeFile(new URL(`${id}.json`, folder), JSON.stringify(work, null, 2) + "\n");
}

console.log(added.map((x) => `+ ${x}`).join("\n"));
console.log(`\n${counted} counts, ${withList} reference lists, ${added.length} new citations${dry ? " (nothing written)" : ""}`);
console.log(`\nWithout data:\n${missing.map((x) => `  ${x}`).join("\n")}`);
