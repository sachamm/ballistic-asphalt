// SPDX-License-Identifier: GPL-3.0-only
// Pure +40% word-length pseudo-locale transformer for rendered-sheet audits.
// Preserves {placeholders}, HTML entities, comments, raw-text elements and
// HTML tags/attributes (including quoted '>' inside attribute values).

export const PSEUDO_EXPANSION = 0.4;

const PRIMARY_VOWELS = /[aeiouAEIOU]/;
const FALLBACK_VOWELS = /[yYÀ-ÖØ-öø-ÿ]/;
const TEXT_TOKEN = /(\{[^{}\s]+\}|&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);)|(\p{L}+)/gu;
const RAW_TEXT_TAGS = new Set(["script", "style"]);

function findMustacheEnd(source, start) {
  if (source.startsWith("{{!--", start)) {
    const close = source.indexOf("--}}", start + 5);
    return close < 0 ? source.length - 1 : close + 3;
  }
  if (source.startsWith("{{!", start)) {
    const close = source.indexOf("}}", start + 3);
    return close < 0 ? source.length - 1 : close + 1;
  }
  const triple = source.startsWith("{{{", start);
  const closeToken = triple ? "}}}" : "}}";
  let quote = "";
  for (let i = start + (triple ? 3 : 2); i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\" && i + 1 < source.length) { i++; continue; }
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (source.startsWith(closeToken, i)) {
      return i + closeToken.length - 1;
    }
  }
  return -1;
}

function findTagEnd(source, start) {
  let quote = "";
  for (let i = start + 1; i < source.length; i++) {
    if (source[i] === "{" && source[i + 1] === "{") {
      const mustacheEnd = findMustacheEnd(source, i);
      if (mustacheEnd >= 0) {
        i = mustacheEnd;
        continue;
      }
    }
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

function rawTagName(tag) {
  if (tag.startsWith("</") || tag.startsWith("<!") || /\/\s*>$/.test(tag)) return null;
  const match = /^<([A-Za-z][A-Za-z0-9-]*)(?=[\s/>])/.exec(tag);
  const name = match?.[1]?.toLowerCase() ?? null;
  return name && RAW_TEXT_TAGS.has(name) ? name : null;
}

/** Expand a single letter word by at least `factor` (default +40%). */
export function pseudoLocalizeWord(word, factor = PSEUDO_EXPANSION) {
  if (typeof word !== "string" || !word || !(factor > 0)) return word;
  const chars = [...word];
  const extra = Math.max(1, Math.ceil(chars.length * factor));
  let indices = [];
  for (let i = 0; i < chars.length; i++) if (PRIMARY_VOWELS.test(chars[i])) indices.push(i);
  if (!indices.length) {
    for (let i = 0; i < chars.length; i++) if (FALLBACK_VOWELS.test(chars[i])) indices.push(i);
  }
  if (!indices.length) return word + chars.at(-1).repeat(extra);
  const counts = new Array(indices.length).fill(0);
  for (let i = 0; i < extra; i++) counts[i % indices.length]++;
  let out = "";
  let slot = 0;
  for (let i = 0; i < chars.length; i++) {
    out += chars[i];
    if (slot < indices.length && indices[slot] === i) {
      out += chars[i].repeat(counts[slot]);
      slot++;
    }
  }
  return out;
}

function pseudoLocalizeTextSegment(segment, factor) {
  if (!segment) return "";
  return segment.replace(TEXT_TOKEN, (match, preserved, word) => preserved ? preserved : pseudoLocalizeWord(word, factor));
}

/** Transform plain text or HTML markup by lengthening visible words by +40%. */
export function pseudoLocalize(text, {factor = PSEUDO_EXPANSION} = {}) {
  if (typeof text !== "string" || !text || !(factor > 0)) return text;
  let out = "";
  let textStart = 0;
  let i = 0;
  const flush = end => {
    if (end > textStart) out += pseudoLocalizeTextSegment(text.slice(textStart, end), factor);
  };
  while (i < text.length) {
    if (text[i] === "{" && text[i + 1] === "{") {
      const end = findMustacheEnd(text, i);
      if (end >= 0) {
        flush(i);
        out += text.slice(i, end + 1);
        i = textStart = end + 1;
        continue;
      }
    }
    if (text[i] !== "<") { i++; continue; }
    if (text.startsWith("<!--", i)) {
      flush(i);
      const close = text.indexOf("-->", i + 4);
      const end = close < 0 ? text.length : close + 3;
      out += text.slice(i, end);
      i = textStart = end;
      continue;
    }
    if (text.startsWith("<![CDATA[", i)) {
      flush(i);
      const close = text.indexOf("]]>", i + 9);
      const end = close < 0 ? text.length : close + 3;
      out += text.slice(i, end);
      i = textStart = end;
      continue;
    }
    if (/^<(?:\/[A-Za-z]|![A-Za-z]|[A-Za-z])/.test(text.slice(i, i + 3))) {
      const end = findTagEnd(text, i);
      if (end >= 0) {
        flush(i);
        const tag = text.slice(i, end + 1);
        out += tag;
        i = textStart = end + 1;
        const rawName = rawTagName(tag);
        if (rawName) {
          const closeMatch = new RegExp(`</${rawName}\\s*>`, "i").exec(text.slice(i));
          const rawEnd = closeMatch ? i + closeMatch.index + closeMatch[0].length : text.length;
          out += text.slice(i, rawEnd);
          i = textStart = rawEnd;
        }
        continue;
      }
    }
    i++;
  }
  flush(text.length);
  return out;
}
