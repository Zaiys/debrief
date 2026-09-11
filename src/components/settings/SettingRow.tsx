import type { ReactNode } from "react";

import { C, mono } from "@/theme";

import { helpText } from "../ui/styles";

interface SectionProps {
  title: string;
  /** One sentence on what the section covers. */
  lede?: string;
  id?: string;
  children: ReactNode;
}

/** A group of related settings: eyebrow title, a short lede, then rows. */
export function SettingSection({ title, lede, id, children }: SectionProps) {
  return (
    <section
      id={id}
      style={{
        marginTop: 28,
        background: C.card,
        border: `1px solid ${C.line}`,
        borderRadius: 12,
        padding: "18px 20px 6px",
      }}
    >
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft }}>{title}</div>
      {lede && <p style={{ ...helpText, margin: "6px 0 4px", maxWidth: 520 }}>{lede}</p>}
      {children}
    </section>
  );
}

interface RowProps {
  label: string;
  /** Explanation in plain sentences; shown under the control. */
  note?: ReactNode;
  children: ReactNode;
}

/** One setting: a label, its control, and an optional note underneath. */
export function SettingRow({ label, note, children }: RowProps) {
  return (
    <div style={{ padding: "14px 0", borderTop: `1px solid ${C.line}` }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 600, color: C.ink, minWidth: 140 }}>{label}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {children}
        </div>
      </div>
      {note && <div style={{ ...helpText, marginTop: 8, maxWidth: 520 }}>{note}</div>}
    </div>
  );
}
