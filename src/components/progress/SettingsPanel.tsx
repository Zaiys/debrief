import type { Voices } from "@/features/voice/useVoices";
import { getApiKey, saveApiKey } from "@/lib/storage";
import type { CheckpointMode, DebriefStore } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";

import { FilePicker, Toggle } from "../ui/atoms";
import { chip, settingNote } from "../ui/styles";
import { VoiceCard } from "../voice/VoiceCard";

interface Props {
  store: DebriefStore;
  voices: Voices;
  onEnableNotifications: (v: boolean) => void;
}

const ON_OFF = [
  ["on", true],
  ["off", false],
] as const;

const rowStyle = {
  marginTop: 14,
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
} as const;
const labelStyle = { ...mono, fontSize: 9, color: C.inkSoft } as const;
const timeInput = {
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: "6px 8px",
  fontSize: 13,
  background: C.card,
  color: C.ink,
} as const;

/** Backup, checkpoints, the assistant's voice and manner, notifications, and the API key. */
export function SettingsPanel({ store, voices, onEnableNotifications }: Props) {
  return (
    <>
      <div
        style={{
          marginTop: 24,
          borderTop: `1px dashed ${C.line}`,
          paddingTop: 14,
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={store.exportData}
          style={chip({ color: C.line, fg: C.inkSoft, padding: "9px 16px", radius: 8 })}
        >
          ⬇ export backup (.json)
        </button>
        <FilePicker
          accept=".json"
          onFile={store.restoreData}
          style={chip({ color: C.line, fg: C.inkSoft, padding: "9px 16px", radius: 8 })}
        >
          ⬆ restore backup
        </FilePicker>
        <span style={labelStyle}>restore replaces current data</span>
      </div>

      <div style={rowStyle}>
        <span style={labelStyle}>checkpoints:</span>
        <Toggle<CheckpointMode>
          value={store.checkpointMode}
          options={[
            ["optional", "optional"],
            ["required", "required"],
          ]}
          onChange={store.setCheckpointMode}
        />
        <span style={settingNote}>
          a 3-question drill offered after each chapter recap and new source. required blocks the
          next chapter recap until the drill is taken.
        </span>
      </div>

      <div style={rowStyle}>
        <span style={labelStyle}>orb clean mode:</span>
        <Toggle value={store.orbClean} options={ON_OFF} onChange={store.setOrbClean} />
        <span style={settingNote}>
          on: voice-only orb — no live transcript or reply text under it. off: show the text.
        </span>
      </div>

      <div style={rowStyle}>
        <span style={labelStyle}>ambient mode (say her name):</span>
        <Toggle value={store.wakeWord} options={ON_OFF} onChange={store.setWakeWord} />
        <span style={settingNote}>
          the orb listens continuously for her name — everything else is discarded on the spot — and
          returns to ambient after each conversation. Designed for desk or walk sessions: it needs
          the app open and on screen (the screen stays awake), iOS never allows listening in the
          background, iOS drops recognition sessions every so often (she restarts them quietly), and
          it uses meaningful battery.
        </span>
      </div>

      {voices.list.length > 0 && (
        <div style={rowStyle}>
          <span style={labelStyle}>her voice:</span>
          <select
            value={voices.voiceURI}
            onChange={(e) => voices.choose(e.target.value, "This is how I sound.")}
            aria-label="Assistant voice"
            style={{
              ...mono,
              fontSize: 10,
              padding: "6px 8px",
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              background: C.card,
              color: C.ink,
              maxWidth: 220,
            }}
          >
            <option value="">auto (best female found)</option>
            {voices.list.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name.slice(0, 34)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => voices.choose(voices.voiceURI, "This is how I sound.")}
            style={chip({ color: C.line, fg: C.inkSoft, padding: "6px 10px" })}
          >
            ▶ preview
          </button>
          <span style={settingNote}>
            Siri, Enhanced and Premium voices are labelled when iOS exposes them.
          </span>
        </div>
      )}

      <div style={rowStyle}>
        <span style={labelStyle}>barge-in (experimental):</span>
        <Toggle value={store.bargeInOn} options={ON_OFF} onChange={store.setBargeInOn} />
        <span style={settingNote}>
          keeps the mic open while she talks so you can interrupt her, using iOS voice-processing
          echo cancellation. If she starts hearing herself on your device, turn it off — the default
          mutes the mic while she speaks.
        </span>
      </div>

      <div style={rowStyle}>
        <span style={labelStyle}>her name:</span>
        <input
          defaultValue={store.assistantName}
          onBlur={(e) => store.setAssistantName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              store.setAssistantName(e.currentTarget.value);
              e.currentTarget.blur();
            }
          }}
          placeholder="Echo"
          aria-label="Assistant name"
          style={{
            width: 140,
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 13,
            background: C.card,
            color: C.ink,
          }}
        />
        <span style={settingNote}>
          what she answers to — the wake word, and how you&apos;ll think of her.
        </span>
      </div>

      <VoiceCard {...voices} />

      <div style={rowStyle}>
        <span style={labelStyle}>notifications:</span>
        <Toggle value={store.notifOn} options={ON_OFF} onChange={onEnableNotifications} />
        <span style={settingNote}>
          morning summary, decision reckonings, streak rescue — counts and your own titles only. iOS
          asks permission when you switch this on.
        </span>
      </div>
      {store.notifOn && (
        <>
          <div style={{ ...rowStyle, marginTop: 10 }}>
            <span style={labelStyle}>morning summary at:</span>
            <input
              type="time"
              value={store.notifMorningTime}
              onChange={(e) => store.setNotifMorningTime(e.target.value)}
              aria-label="Morning summary time"
              style={timeInput}
            />
            <span style={{ ...mono, fontSize: 8, color: C.inkSoft }}>
              only fires on days something is due
            </span>
          </div>
          <div style={{ ...rowStyle, marginTop: 10 }}>
            <span style={labelStyle}>streak rescue:</span>
            <Toggle
              value={store.notifStreakRescue}
              options={ON_OFF}
              onChange={store.setNotifStreakRescue}
            />
            <span style={labelStyle}>at:</span>
            <input
              type="time"
              value={store.notifEveningTime}
              onChange={(e) => store.setNotifEveningTime(e.target.value)}
              aria-label="Streak rescue time"
              style={timeInput}
            />
            <span style={settingNote}>
              one nudge if nothing is logged by then and your streak is 3+ days
            </span>
          </div>
        </>
      )}

      <div style={rowStyle}>
        <span style={labelStyle}>officer API key:</span>
        <input
          type="password"
          defaultValue={getApiKey()}
          onBlur={(e) => saveApiKey(e.target.value)}
          placeholder="sk-ant-…"
          aria-label="Anthropic API key"
          autoComplete="off"
          style={{
            flex: 1,
            minWidth: 200,
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 13,
            background: C.card,
            color: C.ink,
          }}
        />
        <span style={settingNote}>
          from console.anthropic.com — stored only in this browser. Powers the officer, assistant,
          checkers &amp; lookups; everything else works without it.
        </span>
      </div>
    </>
  );
}
