// Match typographic differences without changing the transcript shown to the learner.
export function normalizeEvidenceText(value: string) {
  return value.replace(/[\u00AD\u200B\u200C\u200D\u2060\uFEFF]/g, "")
    .replace(/\p{P}/gu, "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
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
