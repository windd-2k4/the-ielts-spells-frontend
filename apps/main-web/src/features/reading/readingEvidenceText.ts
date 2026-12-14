// Match typographic differences without changing the transcript shown to the learner.
export function normalizeEvidenceText(value: string) {
  return value.replace(/[\u00AD\u200B\u200C\u200D\u2060\uFEFF]/g, "")
    .replace(/\p{P}/gu, "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

/** Refine a broad imported quote only with editorial citations that match it. */
export function citedEvidenceExcerpts(source: string, explanation: string): string[] {
  const cited = explanation.split(/Giải thích\s*:/i)[0];
  const mapped = normalizedTextWithOffsets(source);
  const excerpts: string[] = [];
  for (const match of cited.matchAll(/[“"]([^”"\n]+)[”"]/g)) {
    const chunks = match[1].split(/\.{3}|…/).map(normalizeEvidenceText).filter(Boolean);
    if (!chunks.length || chunks.join(" ").length < 20 || chunks.join(" ").split(" ").length < 4) continue;
    let start = -1, end = 0, valid = true;
    for (const chunk of chunks) {
      const found = mapped.normalized.indexOf(chunk, end);
      if (found < 0) { valid = false; break; }
      if (start < 0) start = found;
      end = found + chunk.length;
    }
    if (!valid || start < 0) continue;
    const excerpt = source.slice(mapped.starts[start], mapped.ends[end - 1]);
    if (!excerpts.includes(excerpt)) excerpts.push(excerpt);
  }
  return excerpts;
}

export function normalizedTextWithOffsets(value: string) {
  let normalized = "";
  const starts: number[] = [], ends: number[] = [];
  let whitespaceOpen = false;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (/^[\u00AD\u200B\u200C\u200D\u2060\uFEFF]$/.test(char)) continue;
    if (/\p{P}/u.test(char)) {
      if (ends.length) ends[ends.length - 1] = index + 1;
      continue;
    }
    if (/\s/u.test(char)) {
      if (normalized && !whitespaceOpen) {
        normalized += " "; starts.push(index); ends.push(index + 1); whitespaceOpen = true;
      } else if (whitespaceOpen && ends.length) ends[ends.length - 1] = index + 1;
      continue;
    }
    normalized += char.toLocaleLowerCase(); starts.push(index); ends.push(index + 1); whitespaceOpen = false;
  }
  if (normalized.endsWith(" ")) { normalized = normalized.slice(0, -1); starts.pop(); ends.pop(); }
  return { normalized, starts, ends };
}

/** Virtual separators preserve textContent offsets across separate transcript turns. */
export function joinEvidenceText(segments: Array<{ text: string; startsBlock: boolean }>) {
  let text = "", rawOffset = 0;
  const offsets: number[] = [];
  for (const segment of segments) {
    if (text && (segment.startsBlock || text.endsWith(":")) && !/\s$/.test(text) && !/^\s/.test(segment.text)) {
      text += " "; offsets.push(rawOffset);
    }
    for (let i = 0; i < segment.text.length; i++) { text += segment.text[i]; offsets.push(rawOffset++); }
  }
  return { text, offsets };
}
