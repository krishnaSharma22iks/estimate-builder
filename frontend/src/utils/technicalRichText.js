const ALLOWED_TAGS = new Set([
  "A",
  "B",
  "BR",
  "DIV",
  "EM",
  "FONT",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "I",
  "IMG",
  "LI",
  "OL",
  "P",
  "SPAN",
  "STRONG",
  "TABLE",
  "TBODY",
  "TD",
  "TH",
  "THEAD",
  "TR",
  "U",
  "UL",
]);

const BLOCK_TAGS = new Set([
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "LI",
  "P",
]);

const isSafeUrl = (value, allowImageData = false) => {
  try {
    const url = new URL(value, window.location.href);
    return (
      (allowImageData
        ? ["http:", "https:"].includes(url.protocol)
        : ["http:", "https:", "mailto:"].includes(url.protocol)) ||
      (allowImageData &&
        url.protocol === "data:" &&
        /^data:image\//i.test(value))
    );
  } catch {
    return false;
  }
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const plainTextToHtml = (value) => {
  const lines = String(value || "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const paragraphs = [];
  let current = [];

  const flushParagraph = () => {
    if (current.length) {
      paragraphs.push(`<p>${current.join("<br>")}</p>`);
      current = [];
    }
  };

  for (const line of lines) {
    if (!line.trim()) {
      flushParagraph();
    } else {
      current.push(escapeHtml(line));
    }
  }

  flushParagraph();
  return paragraphs.join("");
};

export const normalizeRichTextPaste = (html, plainText = "") => {
  if (!html?.trim()) {
    return plainTextToHtml(plainText);
  }

  const parsed = new DOMParser().parseFromString(html, "text/html");

  const cleanNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return parsed.createTextNode(node.textContent || "");
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const tag = node.tagName;
    if (["SCRIPT", "STYLE", "META", "LINK", "IFRAME", "OBJECT"].includes(tag)) {
      return null;
    }

    const children = [...node.childNodes]
      .map(cleanNode)
      .filter(Boolean);

    if (!ALLOWED_TAGS.has(tag)) {
      const fragment = parsed.createDocumentFragment();
      children.forEach((child) => fragment.append(child));
      return fragment;
    }

    const cleanElement = parsed.createElement(tag.toLowerCase());
    if (tag === "A") {
      const href = node.getAttribute("href");
      if (href && isSafeUrl(href)) {
        cleanElement.setAttribute("href", href);
      }
    } else if (tag === "IMG") {
      const src = node.getAttribute("src");
      if (src && isSafeUrl(src, true)) {
        cleanElement.setAttribute("src", src);
      }
      const alt = node.getAttribute("alt");
      if (alt) cleanElement.setAttribute("alt", alt);
    } else if (tag === "FONT") {
      const color = node.getAttribute("color");
      if (color) cleanElement.setAttribute("color", color);
      const face = node.getAttribute("face");
      if (face) cleanElement.setAttribute("face", face);
      const size = node.getAttribute("size");
      if (size) cleanElement.setAttribute("size", size);
    } else if (tag === "SPAN") {
      if (node.style.color) {
        cleanElement.style.color = node.style.color;
      }
      if (node.style.fontFamily) {
        cleanElement.style.fontFamily = node.style.fontFamily;
      }
      if (node.style.fontWeight) {
        cleanElement.style.fontWeight = node.style.fontWeight;
      }
      if (node.style.fontStyle) {
        cleanElement.style.fontStyle = node.style.fontStyle;
      }
      if (node.style.textDecoration) {
        cleanElement.style.textDecoration = node.style.textDecoration;
      }
    } else if (BLOCK_TAGS.has(tag)) {
      const alignment = node.style.textAlign.toLowerCase();
      if (["left", "center", "right", "justify"].includes(alignment)) {
        cleanElement.style.textAlign = alignment;
      }
      if (node.style.color) {
        cleanElement.style.color = node.style.color;
      }
      if (node.style.fontFamily) {
        cleanElement.style.fontFamily = node.style.fontFamily;
      }
    } else if (tag === "TD" || tag === "TH") {
      for (const attribute of ["colspan", "rowspan"]) {
        const value = node.getAttribute(attribute);
        if (value && /^\d+$/.test(value)) {
          cleanElement.setAttribute(attribute, value);
        }
      }
    } else if (tag === "OL") {
      const start = node.getAttribute("start");
      if (start && /^\d+$/.test(start)) {
        cleanElement.setAttribute("start", start);
      }
    }

    children.forEach((child) => cleanElement.append(child));
    return cleanElement;
  };

  const fragment = parsed.createDocumentFragment();
  [...parsed.body.childNodes]
    .map(cleanNode)
    .filter(Boolean)
    .forEach((node) => fragment.append(node));

  const removeEmptyBlocksAndRepeatedBreaks = (parent) => {
    let previousWasBreak = false;
    for (const child of [...parent.childNodes]) {
      if (child.nodeType !== Node.ELEMENT_NODE) {
        if (child.textContent?.trim()) previousWasBreak = false;
        continue;
      }

      if (child.tagName === "BR") {
        if (previousWasBreak) child.remove();
        else previousWasBreak = true;
        continue;
      }

      removeEmptyBlocksAndRepeatedBreaks(child);
      const hasContent =
        Boolean(child.textContent?.trim()) ||
        Boolean(child.querySelector("img, table"));

      if (BLOCK_TAGS.has(child.tagName) && !hasContent) {
        child.remove();
      } else {
        previousWasBreak = false;
      }
    }
  };

  removeEmptyBlocksAndRepeatedBreaks(fragment);
  const normalizedHtml = [...fragment.childNodes]
    .map((node) => {
      const wrapper = parsed.createElement("div");
      wrapper.append(node.cloneNode(true));
      return wrapper.innerHTML;
    })
    .join("");

  return normalizedHtml.trim() || plainTextToHtml(plainText);
};
