import type { ReactNode } from "react";

import { BRAND, C, mono } from "@/theme";

import { chip, solid } from "./styles";

export interface EmptyAction {
  label: string;
  onClick: () => void;
  primary?: boolean;
}

interface Props {
  /** Small mono eyebrow above the title. */
  eyebrow?: string;
  title: string;
  /** One or two sentences in plain language. */
  children: ReactNode;
  /** Numbered steps, shown when the empty state is teaching a loop. */
  steps?: ReadonlyArray<{ title: string; detail: string }>;
  actions?: EmptyAction[];
}

/**
 * What a section shows before it has anything to show: what will appear
 * here, why it matters, and the one action that starts it.
 */
export function EmptyState({ eyebrow, title, children, steps, actions }: Props) {
  return (
    <div
      style={{
        background: C.card,
        border: `1px dashed ${C.line}`,
        borderRadius: 12,
        padding: "20px 22px",
        maxWidth: 560,
      }}
    >
      {eyebrow && (
        <div style={{ ...mono, fontSize: 11, color: BRAND, marginBottom: 6 }}>{eyebrow}</div>
      )}
      <div style={{ fontSize: 17, fontWeight: 700, color: C.ink, letterSpacing: "-0.01em" }}>
        {title}
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.6, color: C.inkSoft, marginTop: 6 }}>
        {children}
      </div>

      {steps && steps.length > 0 && (
        <ol style={{ margin: "16px 0 0", padding: 0, listStyle: "none" }}>
          {steps.map((s, i) => (
            <li key={s.title} style={{ display: "flex", gap: 12, marginTop: i ? 10 : 0 }}>
              <span
                aria-hidden="true"
                style={{
                  ...mono,
                  fontSize: 11,
                  color: BRAND,
                  minWidth: 22,
                  paddingTop: 3,
                }}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span style={{ fontSize: 14, lineHeight: 1.55 }}>
                <strong style={{ color: C.ink }}>{s.title}</strong>{" "}
                <span style={{ color: C.inkSoft }}>{s.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {actions && actions.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 18 }}>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              style={
                a.primary
                  ? solid(C.ink, C.bg, "10px 18px")
                  : chip({ color: C.ink, padding: "9px 14px", radius: 8 })
              }
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
