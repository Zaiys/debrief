import type { CSSProperties } from "react";

/**
 * Theme.
 *
 * Colours are CSS custom properties defined in `styles/global.css`; switching
 * theme flips `data-theme` on <html> and every inline style follows. `C` holds
 * the `var(--…)` references for use in style objects. The raw hex palettes are
 * exported for the two places a real colour value is needed (canvas export and
 * the diagram palette sent to the model).
 */

export interface Palette {
  bg: string;
  card: string;
  cardDeep: string;
  line: string;
  ink: string;
  inkSoft: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  link: string;
  rec: string;
  ok: string;
  onOk: string;
  okSoft: string;
}

export const LIGHT: Palette = {
  bg: "#FAFAF8",
  card: "#FFFFFF",
  cardDeep: "#F4F4F1",
  line: "#E4E4DF",
  ink: "#17181A",
  inkSoft: "#797A80",
  accent: "#17181A",
  onAccent: "#FFFFFF",
  accentSoft: "#EFEFEC",
  link: "#4C6EF5",
  rec: "#C4442A",
  ok: "#2E7D5B",
  onOk: "#FFFFFF",
  okSoft: "#EAF3EE",
};

export const DARK: Palette = {
  bg: "#141517",
  card: "#1D1E21",
  cardDeep: "#191A1D",
  line: "#2E2F33",
  ink: "#ECECEA",
  inkSoft: "#8F9096",
  accent: "#ECECEA",
  onAccent: "#141517",
  accentSoft: "#26272B",
  link: "#7B8CFF",
  rec: "#E06A55",
  ok: "#4FBF8F",
  onOk: "#10231A",
  okSoft: "#1C2622",
};

/** The brand orange — the one colour that is identical in both themes. */
export const BRAND = "#F97316";

const cssVar = (name: keyof Palette) => `var(--${name})`;

export const C: Palette = {
  bg: cssVar("bg"),
  card: cssVar("card"),
  cardDeep: cssVar("cardDeep"),
  line: cssVar("line"),
  ink: cssVar("ink"),
  inkSoft: cssVar("inkSoft"),
  accent: cssVar("accent"),
  onAccent: cssVar("onAccent"),
  accentSoft: cssVar("accentSoft"),
  link: cssVar("link"),
  rec: cssVar("rec"),
  ok: cssVar("ok"),
  onOk: cssVar("onOk"),
  okSoft: cssVar("okSoft"),
};

export const paletteFor = (dark: boolean): Palette => (dark ? DARK : LIGHT);

export const applyTheme = (dark: boolean): void => {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
};

/** Small-caps label style used for eyebrows, chips and metadata. */
export const mono: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  letterSpacing: "0.12em",
  textTransform: "uppercase",
};
