import { TABS, type Tab } from "@/app/useNavigation";
import { formatClock } from "@/lib/dates";
import { BRAND, C, mono } from "@/theme";

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  recording: boolean;
  speaking: boolean;
  timer: { running: boolean; secondsLeft: number; mode: "focus" | "break" } | null;
  themeDark: boolean;
  onToggleTheme: () => void;
  onOpenAssistant: () => void;
  onOpenSettings: () => void;
}

/** Wordmark, live indicators, the assistant and theme buttons, and the tab bar. */
export function Header({
  tab,
  onTab,
  recording,
  speaking,
  timer,
  themeDark,
  onToggleTheme,
  onOpenAssistant,
  onOpenSettings,
}: Props) {
  const iconButton = (active = false) =>
    ({
      ...mono,
      fontSize: 11,
      padding: "6px 12px",
      border: `1px solid ${active ? C.ink : C.line}`,
      borderRadius: 999,
      background: active ? C.ink : "transparent",
      color: active ? C.bg : C.inkSoft,
      cursor: "pointer",
    }) as const;
  return (
    <header style={{ flexShrink: 0, padding: "calc(24px + env(safe-area-inset-top)) 20px 0" }}>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: 30,
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: C.ink,
            }}
          >
            DEBRIEF<span style={{ color: BRAND }}>.</span>
            {recording && (
              <span
                style={{
                  ...mono,
                  fontSize: 11,
                  color: C.rec,
                  marginLeft: 12,
                  letterSpacing: "0.14em",
                }}
              >
                ● recording
              </span>
            )}
            {timer?.running && (
              <span
                style={{
                  ...mono,
                  fontSize: 11,
                  color: timer.mode === "focus" ? C.accent : C.ok,
                  marginLeft: 12,
                  letterSpacing: "0.14em",
                }}
              >
                ⏱ {formatClock(timer.secondsLeft)} {timer.mode}
              </span>
            )}
            {speaking && (
              <span
                aria-label="speaking"
                style={{ marginLeft: 12, display: "inline-flex", gap: 2, alignItems: "center" }}
              >
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="eqbar"
                    style={{ animationDelay: i * 0.15 + "s", height: 12 }}
                  />
                ))}
              </span>
            )}
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={onOpenAssistant}
              title="Talk to the assistant"
              aria-label="Open the assistant"
              style={{ ...iconButton(), color: BRAND, borderColor: BRAND }}
            >
              ◉ talk
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              title="Toggle light/dark"
              style={iconButton()}
            >
              {themeDark ? "☀ light" : "☾ dark"}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings"
              aria-label="Settings"
              aria-current={tab === "settings" ? "page" : undefined}
              style={iconButton(tab === "settings")}
            >
              ⚙ settings
            </button>
          </div>
        </div>
        <nav
          className="tabbar"
          aria-label="Main"
          style={{
            display: "flex",
            gap: 5,
            marginTop: 18,
            background: C.cardDeep,
            border: `1px solid ${C.line}`,
            borderRadius: 999,
            padding: 5,
          }}
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              style={{
                ...mono,
                fontSize: 11,
                flex: 1,
                padding: "10px 6px",
                cursor: "pointer",
                border: "none",
                borderRadius: 999,
                background: tab === t.id ? C.accent : "transparent",
                color: tab === t.id ? C.onAccent : C.inkSoft,
                transition: "background .15s",
              }}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}
