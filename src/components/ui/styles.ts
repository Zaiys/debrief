import type { CSSProperties } from "react";

import { C, mono } from "@/theme";

/**
 * Shared style fragments. The app uses inline style objects rather than a CSS
 * framework; these helpers keep the recurring shapes consistent.
 */

export const card: CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: "12px 14px",
};

export const panel: CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  padding: "10px 14px",
};

export const field: CSSProperties = {
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: "7px 10px",
  fontSize: 13,
  background: C.bg,
  color: C.ink,
};

export const textarea: CSSProperties = {
  flex: 1,
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: 12,
  fontSize: 15,
  background: C.card,
  color: C.ink,
};

interface ChipOptions {
  /** Border/text colour; defaults to the soft ink. */
  color?: string;
  /** Background; defaults to transparent. */
  bg?: string;
  /** Text colour when it differs from the border colour. */
  fg?: string;
  /** Text size; anything under 10 renders at 10 so chips stay legible on phones. */
  size?: 8 | 9 | 10 | 11;
  padding?: string;
  border?: string;
  radius?: number;
}

/** Small mono label-button: the app's chip / secondary action. */
export const chip = ({
  color = C.inkSoft,
  bg = "transparent",
  fg,
  size = 10,
  padding = "6px 12px",
  border,
  radius = 6,
}: ChipOptions = {}): CSSProperties => ({
  ...mono,
  fontSize: Math.max(10, size),
  padding,
  border: border ?? `1px solid ${color}`,
  background: bg,
  color: fg ?? color,
  borderRadius: radius,
  cursor: "pointer",
});

/** Accent-filled chip. */
export const chipSolid = (size: 9 | 10 | 11 = 10, padding = "7px 14px"): CSSProperties => ({
  ...mono,
  fontSize: Math.max(10, size),
  padding,
  border: "none",
  background: C.accent,
  color: C.onAccent,
  borderRadius: 6,
  cursor: "pointer",
});

/** Accent-tinted chip. */
export const chipTint = (size: 8 | 9 | 10 | 11 = 10, padding = "6px 12px"): CSSProperties => ({
  ...mono,
  fontSize: Math.max(10, size),
  padding,
  border: `1px solid ${C.accent}`,
  background: C.accentSoft,
  color: C.accent,
  borderRadius: 6,
  cursor: "pointer",
});

/** Borderless text button. */
export const ghost = (size: 8 | 9 | 10 | 11 = 10, color: string = C.inkSoft): CSSProperties => ({
  ...mono,
  fontSize: Math.max(10, size),
  background: "transparent",
  border: "none",
  color,
  cursor: "pointer",
});

/** Primary call-to-action. */
export const solid = (
  bg: string = C.accent,
  fg: string = C.onAccent,
  padding = "10px 20px",
): CSSProperties => ({
  padding,
  background: bg,
  color: fg,
  border: "none",
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
});

/** Outlined call-to-action. */
export const outline = (color: string = C.ink, padding = "10px 18px"): CSSProperties => ({
  padding,
  background: "transparent",
  color,
  border: `1px solid ${color}`,
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
});

/** Left-bordered quote block used for hints and checker feedback. */
export const quote: CSSProperties = {
  borderLeft: `2px solid ${C.accent}`,
  paddingLeft: 10,
  fontSize: 13,
  color: C.ink,
  whiteSpace: "pre-wrap",
};

export const hintLabel: CSSProperties = { ...mono, fontSize: 11, color: C.inkSoft, marginTop: 4 };

export const row: CSSProperties = {
  display: "flex",
  gap: 8,
  alignItems: "center",
  flexWrap: "wrap",
};

/** A toggle pair / segmented control, highlighted when selected. */
export const segment = (selected: boolean): CSSProperties => ({
  ...mono,
  fontSize: 11,
  padding: "6px 12px",
  borderRadius: 6,
  cursor: "pointer",
  border: `1px solid ${selected ? C.accent : C.line}`,
  background: selected ? C.accent : "transparent",
  color: selected ? C.onAccent : C.inkSoft,
});

/** Explanatory sentence next to a control: readable prose, never small caps. */
export const settingNote: CSSProperties = {
  fontSize: 12,
  lineHeight: 1.5,
  color: C.inkSoft,
  maxWidth: 360,
};

/** A short helper line under a field or heading. */
export const helpText: CSSProperties = { fontSize: 12, lineHeight: 1.5, color: C.inkSoft };
