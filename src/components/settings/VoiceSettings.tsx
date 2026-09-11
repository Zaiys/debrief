import type { Voices } from "@/features/voice/useVoices";
import type { DebriefStore } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";

import { Toggle } from "../ui/atoms";
import { chip, field } from "../ui/styles";
import { SettingRow, SettingSection } from "./SettingRow";

interface Props {
  store: Pick<
    DebriefStore,
    "ttsEngine" | "setTtsEngine" | "fishVoiceId" | "setFishVoiceId" | "fishSpeed" | "setFishSpeed"
  >;
  voices: Voices;
}

const select = {
  fontSize: 13,
  padding: "7px 10px",
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  background: C.bg,
  color: C.ink,
  maxWidth: 260,
} as const;

const PREVIEW = "This is how I sound.";
const SPEEDS = [
  ["0.9×", 0.9],
  ["1×", 1],
  ["1.1×", 1.1],
  ["1.25×", 1.25],
] as const;

/** Which engine speaks for the assistant and, per engine, which voice. */
export function VoiceSettings({ store, voices }: Props) {
  const usingFish = voices.engine === "fish";
  return (
    <SettingSection
      title="Voice"
      lede="How she sounds when she talks — on the orb landing and in the Debrief tab."
    >
      {voices.fishReady && (
        <SettingRow
          label="Voice engine"
          note="Hosted: a natural voice synthesised on the server, within your daily budget. Browser: whatever your device ships — free and offline, but uneven."
        >
          <Toggle
            value={usingFish ? "fish" : "browser"}
            options={[
              ["hosted (Fish Audio)", "fish"],
              ["this browser", "browser"],
            ]}
            onChange={store.setTtsEngine}
          />
        </SettingRow>
      )}

      {usingFish ? (
        <>
          <SettingRow
            label="Her voice"
            note="Paste the id of any voice from fish.audio's library — the string after /m/ in its address. Leave empty for the voice the server was set up with."
          >
            <input
              defaultValue={store.fishVoiceId}
              onBlur={(e) => store.setFishVoiceId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  store.setFishVoiceId(e.currentTarget.value);
                  e.currentTarget.blur();
                }
              }}
              placeholder="server default"
              aria-label="Fish Audio voice id"
              spellCheck={false}
              style={{ ...field, background: C.bg, ...mono, fontSize: 11, width: 280 }}
            />
            <button
              type="button"
              onClick={() => voices.preview(PREVIEW)}
              style={chip({ color: C.line, fg: C.inkSoft, padding: "7px 10px" })}
            >
              ▶ preview
            </button>
          </SettingRow>
          <SettingRow label="Pace">
            <Toggle value={store.fishSpeed} options={SPEEDS} onChange={store.setFishSpeed} />
          </SettingRow>
        </>
      ) : (
        <SettingRow
          label="Her voice"
          note={
            voices.list.length > 0
              ? "The voices your browser and system provide. Ones marked Natural, Neural or Online sound best; the auto choice picks the best English female voice it can find."
              : "No voices have loaded yet — this browser may not offer speech synthesis."
          }
        >
          {voices.list.length > 0 && (
            <>
              <select
                value={voices.voiceId}
                onChange={(e) => voices.choose(e.target.value, PREVIEW)}
                aria-label="Assistant voice"
                style={select}
              >
                <option value="">auto (best female found)</option>
                {voices.list.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name.slice(0, 40)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => voices.choose(voices.voiceId, PREVIEW)}
                style={chip({ color: C.line, fg: C.inkSoft, padding: "7px 10px" })}
              >
                ▶ preview
              </button>
            </>
          )}
        </SettingRow>
      )}
    </SettingSection>
  );
}
