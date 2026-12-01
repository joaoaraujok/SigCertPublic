export type FontCategory = "cursive" | "serif" | "sans";

export const FONT_FAMILIES = [
  // Caligráficas
  "Alex Brush",
  "Pinyon Script",
  "Dancing Script",
  "Great Vibes",
  "Allura",
  "Sacramento",
  "Parisienne",
  "Tangerine",
  "Satisfy",
  // Serifadas
  "Playfair Display",
  "Cinzel",
  "Merriweather",
  "Lora",
  "EB Garamond",
  "Libre Baskerville",
  // Sans-Serif
  "Inter",
  "Montserrat",
  "Poppins",
  "Roboto",
  "Open Sans",
  "Lato",
  "Raleway",
  "Oswald",
] as const;

export type FontFamilyOption = (typeof FONT_FAMILIES)[number];

export interface FontCatalogEntry {
  family: FontFamilyOption;
  category: FontCategory;
  fallback: "cursive" | "serif" | "sans-serif";
  pkg: string;
  weights: number[];
}

export const FONT_CATEGORY_LABELS: Record<FontCategory, string> = {
  cursive: "Caligráficas / Manuscritas",
  serif: "Serifadas / Clássicas",
  sans: "Sans-Serif / Modernas",
};

export const FONT_CATALOG: FontCatalogEntry[] = [
  // Caligráficas
  {
    family: "Alex Brush",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/alex-brush",
    weights: [400],
  },
  {
    family: "Pinyon Script",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/pinyon-script",
    weights: [400],
  },
  {
    family: "Dancing Script",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/dancing-script",
    weights: [400, 700],
  },
  {
    family: "Great Vibes",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/great-vibes",
    weights: [400],
  },
  {
    family: "Allura",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/allura",
    weights: [400],
  },
  {
    family: "Sacramento",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/sacramento",
    weights: [400],
  },
  {
    family: "Parisienne",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/parisienne",
    weights: [400],
  },
  {
    family: "Tangerine",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/tangerine",
    weights: [400, 700],
  },
  {
    family: "Satisfy",
    category: "cursive",
    fallback: "cursive",
    pkg: "@fontsource/satisfy",
    weights: [400],
  },
  // Serifadas
  {
    family: "Playfair Display",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/playfair-display",
    weights: [400, 700],
  },
  {
    family: "Cinzel",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/cinzel",
    weights: [400, 700],
  },
  {
    family: "Merriweather",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/merriweather",
    weights: [400, 700],
  },
  {
    family: "Lora",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/lora",
    weights: [400, 700],
  },
  {
    family: "EB Garamond",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/eb-garamond",
    weights: [400, 700],
  },
  {
    family: "Libre Baskerville",
    category: "serif",
    fallback: "serif",
    pkg: "@fontsource/libre-baskerville",
    weights: [400, 700],
  },
  // Sans-Serif
  {
    family: "Inter",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/inter",
    weights: [400, 700],
  },
  {
    family: "Montserrat",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/montserrat",
    weights: [400, 700],
  },
  {
    family: "Poppins",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/poppins",
    weights: [400, 700],
  },
  {
    family: "Roboto",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/roboto",
    weights: [400, 700],
  },
  {
    family: "Open Sans",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/open-sans",
    weights: [400, 700],
  },
  {
    family: "Lato",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/lato",
    weights: [400, 700],
  },
  {
    family: "Raleway",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/raleway",
    weights: [400, 700],
  },
  {
    family: "Oswald",
    category: "sans",
    fallback: "sans-serif",
    pkg: "@fontsource/oswald",
    weights: [400, 700],
  },
];

const FONT_FALLBACK_MAP = new Map<string, string>(
  FONT_CATALOG.map((entry) => [entry.family, entry.fallback]),
);

export function getFontCssFamily(family: string): string {
  const fallback = FONT_FALLBACK_MAP.get(family) ?? "sans-serif";
  return `'${family}', ${fallback}`;
}
