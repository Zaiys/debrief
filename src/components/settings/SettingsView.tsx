import { SECTION_IDS } from "@/app/useNavigation";
import type { Account } from "@/features/account/useAccount";
import type { Voices } from "@/features/voice/useVoices";
import type { CheckpointMode, DebriefStore } from "@/store/useDebriefStore";
import { C } from "@/theme";

import { FilePicker, Toggle } from "../ui/atoms";
import { chip, field, helpText } from "../ui/styles";
import { AccessSettings } from "./AccessSettings";
import { SettingRow, SettingSection } from "./SettingRow";
import { VoiceSettings } from "./VoiceSettings";

interface Props {
  store: DebriefStore;
  voices: Voices;
  account: Account;
  version: string;
}

const ON_OFF = [
  ["on", true],
  ["off", false],
] as const;
const SHOW_HIDE = [
  ["show", false],
  ["hide", true],
] as const;

/** Every setting, grouped: AI access, voice, the assistant, study rules, and data. */
export function SettingsView({ store, voices, account, version }: Props) {
  return (
    <section id={SECTION_IDS.settings}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.01em" }}>
        Settings
      </h2>
      <p style={{ ...helpText, margin: "6px 0 0", fontSize: 13, maxWidth: 520 }}>
        Everything here is saved in this browser. Nothing leaves your device except the requests you
        make to the AI.
      </p>

      <AccessSettings account={account} />
      <VoiceSettings store={store} voices={voices} />

      <SettingSection title="Assistant" lede="The voice interface on the landing screen.">
        <SettingRow
          label="Her name"
          note="What she answers to — the wake word, and how you'll think of her."
        >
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
            style={{ ...field, background: C.bg, width: 160 }}
          />
        </SettingRow>
        <SettingRow
          label="Text under the orb"
          note="Show what she heard and what she said, or keep the landing to voice only."
        >
          <Toggle value={store.orbClean} options={SHOW_HIDE} onChange={store.setOrbClean} />
        </SettingRow>
        <SettingRow
          label="Ambient mode"
          note={`She listens continuously for her name and discards everything else on the spot. Built for desk sessions: the tab must stay open and visible, browsers drop long listening sessions now and then (she restarts them quietly), and it keeps the microphone busy.`}
        >
          <Toggle value={store.wakeWord} options={ON_OFF} onChange={store.setWakeWord} />
        </SettingRow>
      </SettingSection>

      <SettingSection title="Study" lede="Rules for how the officer checks you.">
        <SettingRow
          label="Checkpoints"
          note="A three-question drill offered after each chapter recap and each new source. Required blocks the next chapter recap until the drill is taken."
        >
          <Toggle<CheckpointMode>
            value={store.checkpointMode}
            options={[
              ["optional", "optional"],
              ["required", "required"],
            ]}
            onChange={store.setCheckpointMode}
          />
        </SettingRow>
      </SettingSection>

      <SettingSection
        title="Data"
        lede="Your notes, books, sessions and progress live in this browser. Move them between devices with a backup file."
      >
        <SettingRow
          label="Backup"
          note="The backup is a plain JSON file. Restoring replaces everything currently here."
        >
          <button
            type="button"
            onClick={store.exportData}
            style={chip({ color: C.ink, padding: "8px 14px", radius: 8 })}
          >
            ⬇ export backup
          </button>
          <FilePicker
            accept=".json"
            onFile={store.restoreData}
            style={chip({ color: C.line, fg: C.inkSoft, padding: "8px 14px", radius: 8 })}
          >
            ⬆ restore backup
          </FilePicker>
        </SettingRow>
        <SettingRow label="Version">
          <span style={{ fontSize: 13, color: C.inkSoft }}>Debrief {version}</span>
        </SettingRow>
      </SettingSection>
    </section>
  );
}
