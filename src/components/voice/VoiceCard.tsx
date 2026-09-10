import type { Voices } from "@/features/voice/useVoices";
import { C, mono } from "@/theme";

import { chipSolid, ghost } from "../ui/styles";

type Props = Pick<
  Voices,
  | "showVoiceCard"
  | "showVoiceSwitch"
  | "dismissVoiceCard"
  | "switchToPremium"
  | "openVoiceSettings"
  | "premiumVoice"
>;

/**
 * iOS voice-quality nudge: compact system voices sound robotic. Dismissible until
 * a premium voice is installed, then a one-tap switch.
 */
export function VoiceCard({
  showVoiceCard,
  showVoiceSwitch,
  dismissVoiceCard,
  switchToPremium,
  openVoiceSettings,
  premiumVoice,
}: Props) {
  if (!showVoiceCard && !showVoiceSwitch) return null;
  return (
    <div
      style={{
        background: C.cardDeep,
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: "10px 14px",
        marginTop: 14,
        maxWidth: 380,
        textAlign: "left",
      }}
    >
      {showVoiceSwitch ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: C.ink, flex: 1, minWidth: 160 }}>
            Premium voice found{premiumVoice ? `: ${premiumVoice.name}` : ""} — switch her over?
          </span>
          <button type="button" onClick={switchToPremium} style={chipSolid(9, "7px 12px")}>
            use it
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <span style={{ fontSize: 13, color: C.ink, flex: 1 }}>
              She sounds much better with a premium voice — free, takes 2 minutes.
            </span>
            <button
              type="button"
              onClick={dismissVoiceCard}
              title="Don't show again"
              style={{ ...ghost(10), flexShrink: 0 }}
            >
              ✕
            </button>
          </div>
          <button
            type="button"
            onClick={() => void openVoiceSettings()}
            style={{ ...chipSolid(9, "7px 12px"), marginTop: 8 }}
          >
            open voice settings
          </button>
          <div style={{ ...mono, fontSize: 8, color: C.inkSoft, marginTop: 8, lineHeight: 1.8 }}>
            1. Settings → Accessibility → Spoken Content → Voices
            <br />
            2. English → pick a voice marked Enhanced or Premium → download
            <br />
            3. Come back — she&apos;ll offer to switch with one tap
          </div>
        </>
      )}
    </div>
  );
}
