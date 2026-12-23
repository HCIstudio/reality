// Sorting and filters for the list of publications below the literature map.

export function publicationList(root: HTMLElement) {
  const body = root.querySelector("tbody")!;
  const rows = [...body.rows];
  const headers = [...root.querySelectorAll<HTMLTableCellElement>("th[data-sort]")];
  const filter = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-filter="${name}"]`)!;
  const text = filter<HTMLInputElement>("text");
  const section = filter<HTMLSelectElement>("section"), role = filter<HTMLSelectElement>("role"), term = filter<HTMLSelectElement>("term");
  const shown = root.querySelector("[data-shown]")!;

  // Ignores case and accents, so that "hornbaek" and "Müller" are found either way.
  const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const searchable = new Map(rows.map((r) => [r, plain(r.dataset.text!)]));
  const termsOf = (r: HTMLElement) => r.dataset.terms!.split(" ").filter(Boolean);

  function applyFilters() {
    const words = plain(text.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const r of rows) {
      const match =
        words.every((w) => searchable.get(r)!.includes(w)) &&
        (!section.value || r.dataset.section === section.value) &&
        (!role.value || r.dataset.role === role.value) &&
        (!term.value || termsOf(r).includes(term.value));
      r.hidden = !match;
      if (match) count++;
    }
    shown.textContent = `${count} of ${rows.length} publications`;
  }

  function sort(key: string, direction: 1 | -1) {
    const value = (r: HTMLElement) => (key === "terms" ? termsOf(r).length : Number(r.dataset[key]));
    const byName = (a: HTMLElement, b: HTMLElement) => a.dataset.name!.localeCompare(b.dataset.name!, "en");
    const byYear = (a: HTMLElement, b: HTMLElement) => Number(a.dataset.year) - Number(b.dataset.year);
    rows.sort((a, b) => direction * (key === "name" ? byName(a, b) : value(a) - value(b)) || byYear(a, b) || byName(a, b));
    body.append(...rows);
    for (const th of headers) {
      if (th.dataset.sort === key) th.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    }
  }

  for (const th of headers) {
    const button = document.createElement("button");
    button.type = "button";
    button.append(...th.childNodes);
    th.append(button);
    button.addEventListener("click", () => {
      const key = th.dataset.sort!;
      const current = th.getAttribute("aria-sort");
      // Counts start with the highest number.
      const first = key === "terms" || key === "cited" ? -1 : 1;
      sort(key, current ? (current === "ascending" ? -1 : 1) : first);
    });
  }
  text.addEventListener("input", applyFilters);
  for (const select of [section, role, term]) select.addEventListener("change", applyFilters);
  root.querySelector("[data-filter-reset]")!.addEventListener("click", () => {
    text.value = section.value = role.value = term.value = "";
    applyFilters();
  });
  root.querySelector<HTMLElement>("[data-filters]")!.hidden = false;
}
