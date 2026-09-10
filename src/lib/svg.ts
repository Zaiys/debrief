/**
 * SVG sanitiser for model-drawn diagrams.
 *
 * Defence in depth: the output is also rendered through an <img>, where
 * scripts and external loads are inert. Tag names are compared lower-cased
 * because XML preserves camelCase (foreignObject, animateTransform, …).
 */

const BANNED_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "embed",
  "object",
  "image",
  "video",
  "audio",
  "animate",
  "set",
  "animatetransform",
  "animatemotion",
  "link",
  "meta",
  "base",
]);

const DANGEROUS_CSS = /@import|url\s*\(|expression\s*\(/i;
const DANGEROUS_STYLE_ATTR = /url\s*\(|expression\s*\(|javascript:/i;

export const sanitizeSvg = (input: unknown): string | null => {
  if (typeof input !== "string" || !/<svg[\s>]/i.test(input)) return null;

  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(input.trim(), "image/svg+xml");
  } catch {
    return null;
  }

  const root = doc.documentElement;
  if (
    !root ||
    root.nodeName.toLowerCase() !== "svg" ||
    doc.getElementsByTagName("parsererror").length
  ) {
    return null;
  }

  const walk = (el: Element) => {
    [...el.children].forEach((child) => {
      const tag = child.nodeName.toLowerCase();
      if (BANNED_TAGS.has(tag)) {
        child.remove();
        return;
      }
      if (tag === "style" && DANGEROUS_CSS.test(child.textContent ?? "")) {
        child.remove();
        return;
      }
      [...child.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = attr.value.trim();
        if (name.startsWith("on")) child.removeAttribute(attr.name);
        else if ((name === "href" || name === "xlink:href") && !value.startsWith("#")) {
          child.removeAttribute(attr.name);
        } else if (name === "style" && DANGEROUS_STYLE_ATTR.test(value)) {
          child.removeAttribute(attr.name);
        }
      });
      walk(child);
    });
  };

  [...root.attributes].forEach((attr) => {
    const name = attr.name.toLowerCase();
    if (name.startsWith("on") || name === "href" || name === "xlink:href") {
      root.removeAttribute(attr.name);
    }
  });
  walk(root);

  root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", "0 0 640 400");
  root.removeAttribute("width");
  root.removeAttribute("height");
  root.setAttribute("width", "100%");

  return new XMLSerializer().serializeToString(root);
};

export const svgToDataUrl = (svg: string): string =>
  "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
