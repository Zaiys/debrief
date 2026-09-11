import { describe, expect, it } from "vitest";

import { decodeStreamChunk, textFromCompletion, toOpenAIRequest } from "./openai";

describe("toOpenAIRequest", () => {
  it("moves the system prompt into the first message and drops Anthropic-only tools", () => {
    const req = toOpenAIRequest(
      {
        model: "claude-x",
        max_tokens: 300,
        system: "Only ask questions.",
        messages: [{ role: "user", content: "Explain hashing." }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      },
      "gemini-3.8-flash",
    );
    expect(req).toEqual({
      model: "gemini-3.8-flash",
      max_tokens: 300,
      messages: [
        { role: "system", content: "Only ask questions." },
        { role: "user", content: "Explain hashing." },
      ],
    });
    expect("tools" in req).toBe(false);
  });

  it("turns image blocks into data-URL parts and flattens text-only blocks", () => {
    const req = toOpenAIRequest(
      {
        model: "m",
        max_tokens: 10,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: "image/png", data: "AAA" } },
              { type: "text", text: "What is this?" },
            ],
          },
          {
            role: "assistant",
            content: [
              { type: "text", text: "A slide." },
              { type: "text", text: "About hashing." },
            ],
          },
        ],
      },
      "m",
      true,
    );
    expect(req.stream).toBe(true);
    expect(req.messages[0]).toEqual({
      role: "user",
      content: [
        { type: "image_url", image_url: { url: "data:image/png;base64,AAA" } },
        { type: "text", text: "What is this?" },
      ],
    });
    expect(req.messages[1]).toEqual({ role: "assistant", content: "A slide.\nAbout hashing." });
  });

  it("skips messages that held only tool blocks", () => {
    const req = toOpenAIRequest(
      {
        model: "m",
        max_tokens: 10,
        messages: [
          {
            role: "assistant",
            content: [{ type: "server_tool_use", id: "t1", name: "web_search" }],
          },
          { role: "user", content: "go on" },
        ],
      },
      "m",
    );
    expect(req.messages.map((m) => m.role)).toEqual(["user"]);
  });
});

describe("completion decoding", () => {
  it("reads the reply text and surfaces provider errors", () => {
    expect(textFromCompletion({ choices: [{ message: { content: "  OK " } }] })).toBe("OK");
    expect(textFromCompletion({ choices: [] })).toBe("");
    expect(() => textFromCompletion({ error: { message: "bad key" } })).toThrow("bad key");
  });

  it("decodes stream chunks, ignores [DONE] and noise, and reports the finish reason", () => {
    expect(decodeStreamChunk("[DONE]")).toBeNull();
    expect(decodeStreamChunk("not json")).toBeNull();
    expect(decodeStreamChunk('{"choices":[{"delta":{"content":"Hel"}}]}')).toEqual({
      text: "Hel",
      stop: "",
    });
    expect(decodeStreamChunk('{"choices":[{"delta":{},"finish_reason":"stop"}]}')).toEqual({
      text: "",
      stop: "stop",
    });
    expect(() => decodeStreamChunk('{"error":{"message":"quota"}}')).toThrow("quota");
  });
});
