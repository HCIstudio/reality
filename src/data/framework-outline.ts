// Propositions (Sec. 4) and readings (Sec. 5) of the paper, with their numbering.
export const propositions = [
  { id: "P1", name: "Existence", group: "What is a percept?" },
  { id: "P2", name: "Percept", group: "What is a percept?" },
  { id: "P2.1", name: "Origin", group: "What is a percept?" },
  { id: "P2.2", name: "Mediation", group: "What is a percept?" },
  { id: "P3", name: "Reality", group: "What is reality?" },
  { id: "P3.1", name: "Unity", group: "What is reality?" },
  { id: "P3.2", name: "Parity", group: "What is reality?" },
  { id: "P4", name: "Immersion/Presence", group: "What is presence?" },
  { id: "P4.1", name: "Locus", group: "What is presence?" },
  { id: "P4.2", name: "Single Locus", group: "What is presence?" },
];

export const readings = [
  { id: "Reading 1", name: "Virtual Reality", group: "Virtual Reality" },
  { id: "Reading 1.1", name: "Mediated Physical Environments", group: "Virtual Reality" },
  { id: "Reading 1.2", name: "Complete Virtual Reality", group: "Virtual Reality" },
  { id: "Reading 1.3", name: "Dimensions of Composition (VR)", group: "Virtual Reality" },
  { id: "Reading 2", name: "Augmented Reality", group: "Augmented Reality" },
  { id: "Reading 2.1", name: "Substitution and Withholding", group: "Augmented Reality" },
  { id: "Reading 2.2", name: "Physical Reality", group: "Augmented Reality" },
  { id: "Reading 2.3", name: "Dimensions of Composition (AR)", group: "Augmented Reality" },
  { id: "Reading 3", name: "Mixed Reality", group: "Mixed Reality" },
  { id: "Reading 4", name: "Orthogonality", group: "Mixed Reality" },
  { id: "Reading 5", name: "Device Independence", group: "Mixed Reality" },
];

export type OutlineItem = { id: string; name: string; group: string };

export const groupBy = (items: OutlineItem[]) =>
  items.reduce<Record<string, OutlineItem[]>>((acc, it) => {
    (acc[it.group] ??= []).push(it);
    return acc;
  }, {});
