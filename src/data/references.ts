// References cited on the overview page, taken from the paper's bibliography.
export type Reference = { cite: string; text: string; url?: string };

export const references: Record<string, Reference> = {
  auda2023: {
    cite: "Auda et al., 2023",
    text: "Jonas Auda, Uwe Gruenefeld, Sarah Faltaous, Sven Mayer, and Stefan Schneegass. 2023. A Scoping Survey on Cross-Reality Systems. ACM Computing Surveys 56, 4.",
    url: "https://doi.org/10.1145/3616536",
  },
  gabriel2015: {
    cite: "Gabriel, 2015",
    text: "Markus Gabriel. 2015. Fields of Sense: A New Realist Ontology. Edinburgh University Press.",
  },
  hornbaek2017: {
    cite: "Hornbæk and Oulasvirta, 2017",
    text: "Kasper Hornbæk and Antti Oulasvirta. 2017. What Is Interaction? In Proceedings of the 2017 CHI Conference on Human Factors in Computing Systems.",
    url: "https://doi.org/10.1145/3025453.3025765",
  },
  laato2024: {
    cite: "Laato et al., 2024",
    text: "Samuli Laato, Nannan Xi, Velvet Spors, Mattia Thibault, and Juho Hamari. 2024. Making Sense of Reality: A Mapping of Terminology Related to Virtual Reality, Augmented Reality, Mixed Reality, XR and the Metaverse. In Hawaii International Conference on System Sciences.",
    url: "https://doi.org/10.24251/HICSS.2024.793",
  },
  mann2003: {
    cite: "Mann and Barfield, 2003",
    text: "Steve Mann and Woodrow Barfield. 2003. Introduction to Mediated Reality. International Journal of Human-Computer Interaction 15, 2.",
    url: "https://doi.org/10.1207/S15327590IJHC1502_1",
  },
  milgram1994: {
    cite: "Milgram and Kishino, 1994",
    text: "Paul Milgram and Fumio Kishino. 1994. A Taxonomy of Mixed Reality Visual Displays. IEICE Transactions on Information and Systems E77-D, 12.",
  },
  mystakidis2022: {
    cite: "Mystakidis, 2022",
    text: "Stylianos Mystakidis. 2022. Metaverse. Encyclopedia 2, 1.",
    url: "https://doi.org/10.3390/encyclopedia2010031",
  },
  popper1984: {
    cite: "Popper, 1984",
    text: "Karl Popper. 1984. Objektive Erkenntnis: Ein evolutionärer Entwurf (4th ed.). Hoffmann und Campe.",
  },
  rauschnabel2022: {
    cite: "Rauschnabel et al., 2022",
    text: "Philipp A. Rauschnabel, Reto Felix, Chris Hinsch, Hamza Shahab, and Florian Alt. 2022. What Is XR? Towards a Framework for Augmented and Virtual Reality. Computers in Human Behavior 133.",
    url: "https://doi.org/10.1016/j.chb.2022.107289",
  },
  skarbez2021: {
    cite: "Skarbez et al., 2021",
    text: "Richard Skarbez, Missie Smith, and Mary C. Whitton. 2021. Revisiting Milgram and Kishino’s Reality-Virtuality Continuum. Frontiers in Virtual Reality 2.",
    url: "https://doi.org/10.3389/frvir.2021.647997",
  },
  skarbez2023: {
    cite: "Skarbez et al., 2023",
    text: "Rick Skarbez, Missie Smith, and Mary Whitton. 2023. It Is Time to Let Go of ‘Virtual Reality’. Communications of the ACM 66, 10.",
    url: "https://doi.org/10.1145/3590959",
  },
  speicher2019: {
    cite: "Speicher et al., 2019",
    text: "Maximilian Speicher, Brian D. Hall, and Michael Nebeling. 2019. What Is Mixed Reality? In Proceedings of the 2019 CHI Conference on Human Factors in Computing Systems.",
    url: "https://doi.org/10.1145/3290605.3300767",
  },
  sutherland1968: {
    cite: "Sutherland, 1968",
    text: "Ivan E. Sutherland. 1968. A Head-Mounted Three Dimensional Display. In Proceedings of the Fall Joint Computer Conference, Part I.",
    url: "https://doi.org/10.1145/1476589.1476686",
  },
};
