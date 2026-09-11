import { useState } from "react";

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

/**
 * How the AI features are paid for: the hosted account (sign in by email) or
 * the user's own Anthropic key. Builds without hosted mode show only the key.
 */
export function AccessSettings({ account }: Props) {
  const [emailDraft, setEmailDraft] = useState("");
  const [code, setCode] = useState("");
  const hosted = account.available && account.mode === "hosted";

  return (
    <SettingSection
      id={SECTION_IDS.access}
      title="AI access"
      lede="The officer, the assistant, checkers and lookups run on Claude. Everything else — capture, reviews, books, the decision journal — works without it."
    >
      {account.available && (
        <SettingRow
          label="Use"
          note="Hosted: sign in and the officer, assistant and voice are provided within a daily budget. Own key: your Anthropic key, sent straight from this browser."
        >
          <Toggle
            value={account.mode}
            options={[
              ["hosted account", "hosted"],
              ["my own key", "byok"],
            ]}
            onChange={account.setMode}
          />
        </SettingRow>
      )}

      {hosted ? (
        account.signedIn ? (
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
        )
      ) : (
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
    </SettingSection>
  );
}
