import { describe, expect, it } from "vitest";

import { extractSay, parseJsonArray } from "./client";

describe("extractSay — streaming say-field decoder", () => {
  it("returns nothing until the say key opens", () => {
    expect(extractSay('{"do')).toEqual({ text: "", closed: false });
    expect(extractSay('{"say":')).toEqual({ text: "", closed: false });
  });

  it("decodes progressively and reports open/closed", () => {
    expect(extractSay('{"say":"Right, so')).toEqual({ text: "Right, so", closed: false });
    expect(extractSay('{"say":"Right, so. Done.","domain"')).toEqual({
      text: "Right, so. Done.",
      closed: true,
    });
  });

  it("handles JSON escapes, including ones split across chunks", () => {
    expect(extractSay('{"say":"He said \\"go\\".\\nNext')).toEqual({
      text: 'He said "go".\nNext',
      closed: false,
    });
    expect(extractSay('{"say":"tail\\')).toEqual({ text: "tail", closed: false }); // dangling backslash: wait
    expect(extractSay('{"say":"caf\\u00e9 ok"')).toEqual({ text: "café ok", closed: true });
    expect(extractSay('{"say":"caf\\u00e')).toEqual({ text: "caf", closed: false }); // partial \u: wait
  });

  it("ignores a later say-like key inside other fields", () => {
    expect(extractSay('{"say":"first","dump_text":"they say hi"}').text).toBe("first");
  });
});

describe("parseJsonArray — lenient array extraction", () => {
  it("strips fences and surrounding prose", () => {
    expect(parseJsonArray("Here you go:\n```json\n[1, 2]\n```")).toEqual([1, 2]);
  });
  it("returns null for anything that is not an array", () => {
    expect(parseJsonArray('{"a":1}')).toBeNull();
    expect(parseJsonArray("nothing")).toBeNull();
    expect(parseJsonArray("[broken")).toBeNull();
  });
});
