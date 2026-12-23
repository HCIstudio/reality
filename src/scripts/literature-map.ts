// The interactive literature map: a force-directed network drawn as SVG.
import {
  forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY,
  type SimulationLinkDatum, type SimulationNodeDatum,
} from "d3-force";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomTransform } from "d3-zoom";
import { drag } from "d3-drag";

export interface Work {
  id: string; label: string; title: string; authors: string; people: string[]; year: number; venue: string | null;
  url: string | null; group: string; found: string; corpus: string; added: boolean; citations: number | null;
  citationsNote: string | null; yard: boolean;
  definitions: { term: string; relations: string[] }[];
}
export interface MapData {
  base: string; self: string; mainTerms: string[]; correction: string;
  groups: { id: string; label: string }[];
  terms: Record<string, { name: string; short: string }>;
  works: Work[];
  cites: [string, string][];
  builds: [string, string][];
}

interface Node extends SimulationNodeDatum {
  id: string; kind: "work" | "self" | "hub"; label: string; work?: Work; r: number;
  tx: number; ty: number; el?: SVGGElement; hub?: string;
}
interface Edge extends SimulationLinkDatum<Node> { source: Node; target: Node; kind: "cites" | "builds" | "self" | "hub"; el?: SVGPathElement }
interface Petal { id: string; label: string; x: number; y: number; a: number; b: number; angle: number }
interface Category { id: string; label: string; color: string }

const NS = "http://www.w3.org/2000/svg";
const svg = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};
const html = (name: string, text = "", className = "") => {
  const el = document.createElement(name);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
};

const DECADES: Category[] = [
  { id: "before", label: "Before 1990", color: "var(--year-1)" },
  { id: "1990", label: "1990s", color: "var(--year-2)" },
  { id: "2000", label: "2000s", color: "var(--year-3)" },
  { id: "2010", label: "2010s", color: "var(--year-4)" },
  { id: "2020", label: "2020s", color: "var(--year-5)" },
];
const decade = (w: Work) => (w.year < 1990 ? "before" : String(Math.floor(w.year / 10) * 10));

export function literatureMap(root: HTMLElement, data: MapData) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const stage = $("[data-stage]");
  const canvas = $<SVGSVGElement>("svg[data-map]");
  const view = canvas.appendChild(svg("g"));
  const layers = {
    petals: view.appendChild(svg("g", { class: "petals" })),
    edges: view.appendChild(svg("g", { class: "edges" })),
    nodes: view.appendChild(svg("g", { class: "nodes" })),
    labels: view.appendChild(svg("g", { class: "labels" })),
  };
  const card = $("[data-card]");
  const tip = $("[data-tip]");
  const legend = $("[data-legend]");
  const status = $("[data-status]");
  const search = $<HTMLInputElement>("[data-search]");
  const control = (name: string) => $<HTMLSelectElement>(`[data-control=${name}]`);
  const toggle = (name: string) => $<HTMLInputElement>(`[data-toggle=${name}]`);
  const groupBy = control("group"), colorBy = control("color"), sizeBy = control("size"), termFilter = control("term");
  const showSelf = toggle("self"), showCites = toggle("cites"), showBuilds = toggle("builds");

  const works = new Map(data.works.map((w) => [w.id, w]));
  const cites = new Map<string, string[]>(data.works.map((w) => [w.id, []]));
  const citedBy = new Map<string, string[]>(data.works.map((w) => [w.id, []]));
  for (const [a, b] of data.cites) {
    cites.get(a)!.push(b);
    if (a !== data.self) citedBy.get(b)!.push(a);
  }
  const animated = () => document.documentElement.dataset.motion !== "off";

  // Nodes keep their identity (and position) when the settings change.
  const pool = new Map<string, Node>();
  const nodeFor = (id: string, make: () => Omit<Node, "id" | "tx" | "ty">) => {
    let n = pool.get(id);
    if (!n) {
      n = { id, tx: 0, ty: 0, ...make() };
      // Start near the center, in a deterministic spiral, so that the map opens outwards.
      const i = pool.size, r = 4 * Math.sqrt(i);
      n.x = r * Math.cos(i * 2.4);
      n.y = r * Math.sin(i * 2.4);
      pool.set(id, n);
    }
    return n;
  };

  let nodes: Node[] = [];
  let edges: Edge[] = [];
  let petals: Petal[] = [];
  let hidden = new Set<string>(); // categories switched off in the legend
  let selected: string | null = null;
  let hovered: string | null = null;
  let transform: ZoomTransform = zoomIdentity;
  let moved = false; // the visitor zoomed or panned, so stop fitting the view
  const simulation = forceSimulation<Node>().stop().on("tick", draw).on("end", () => {
    placeLabels();
    if (selected && !hovered) reveal(selected);
  });

  // ---- Encodings ---------------------------------------------------------

  const categories = (): Category[] => {
    if (colorBy.value === "year") return DECADES;
    if (colorBy.value === "term")
      return [
        ...data.mainTerms.map((t, i) => ({ id: t, label: data.terms[t].name, color: `var(--series-${i + 1})` })),
        { id: "other", label: "Other terms", color: "var(--neutral-2)" },
        { id: "none", label: "Defines no term", color: "var(--neutral-3)" },
      ];
    if (colorBy.value === "corpus")
      return [
        { id: "first-pass", label: "Among the most cited (first pass)", color: "var(--series-1)" },
        { id: "second-pass", label: "Citation tracking and term search (second pass)", color: "var(--series-2)" },
        { id: "glossary", label: "Glossary sources (second pass)", color: "var(--series-3)" },
        { id: "background", label: "Cited outside the review", color: "var(--neutral-2)" },
        { id: "added", label: "Added after the paper", color: "var(--neutral-1)" },
      ];
    return data.groups.map((g) => ({ ...g, color: `var(--group-${g.id})` }));
  };
  const categoriesOf = (w: Work): string[] => {
    if (colorBy.value === "year") return [decade(w)];
    if (colorBy.value === "corpus") return [w.added ? "added" : w.corpus];
    if (colorBy.value === "term") {
      const terms = [...new Set(w.definitions.map((d) => (data.mainTerms.includes(d.term) ? d.term : "other")))];
      return terms.length ? [...data.mainTerms, "other"].filter((t) => terms.includes(t)) : ["none"];
    }
    return [w.group];
  };
  const radius = (w: Work) => {
    if (sizeBy.value === "map") return 5 + 4 * Math.sqrt(citedBy.get(w.id)!.length);
    if (sizeBy.value === "overall") return 4 + 5 * Math.log10(1 + (w.citations ?? 0));
    if (sizeBy.value === "terms") return 5 + 4.5 * Math.sqrt(w.definitions.length);
    return 8;
  };

  // ---- Layouts -----------------------------------------------------------

  /** One petal per group around the center. Within a petal, older works sit closer to the center. */
  function petalLayout(list: { id: string; label: string; members: Node[] }[]) {
    const groups = list.filter((g) => g.members.length);
    const shapes = groups.map(({ members }) => {
      const area = members.reduce((sum, n) => sum + (2 * n.r + 17) ** 2, 0) * 1.35 + 2500;
      const b = Math.sqrt(area / (Math.PI * 1.75));
      return { a: b * 1.75, b };
    });
    // The angle an ellipse covers as seen from the center, plus a small gap.
    const angles = (inner: number) =>
      shapes.map(({ a, b }) => 2 * Math.atan(b / Math.sqrt((inner + a) ** 2 - a ** 2)) + 0.03);
    let inner = 48;
    while (angles(inner).reduce((x, y) => x + y, 0) > 2 * Math.PI) inner += 4;
    const widths = angles(inner);
    const gap = (2 * Math.PI - widths.reduce((x, y) => x + y, 0)) / groups.length;
    let angle = -Math.PI / 2 - widths[0] / 2;
    petals = groups.map((g, i) => {
      const { a, b } = shapes[i];
      const mid = angle + widths[i] / 2;
      angle += widths[i] + gap;
      const slots = g.members.map((_, k) => {
        const r = 0.86 * Math.sqrt((k + 0.5) / g.members.length), t = k * 2.39996;
        return { u: a * r * Math.cos(t), v: b * r * Math.sin(t) };
      }).sort((p, q) => p.u - q.u);
      [...g.members].sort((p, q) => p.work!.year - q.work!.year).forEach((n, k) => {
        const u = inner + a + slots[k].u, v = slots[k].v;
        n.tx = u * Math.cos(mid) - v * Math.sin(mid);
        n.ty = u * Math.sin(mid) + v * Math.cos(mid);
      });
      return { id: g.id, label: g.label, x: (inner + a) * Math.cos(mid), y: (inner + a) * Math.sin(mid), a, b, angle: mid };
    });
  }

  function build() {
    const term = termFilter.value;
    const visible = data.works.filter(
      (w) => w.id !== data.self && !categoriesOf(w).every((c) => hidden.has(c)) &&
        (!term || w.definitions.some((d) => d.term === term))
    );
    const list = visible.map((w) => {
      const n = nodeFor(w.id, () => ({ kind: "work", label: w.label + (w.added ? "*" : ""), work: w, r: 8 }));
      n.r = radius(w);
      return n;
    });
    const byId = new Map(list.map((n) => [n.id, n]));
    edges = [];
    petals = [];
    const links = (pairs: [string, string][], kind: Edge["kind"]) => {
      for (const [a, b] of pairs)
        if (byId.has(a) && byId.has(b)) edges.push({ source: byId.get(a)!, target: byId.get(b)!, kind });
    };
    if (showCites.checked) links(data.cites, "cites");
    if (showBuilds.checked) links(data.builds, "builds");

    const mode = groupBy.value;
    const hubs: Node[] = [];
    if (mode === "lineage") {
      petalLayout(data.groups.map((g) => ({ ...g, members: list.filter((n) => n.work!.group === g.id) })));
    } else if (mode === "year") {
      petalLayout(DECADES.map((d) => ({ ...d, members: list.filter((n) => decade(n.work!) === d.id) })));
    } else if (mode === "term" || mode === "author") {
      const members = new Map<string, Node[]>();
      for (const n of list)
        for (const key of new Set(mode === "term" ? n.work!.definitions.map((d) => d.term) : n.work!.people))
          members.set(key, [...(members.get(key) ?? []), n]);
      for (const [key, its] of members) {
        if (mode === "author" && its.length < 2) continue;
        const hub = nodeFor(`${mode}:${key}`, () => ({
          kind: "hub", hub: key, r: 4,
          label: mode === "author" ? key : data.terms[key].name.length > 32 && data.terms[key].short.length > 1 ? data.terms[key].short : data.terms[key].name,
        }));
        hub.r = 3 + 1.5 * Math.sqrt(its.length);
        hubs.push(hub);
        for (const n of its) edges.push({ source: n, target: hub, kind: "hub" });
      }
    }

    nodes = [...list, ...hubs];
    if (showSelf.checked) {
      const w = works.get(data.self)!;
      const self = nodeFor(data.self, () => ({ kind: "self", label: w.label, work: w, r: 27 }));
      self.fx = self.fy = 0;
      nodes.push(self);
      for (const n of list) if (cites.get(data.self)!.includes(n.id)) edges.push({ source: self, target: n, kind: "self" });
    }
    if (selected && !nodes.some((n) => n.id === selected)) choose(null);

    // Forces
    simulation.nodes(nodes);
    const petal = petals.length > 0;
    const pull = edges.filter((e) => (mode === "none" ? e.kind === "cites" || e.kind === "builds" : e.kind === "hub"));
    const linked = new Set(pull.flatMap((e) => [e.source.id, e.target.id]));
    simulation
      .force("x", forceX<Node>((n) => (petal ? n.tx : 0)).strength((n) => (petal ? 0.2 : linked.has(n.id) ? 0.045 : 0.03)))
      .force("y", forceY<Node>((n) => (petal ? n.ty : 0)).strength((n) => (petal ? 0.2 : linked.has(n.id) ? 0.06 : 0.04)))
      .force("collide", forceCollide<Node>((n) => n.r + (n.kind === "hub" ? 12 : 5)).iterations(2))
      .force("charge", petal ? null : forceManyBody<Node>().strength((n) => (n.kind === "hub" ? -160 : -75)).distanceMax(420))
      .force("link", petal ? null : forceLink<Node, Edge>(pull).distance(mode === "none" ? 60 : 38).strength(mode === "none" ? 0.12 : 0.35));
    render();
    moved = false;
    simulation.alpha(1);
    if (animated()) simulation.alphaDecay(0.035).restart();
    else {
      simulation.stop().tick(320);
      draw();
      placeLabels();
    }
    const shown = list.length;
    const unknown = sizeBy.value === "overall" ? list.filter((n) => n.work!.citations === null).length : 0;
    status.textContent = `${shown} of ${data.works.length - 1} publications${unknown ? `, ${unknown} without a citation count (hollow)` : ""}`;
    drawLegend();
  }

  // ---- Drawing -----------------------------------------------------------

  function render() {
    for (const layer of Object.values(layers)) layer.replaceChildren();
    for (const p of petals) {
      const g = layers.petals.appendChild(svg("g"));
      const degrees = (p.angle * 180) / Math.PI;
      const color = groupBy.value === "lineage" ? `var(--group-${p.id})` : "var(--neutral-2)";
      g.append(svg("ellipse", { cx: 0, cy: 0, rx: p.a, ry: p.b, style: `fill:${color}`, transform: `translate(${p.x} ${p.y}) rotate(${degrees})` }));
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      const text = svg("text", {
        x: p.x + c * (p.a + 10), y: p.y + s * (p.a + 14) + 4, class: "petal-label",
        "text-anchor": Math.abs(c) < 0.35 ? "middle" : c > 0 ? "start" : "end",
      });
      text.textContent = p.label;
      g.append(text);
    }
    for (const e of edges) {
      e.el = layers.edges.appendChild(svg("path", { class: `edge ${e.kind}` }));
    }
    const colors = new Map(categories().map((c) => [c.id, c.color]));
    for (const n of nodes) {
      const g = svg("g", { class: `node ${n.kind}`, "data-id": n.id });
      if (n.kind === "work" && sizeBy.value === "overall" && n.work!.citations === null) g.classList.add("unknown");
      n.el = layers.nodes.appendChild(g);
      g.append(svg("circle", { r: Math.max(n.r + 3, 12), class: "hit" }));
      if (n.kind === "work") {
        const own = categoriesOf(n.work!);
        if (own.length === 1) g.append(svg("circle", { r: n.r, class: "dot", style: `fill:${colors.get(own[0])}` }));
        else {
          own.forEach((c, i) => {
            const [a, b] = [i, i + 1].map((k) => (k / own.length) * 2 * Math.PI - Math.PI / 2);
            const at = (t: number) => `${n.r * Math.cos(t)} ${n.r * Math.sin(t)}`;
            g.append(svg("path", { class: "dot", d: `M0 0L${at(a)}A${n.r} ${n.r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b)}Z`, style: `fill:${colors.get(c)}` }));
          });
        }
        if (n.work!.added) g.append(svg("circle", { r: n.r + 3.5, class: "added-ring" }));
      } else g.append(svg("circle", { r: n.r, class: "dot" }));
      if (n.kind === "self") {
        ["What Is", "Reality?"].forEach((line, i) => {
          const t = svg("text", { class: "self-label", y: i * 12 - 2, "text-anchor": "middle" });
          t.textContent = line;
          g.append(t);
        });
      } else {
        const text = svg("text", { class: `label ${n.kind}`, "text-anchor": "middle", "data-id": n.id });
        text.textContent = n.label;
        layers.labels.append(text);
      }
    }
    labelOf = new Map([...layers.labels.querySelectorAll<SVGTextElement>("text")].map((t) => [t.dataset.id!, t]));
    select(layers.nodes).selectAll<SVGGElement, unknown>("g.node").data(nodes).call(
      drag<SVGGElement, Node>()
        .filter((event: MouseEvent, n) => !event.button && n.kind !== "self")
        .on("start", () => { if (animated()) simulation.alphaTarget(0.2).restart(); })
        .on("drag", (event, n) => { n.fx = n.x = event.x; n.fy = n.y = event.y; moved = true; if (!animated()) draw(); })
        .on("end", (_, n) => { if (animated()) { n.fx = n.fy = null; simulation.alphaTarget(0); } else placeLabels(); })
    );
    emphasize();
  }
  let labelOf = new Map<string, SVGTextElement>();

  function draw() {
    for (const n of nodes) n.el?.setAttribute("transform", `translate(${n.x!.toFixed(1)} ${n.y!.toFixed(1)})`);
    for (const e of edges) {
      const { x: x1 = 0, y: y1 = 0 } = e.source, { x: x2 = 0, y: y2 = 0, r } = e.target;
      // Citations bend slightly towards the center; the end stops at the rim of the cited work.
      const bend = e.kind === "cites" || e.kind === "builds" ? 0.82 : 1;
      const mx = ((x1 + x2) / 2) * bend, my = ((y1 + y2) / 2) * bend;
      const d = Math.hypot(x2 - mx, y2 - my) || 1, k = Math.max(0, (d - r - 2) / d);
      e.el?.setAttribute("d", `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${(mx + (x2 - mx) * k).toFixed(1)} ${(my + (y2 - my) * k).toFixed(1)}`);
    }
    for (const n of nodes) {
      const text = labelOf.get(n.id);
      text?.setAttribute("x", n.x!.toFixed(1));
      text?.setAttribute("y", (n.y! + n.r + 11 / Math.sqrt(transform.k)).toFixed(1));
    }
    if (!moved) fit();
    if (simulation.alpha() > 0.05) frame = (frame + 1) % 12;
    if (frame === 0) placeLabels();
  }
  let frame = 0;

  /** Show as many labels as fit without overlap, the most important works first. */
  function placeLabels() {
    const taken: [number, number, number, number][] = [];
    const size = 10.5 / Math.sqrt(transform.k);
    root.style.setProperty("--label-size", `${size}px`);
    root.style.setProperty("--petal-size", `${13 / transform.k ** 0.75}px`);
    const focus = hovered ?? selected;
    const near = focus ? neighbors(focus) : null;
    const rank = (n: Node) => (n.id === focus ? 1e6 : near?.has(n.id) ? 1e5 : 0) + (n.kind === "hub" ? 50 : 0) + n.r;
    for (const n of [...nodes].sort((a, b) => rank(b) - rank(a))) {
      const text = labelOf.get(n.id);
      if (!text) continue;
      const w = n.label.length * size * 0.5 + 3, x = n.x! - w / 2, y = n.y! + n.r + 1;
      const box: [number, number, number, number] = [x, y, x + w, y + size * 1.15];
      const free = !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      const show = n.id === focus || (free && (!near || near.has(n.id)));
      text.classList.toggle("off", !show);
      if (show) taken.push(box);
    }
  }

  // ---- View --------------------------------------------------------------

  const zoomer = zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.2, 6])
    .filter((event: MouseEvent & TouchEvent) => {
      const full = root.classList.contains("expanded");
      if (event.type === "wheel") return full || event.ctrlKey || event.metaKey;
      if (event.type.startsWith("touch")) return full || event.touches.length > 1;
      return !event.button;
    })
    .on("zoom", (event) => {
      if (event.sourceEvent) moved = true;
      transform = event.transform;
      view.setAttribute("transform", transform.toString());
      if (event.sourceEvent) placeLabels();
    });
  select(canvas).call(zoomer).on("dblclick.zoom", null);

  function fit() {
    if (!nodes.length) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width) return;
    // On small screens the legend names the lineages, and the map gets the space of the labels.
    const compact = width < 600 && groupBy.value === "lineage" && colorBy.value === "lineage";
    layers.petals.classList.toggle("compact", compact);
    const xs: number[] = [], ys: number[] = [];
    for (const p of petals) {
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      const w = Math.hypot(p.a * c, p.b * s), h = Math.hypot(p.a * s, p.b * c);
      const label = compact || Math.abs(c) < 0.35 ? 0 : 60; // room for the petal's label
      xs.push(p.x - w - (c < 0 ? label : 0), p.x + w + (c > 0 ? label : 0));
      ys.push(p.y - h - 16, p.y + h + 16);
    }
    if (!petals.length) for (const n of nodes) { xs.push(n.x! - n.r - 24, n.x! + n.r + 24); ys.push(n.y! - n.r - 10, n.y! + n.r + 16); }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(2.2, width / (x1 - x0), height / (y1 - y0)) * 0.98;
    select(canvas).call(zoomer.transform, zoomIdentity.translate(width / 2, height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  }
  /** Pan if the selected work lies behind the card or outside the view. */
  function reveal(id: string) {
    const n = pool.get(id);
    if (!n || n.x === undefined || !nodes.includes(n)) return;
    const { width, height } = canvas.getBoundingClientRect();
    const wide = card.offsetWidth < width * 0.7;
    const free = { x: wide ? width - card.offsetWidth - 40 : width, y: wide ? height : height - card.offsetHeight };
    const px = transform.applyX(n.x), py = transform.applyY(n.y!);
    const dx = px > free.x - 60 ? free.x - 60 - px : px < 60 ? 60 - px : 0;
    const dy = py > free.y - 30 ? free.y - 30 - py : py < 30 ? 30 - py : 0;
    if (!dx && !dy) return;
    moved = true;
    select(canvas).call(zoomer.translateBy, dx / transform.k, dy / transform.k);
  }
  const zoomBy = (factor: number) => { moved = true; select(canvas).call(zoomer.scaleBy, factor); placeLabels(); };
  $("[data-zoom-in]").addEventListener("click", () => zoomBy(1.35));
  $("[data-zoom-out]").addEventListener("click", () => zoomBy(1 / 1.35));
  $("[data-fit]").addEventListener("click", () => { moved = false; fit(); placeLabels(); });
  const expand = $<HTMLButtonElement>("[data-expand]");
  const setExpanded = (on: boolean) => {
    root.classList.toggle("expanded", on);
    document.documentElement.style.overflow = on ? "hidden" : "";
    expand.setAttribute("aria-pressed", String(on));
    expand.textContent = on ? "Close full view" : "Full view";
  };
  expand.addEventListener("click", () => setExpanded(!root.classList.contains("expanded")));
  new ResizeObserver(() => { if (!moved) fit(); placeLabels(); }).observe(stage);

  // ---- Focus, tooltip, and card -------------------------------------------

  function neighbors(id: string) {
    const near = new Set([id]);
    for (const e of edges) {
      if (e.source.id === id) near.add(e.target.id);
      if (e.target.id === id && (e.kind !== "self" || id === data.self)) near.add(e.source.id);
    }
    return near;
  }
  function emphasize() {
    const query = search.value.trim().toLowerCase();
    const focus = hovered ?? selected;
    const near = focus && focus !== data.self
      ? neighbors(focus)
      : query ? new Set(nodes.filter((n) => matches(n, query)).map((n) => n.id)) : null;
    for (const n of nodes) {
      n.el?.classList.toggle("dim", !!near && !near.has(n.id));
      n.el?.classList.toggle("selected", n.id === selected);
    }
    for (const e of edges) {
      const out = !!focus && e.source.id === focus, into = !!focus && e.target.id === focus && e.kind !== "self";
      e.el?.classList.toggle("out", out);
      e.el?.classList.toggle("into", into);
      e.el?.classList.toggle("dim", !!near && !out && !into);
    }
    placeLabels();
  }
  const matches = (n: Node, q: string) =>
    (n.work ? `${n.work.title} ${n.work.authors} ${n.work.year} ${n.work.definitions.map((d) => `${data.terms[d.term].name} ${data.terms[d.term].short}`).join(" ")}` : n.label)
      .toLowerCase().includes(q);

  layers.nodes.addEventListener("pointerover", (event) => {
    const id = (event.target as Element).closest<SVGGElement>(".node")?.dataset.id;
    if (!id || event.pointerType === "touch") return;
    hovered = id;
    const n = pool.get(id)!;
    tip.replaceChildren(html("strong", n.work ? n.work.title : n.label));
    if (n.work) tip.append(html("span", `${n.work.authors}, ${n.work.year}`));
    else tip.append(html("span", `${neighbors(id).size - 1} publications`));
    if (n.work?.added) tip.append(html("span", "* Not in the paper, added later"));
    tip.hidden = false;
    emphasize();
  });
  layers.nodes.addEventListener("pointermove", (event) => {
    const box = stage.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    tip.style.left = `${Math.min(x + 14, box.width - tip.offsetWidth - 8)}px`;
    tip.style.top = `${y + 18 + tip.offsetHeight > box.height ? y - tip.offsetHeight - 10 : y + 18}px`;
  });
  layers.nodes.addEventListener("pointerout", () => { hovered = null; tip.hidden = true; emphasize(); });
  canvas.addEventListener("click", (event) => {
    const id = (event.target as Element).closest<SVGGElement>(".node")?.dataset.id;
    if (!id) return choose(null);
    const n = pool.get(id)!;
    if (n.kind === "hub" && groupBy.value === "term") location.href = `${data.base}glossary/${n.hub}/`;
    else if (n.work) choose(id);
  });

  function workList(title: string, ids: string[]) {
    const box = document.createElement("details");
    box.append(html("summary", `${title} (${ids.length})`));
    const ul = box.appendChild(html("ul"));
    for (const id of [...ids].sort((a, b) => works.get(a)!.year - works.get(b)!.year)) {
      const button = html("button", works.get(id)!.label) as HTMLButtonElement;
      button.type = "button";
      button.title = works.get(id)!.title;
      button.addEventListener("click", () => choose(id));
      ul.appendChild(html("li")).append(button);
    }
    return box;
  }

  function choose(id: string | null) {
    const changed = id !== selected;
    selected = id;
    card.hidden = !id;
    if (changed) history.replaceState(null, "", id ? `#${id}` : location.pathname + location.search);
    if (!id) return emphasize();
    const w = works.get(id)!;
    const body = card.querySelector<HTMLElement>("[data-card-body]")!;
    const heading = html("h2", w.title);
    const parts: HTMLElement[] = [];
    if (w.added) parts.push(html("p", "* Not in the paper. Added to this website later.", "note"));
    parts.push(heading, html("p", w.authors, "authors"), html("p", [w.venue, w.year].filter(Boolean).join(", "), "muted"));
    if (w.url) {
      const a = html("a", w.url.replace(/^https?:\/\/(www\.)?/, "")) as HTMLAnchorElement;
      a.href = w.url;
      const p = html("p", "", "link");
      p.append(a);
      parts.push(p);
    }
    if (w.definitions.length) {
      parts.push(html("h3", w.definitions.length === 1 ? "Defines one term" : `Defines ${w.definitions.length} terms`));
      const ul = html("ul", "", "terms");
      for (const d of w.definitions) {
        const li = ul.appendChild(html("li"));
        const a = html("a", data.terms[d.term].name) as HTMLAnchorElement;
        a.href = `${data.base}glossary/${d.term}/`;
        li.append(a, " ", ...d.relations.map((r) => html("span", r, `pill pill-${r}`)));
      }
      parts.push(ul);
    }
    if (w.id !== data.self) {
      parts.push(html("h3", "In the paper"), html("p", w.found));
      if (w.yard) parts.push(html("p", "One of the works YARD is compared with and builds on."));
    }
    parts.push(html("h3", "Citations"));
    if (w.citations !== null) parts.push(html("p", `Cited ${w.citations.toLocaleString("en-US")} times overall${w.citationsNote ? ` (${w.citationsNote})` : ""}`));
    else if (w.id !== data.self) parts.push(html("p", "No overall citation count available", "muted"));
    const list = html("div", "", "lists");
    if (citedBy.get(id)!.length) list.append(workList("Cited on this map by", citedBy.get(id)!));
    if (cites.get(id)!.length) list.append(workList(w.id === data.self ? "Cites" : "Cites on this map", cites.get(id)!));
    if (!list.childElementCount) list.append(html("p", "We have not recorded a citation between this work and the others yet.", "muted"));
    parts.push(list);
    const fix = html("a", "Report an error or a missing citation") as HTMLAnchorElement;
    fix.href = data.correction;
    const p = html("p", "", "fix");
    p.append(fix);
    parts.push(p);
    body.replaceChildren(...parts);
    card.scrollTop = 0;
    emphasize();
    if (simulation.alpha() < 0.05 || !animated()) reveal(id); // otherwise once the layout has settled
  }
  $("[data-card-close]").addEventListener("click", () => choose(null));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (selected) choose(null);
    else if (root.classList.contains("expanded")) setExpanded(false);
  });

  // ---- Controls ------------------------------------------------------------

  function drawLegend() {
    legend.replaceChildren();
    for (const c of categories()) {
      const count = data.works.filter((w) => w.id !== data.self && categoriesOf(w).includes(c.id)).length;
      if (!count) continue;
      const button = html("button", "", "key") as HTMLButtonElement;
      button.type = "button";
      button.setAttribute("aria-pressed", String(!hidden.has(c.id)));
      const swatch = html("span", "", "swatch");
      swatch.style.background = c.color;
      button.append(swatch, `${c.label} `, html("span", String(count), "count"));
      button.addEventListener("click", () => {
        hidden.has(c.id) ? hidden.delete(c.id) : hidden.add(c.id);
        build();
        [...legend.querySelectorAll("button")].find((b) => b.textContent!.startsWith(c.label))?.focus();
      });
      legend.append(button);
    }
  }
  colorBy.addEventListener("change", () => { hidden = new Set(); build(); });
  for (const el of [groupBy, sizeBy, termFilter, showSelf, showCites, showBuilds]) el.addEventListener("change", build);
  search.addEventListener("input", emphasize);
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const hit = nodes.find((n) => n.work && matches(n, search.value.trim().toLowerCase()));
    if (hit) choose(hit.id);
  });
  const defaults = [groupBy, colorBy, sizeBy, termFilter].map((el) => [el, el.value] as const);
  $("[data-reset]").addEventListener("click", () => {
    for (const [el, value] of defaults) el.value = value;
    showSelf.checked = showCites.checked = true;
    showBuilds.checked = false;
    search.value = "";
    hidden = new Set();
    choose(null);
    build();
  });

  const showFromHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!works.has(id)) return;
    choose(id);
    stage.scrollIntoView({ block: "center" });
  };
  window.addEventListener("hashchange", showFromHash);

  const wanted = new URLSearchParams(location.search).get("term");
  if (wanted && data.terms[wanted]) termFilter.value = wanted;
  build();
  showFromHash();
}
