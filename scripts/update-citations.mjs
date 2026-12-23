// Add citation counts and missing citations from OpenAlex and Crossref to the publication entries.
//
//   npm run data:citations            write the results to src/content/publications/
//   npm run data:citations -- --dry   only report what would change
//
// A citation is added only when a reference list names the OpenAlex record, the
// DOI, or the exact title of another publication on the map. References that
// merely share an author and a year are not enough: checked by hand, most of
// those turned out to be different works. Recorded citations are never changed
// or removed. To reject a wrong one, delete it and list it in "doesNotCite". Works without a DOI are looked up by their "openalex" id.
import { readdir, readFile, writeFile } from "node:fs/promises";

const folder = new URL("../src/content/publications/", import.meta.url);
const dry = process.argv.includes("--dry");
const today = new Date().toISOString().slice(0, 10);
const plain = (s) => (s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const works = new Map();
for (const file of (await readdir(folder)).filter((f) => f.endsWith(".json")).sort())
  works.set(file.slice(0, -5), JSON.parse(await readFile(new URL(file, folder), "utf8")));

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { "User-Agent": "reality-literature-map (https://github.com/HCIstudio/reality)" } });
    if (response.status === 404) return null;
    if (response.ok) return response.json();
    if (attempt === 6) throw new Error(`${response.status} for ${url}`);
    await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
}

// ---- OpenAlex: citation counts and resolved references, 50 works per request ----

const byDoi = new Map([...works].filter(([, w]) => w.doi).map(([id, w]) => [w.doi.toLowerCase(), id]));
const byOpenalex = new Map([...works].filter(([, w]) => w.openalex).map(([id, w]) => [w.openalex, id]));
const records = new Map(); // id -> OpenAlex record
async function openalex(filter, values) {
  for (let i = 0; i < values.length; i += 50) {
    const query = encodeURIComponent(`${filter}:${values.slice(i, i + 50).join("|")}`);
    const { results } = await get(
      `https://api.openalex.org/works?per-page=100&select=id,doi,cited_by_count,referenced_works&filter=${query}`
    );
    for (const r of results) {
      const short = r.id.split("/").pop();
      const id = byOpenalex.get(short) ?? byDoi.get(r.doi?.replace("https://doi.org/", "").toLowerCase());
      // Two records can share a DOI. Keep the one that is cited more.
      if (id && r.cited_by_count >= (records.get(id)?.cited_by_count ?? 0)) records.set(id, { ...r, short });
    }
  }
}
await openalex("doi", [...byDoi.keys()].filter((d) => !d.includes(",") && !d.includes("|")));
await openalex("openalex", [...byOpenalex.keys()]);
const byRecord = new Map([...records].map(([id, r]) => [r.id, id]));

// ---- Crossref: references as the publisher deposited them ----

// Titles that are long and unique enough to identify a work ("Metaverse" is not, nor is "A Survey of Augmented Reality").
const titles = new Map();
for (const [id, w] of works) titles.set(plain(w.title), [...(titles.get(plain(w.title)) ?? []), id]);
const byTitle = [...titles].filter(([t, ids]) => ids.length === 1 && t.split(" ").length >= 5).map(([t, [id]]) => [t, id]);

function match(reference) {
  const doi = reference.DOI?.toLowerCase();
  if (doi) return byDoi.get(doi);
  const titled = plain(reference["article-title"] ?? reference["volume-title"]);
  const text = ` ${plain(reference.unstructured)} `;
  return byTitle.find(([title, id]) =>
    titled ? titled === title : text.includes(` ${title} `) && text.includes(` ${plain(works.get(id).authors[0].family)} `)
  )?.[1];
}
const references = new Map(); // id -> Crossref references
const dois = [...byDoi.keys()].filter((d) => !d.includes(","));
for (let i = 0; i < dois.length; i += 25) {
  const filter = encodeURIComponent(dois.slice(i, i + 25).map((d) => `doi:${d}`).join(","));
  const { message } = await get(`https://api.crossref.org/works?rows=50&select=DOI,reference&filter=${filter}`);
  for (const item of message.items) references.set(byDoi.get(item.DOI.toLowerCase()), item.reference ?? []);
  await new Promise((r) => setTimeout(r, 1000));
}

// ---- Merge ----

const added = [], without = [];
for (const [id, work] of works) {
  const record = records.get(id);
  if (record) work.citationCount = { count: record.cited_by_count, source: "OpenAlex", date: today };
  else without.push(id);
  const known = new Set([id, ...work.cites.map((c) => c.publication), ...(work.doesNotCite ?? [])]);
  const add = (cited, evidence) => {
    if (!cited || known.has(cited)) return;
    known.add(cited);
    work.cites.push({ publication: cited, evidence });
    added.push(`${id} -> ${cited} (${evidence})`);
  };
  for (const r of record?.referenced_works ?? []) add(byRecord.get(r), "openalex");
  for (const r of references.get(id) ?? []) add(match(r), "crossref");
  work.cites.sort((a, b) => a.publication.toLowerCase().localeCompare(b.publication.toLowerCase(), "en"));
  if (!dry) await writeFile(new URL(`${id}.json`, folder), JSON.stringify(work, null, 2) + "\n");
}

console.log(added.map((x) => `+ ${x}`).join("\n"));
console.log(`\n${records.size} counts, ${added.length} new citations, ${references.size} works in Crossref${dry ? " (nothing written)" : ""}`);
console.log(`No count for: ${without.join(", ")}`);
