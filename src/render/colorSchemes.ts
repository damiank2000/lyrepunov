type RGB = [number, number, number];

export interface ColorScheme {
  name: string;
  /** Colour at the stable/chaotic boundary (λ ≈ 0). */
  edge: RGB;
  /** Colour of moderately stable regions. */
  stable: RGB;
  /** Colour of very stable regions (λ ≪ 0). */
  deep: RGB;
  /** Colour of chaotic regions (λ > 0). */
  chaos: RGB;
}

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;

export const COLOR_SCHEMES: ColorScheme[] = [
  { name: "Classic", edge: hex("#000000"), stable: hex("#f2c230"), deep: hex("#fff4c2"), chaos: hex("#1b3a8c") },
  { name: "Garden", edge: hex("#0b1a10"), stable: hex("#5fae58"), deep: hex("#e8f5c8"), chaos: hex("#7a3a6e") },
  { name: "Ember", edge: hex("#0a0000"), stable: hex("#d9481c"), deep: hex("#ffe08a"), chaos: hex("#2a1030") },
  { name: "Ocean", edge: hex("#000814"), stable: hex("#1f8fbf"), deep: hex("#c8f4ff"), chaos: hex("#0a2a3a") },
  { name: "Mono", edge: hex("#000000"), stable: hex("#9a9a9a"), deep: hex("#ffffff"), chaos: hex("#262626") },
];
