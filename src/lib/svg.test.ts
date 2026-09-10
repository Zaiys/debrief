// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { sanitizeSvg } from "./svg";

describe("sanitizeSvg", () => {
  it("keeps a clean diagram and normalises sizing", () => {
    const out = sanitizeSvg(
      '<svg viewBox="0 0 100 50"><rect x="1" y="1" width="10" height="10" fill="#17181A"/><text x="5" y="30">A</text></svg>',
    );
    expect(out).toContain("<rect");
    expect(out).toContain('width="100%"');
    expect(out).toContain('viewBox="0 0 100 50"');
  });

  it("strips scripts, foreignObject, images, event handlers and external hrefs", () => {
    const dirty =
      '<svg onload="alert(1)"><script>alert(1)</script><foreignObject><div>x</div></foreignObject><image href="https://evil/x.png"/><a href="javascript:alert(1)"><circle r="5" onclick="x()"/></a><use href="#ok"/></svg>';
    const out = sanitizeSvg(dirty);
    expect(out).not.toMatch(/script|foreignObject|<image|onload|onclick|javascript:|https:/i);
    expect(out).toContain("<circle");
    expect(out).toContain('href="#ok"');
  });

  it("rejects non-SVG and broken input", () => {
    expect(sanitizeSvg("<div>no</div>")).toBeNull();
    expect(sanitizeSvg("<svg><rect></svg>")).toBeNull();
    expect(sanitizeSvg(42)).toBeNull();
  });
});
