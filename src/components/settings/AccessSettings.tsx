import { useState } from "react";

import { COMPAT_PRESETS, presetById } from "@/api/openai";
import type { ProviderMode } from "@/api/provider";
import { SECTION_IDS } from "@/app/useNavigation";
import type { Account } from "@/features/account/useAccount";
import { getApiKey } from "@/lib/storage";
import { C } from "@/theme";

import { Toggle } from "../ui/atoms";
import { chip, field } from "../ui/styles";
import { SettingRow, SettingSection } from "./SettingRow";

interface Props {
  account: Account;
}

const input = { ...field, background: C.bg } as const;
const select = { ...field, background: C.bg, padding: "7px 10px" } as const;

/**
 * How the AI features are paid for: a free OpenAI-compatible provider, the
 * user's own Anthropic key, or (when the build offers it) the hosted account.
 */
export function AccessSettings({ account }: Props) {
  const [emailDraft, setEmailDraft] = useState("");
  const [code, setCode] = useState("");
  const { mode } = account;

  const modeOptions: ReadonlyArray<readonly [string, ProviderMode]> = [
    ["free provider", "compat"],
    ["my Claude key", "byok"],
    ...(account.available ? ([["hosted account", "hosted"]] as const) : []),
  ];

  return (
    <SettingSection
      id={SECTION_IDS.access}
      title="AI access"
      lede="The officer, the assistant, checkers and lookups need a model behind them. Everything else — capture, reviews, books, the decision journal — works without one."
    >
      <SettingRow
        label="Use"
        note={
          mode === "compat"
            ? "A free tier from Google, Groq or another provider, called straight from this browser with your own free key. Claude's web research is the one thing these can't do."
            : mode === "byok"
              ? "Your Anthropic key, sent straight from this browser. Best quality; pay-as-you-go."
              : "Sign in and the officer, assistant and voice are provided within a daily budget."
        }
      >
        <Toggle value={mode} options={modeOptions} onChange={account.setMode} />
      </SettingRow>

      {mode === "compat" && <CompatRows account={account} />}

      {mode === "byok" && (
        <SettingRow
          label="Anthropic API key"
          note={
            <>
              {account.keyPresent ? "A key is saved in this browser. " : ""}
              Create one at console.anthropic.com. It is stored only in this browser and sent only
              to Anthropic.
            </>
          }
        >
          <input
            id={SECTION_IDS.accessInput}
            type="password"
            defaultValue={getApiKey()}
            onBlur={(e) => account.saveKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                account.saveKey(e.currentTarget.value);
                e.currentTarget.blur();
              }
            }}
            placeholder="sk-ant-…"
            aria-label="Anthropic API key"
            autoComplete="off"
            style={{ ...input, width: 300, maxWidth: "100%" }}
          />
        </SettingRow>
      )}

      {mode === "hosted" &&
        (account.signedIn ? (
          <SettingRow label="Signed in as">
            <span style={{ fontSize: 13, color: C.ink }}>{account.email}</span>
            <button
              type="button"
              onClick={() => void account.signOut()}
              style={chip({ color: C.line, fg: C.inkSoft, padding: "6px 10px" })}
            >
              sign out
            </button>
          </SettingRow>
        ) : (
          <SettingRow
            label="Sign in"
            note={
              account.status === "sent" || account.status === "verifying"
                ? "Check your email. Open the link on this device, or paste the code from the email here."
                : "We email you a link — no password to remember."
            }
          >
            <input
              id={SECTION_IDS.accessInput}
              type="email"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void account.sendLink(emailDraft);
              }}
              placeholder="you@example.com"
              aria-label="Email address"
              autoComplete="email"
              style={{ ...input, minWidth: 200 }}
            />
            <button
              type="button"
              disabled={account.status === "sending" || !emailDraft.trim()}
              onClick={() => void account.sendLink(emailDraft)}
              style={chip({ color: C.ink, padding: "7px 12px" })}
            >
              {account.status === "sending" ? "sending…" : "send sign-in link"}
            </button>
            {(account.status === "sent" || account.status === "verifying") && (
              <>
                <input
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void account.verifyCode(emailDraft, code);
                  }}
                  placeholder="code"
                  aria-label="Sign-in code"
                  style={{ ...input, width: 96 }}
                />
                <button
                  type="button"
                  disabled={account.status === "verifying" || !code.trim()}
                  onClick={() => void account.verifyCode(emailDraft, code)}
                  style={chip({ color: C.ink, padding: "7px 12px" })}
                >
                  {account.status === "verifying" ? "checking…" : "verify"}
                </button>
              </>
            )}
            {account.error && (
              <div role="alert" style={{ fontSize: 12, color: C.rec, width: "100%" }}>
                {account.error}
              </div>
            )}
          </SettingRow>
        ))}
    </SettingSection>
  );
}

/** Provider preset, address, key and model for the free (OpenAI-compatible) route, plus a test. */
function CompatRows({ account }: { account: Account }) {
  const { compat, setCompat, compatTest, testCompat } = account;
  const preset = presetById(compat.preset);
  const custom = compat.preset === "custom";

  return (
    <>
      <SettingRow
        label="Provider"
        note={
          <>
            {preset?.note}{" "}
            {preset?.keyUrl && (
              <>
                Get a free key at{" "}
                <a href={preset.keyUrl} target="_blank" rel="noreferrer" style={{ color: C.link }}>
                  {preset.keyUrl.replace(/^https?:\/\//, "")}
                </a>
                .
              </>
            )}
          </>
        }
      >
        <select
          value={compat.preset}
          aria-label="Provider"
          onChange={(e) => {
            const next = presetById(e.target.value);
            if (!next) return;
            setCompat({
              preset: next.id,
              baseUrl: next.baseUrl || (next.id === "custom" ? compat.baseUrl : ""),
              model: next.model || (next.id === "custom" ? compat.model : ""),
            });
          }}
          style={select}
        >
          {COMPAT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </SettingRow>

      <SettingRow label="API key" note="Stored only in this browser and sent only to the provider.">
        <input
          id={SECTION_IDS.accessInput}
          type="password"
          defaultValue={compat.key}
          onBlur={(e) => setCompat({ key: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setCompat({ key: e.currentTarget.value });
              e.currentTarget.blur();
            }
          }}
          placeholder="paste your key"
          aria-label="Provider API key"
          autoComplete="off"
          style={{ ...input, width: 300, maxWidth: "100%" }}
        />
      </SettingRow>

      <SettingRow
        label="Model"
        note={
          custom
            ? "The endpoint's base address (ending in /v1 or similar) and the model id it expects."
            : "Change the model id if the provider retires this one."
        }
      >
        {custom && (
          <input
            defaultValue={compat.baseUrl}
            onBlur={(e) => setCompat({ baseUrl: e.target.value })}
            placeholder="https://…/v1"
            aria-label="Provider base URL"
            spellCheck={false}
            style={{ ...input, width: 300, maxWidth: "100%" }}
          />
        )}
        <input
          defaultValue={compat.model}
          key={compat.preset + compat.model}
          onBlur={(e) => setCompat({ model: e.target.value })}
          placeholder="model id"
          aria-label="Model id"
          spellCheck={false}
          style={{ ...input, width: 220 }}
        />
      </SettingRow>

      <SettingRow
        label="Check it works"
        note={
          compatTest.status === "ok"
            ? `Connected — the model replied "${compatTest.detail}".`
            : compatTest.status === "error"
              ? `Not yet: ${compatTest.detail}`
              : "Sends one tiny request so a wrong key or model shows up here rather than mid-debrief."
        }
      >
        <button
          type="button"
          disabled={!account.ready || compatTest.status === "testing"}
          onClick={() => void testCompat()}
          style={chip({
            color: compatTest.status === "ok" ? C.ok : C.ink,
            padding: "7px 12px",
          })}
        >
          {compatTest.status === "testing"
            ? "testing…"
            : compatTest.status === "ok"
              ? "✓ working"
              : "test connection"}
        </button>
      </SettingRow>
    </>
  );
}
