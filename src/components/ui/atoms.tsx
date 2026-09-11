import type { ReactNode } from "react";

import { C, mono } from "@/theme";

interface MicButtonProps {
  listening: boolean;
  supported: boolean;
  onClick: () => void;
  size?: number;
}

export function MicButton({ listening, supported, onClick, size = 44 }: MicButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!supported}
      aria-label={listening ? "Stop dictating" : "Start dictating"}
      title={
        supported
          ? listening
            ? "Stop dictating"
            : "Start dictating"
          : "Voice not supported in this browser"
      }
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        border: `2px solid ${listening ? C.rec : C.ink}`,
        background: listening ? C.rec : C.card,
        color: listening ? "#fff" : C.ink,
        cursor: supported ? "pointer" : "not-allowed",
        opacity: supported ? 1 : 0.35,
        animation: listening ? "pulse 1.2s infinite" : "none",
        fontSize: size * 0.42,
      }}
    >
      {listening ? "■" : "🎙"}
    </button>
  );
}

interface EyebrowProps {
  children: ReactNode;
  color?: string;
}

/** Small-caps section label. */
export function Eyebrow({ children, color = C.inkSoft }: EyebrowProps) {
  return <div style={{ ...mono, fontSize: 11, color, marginBottom: 6 }}>{children}</div>;
}

interface ToggleProps<T extends string | number | boolean> {
  value: T;
  options: ReadonlyArray<readonly [label: string, value: T]>;
  onChange: (v: T) => void;
}

/** Segmented control used throughout the settings panel. */
export function Toggle<T extends string | number | boolean>({
  value,
  options,
  onChange,
}: ToggleProps<T>) {
  return (
    <>
      {options.map(([label, v]) => {
        const selected = value === v;
        return (
          <button
            key={label}
            type="button"
            onClick={() => onChange(v)}
            style={{
              ...mono,
              fontSize: 11,
              padding: "6px 12px",
              borderRadius: 6,
              cursor: "pointer",
              border: `1px solid ${selected ? C.accent : C.line}`,
              background: selected ? C.accent : "transparent",
              color: selected ? C.onAccent : C.inkSoft,
            }}
          >
            {label}
          </button>
        );
      })}
    </>
  );
}

interface FilePickerProps {
  accept: string;
  capture?: "environment" | "user";
  onFile: (file: File) => void;
  children: ReactNode;
  style?: React.CSSProperties;
  title?: string;
}

/** A styled label wrapping a hidden file input; resets after each pick so the same file can be chosen twice. */
export function FilePicker({ accept, capture, onFile, children, style, title }: FilePickerProps) {
  return (
    <label title={title} style={style}>
      {children}
      <input
        type="file"
        accept={accept}
        capture={capture}
        style={{ display: "none" }}
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
