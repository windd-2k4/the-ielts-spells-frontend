const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

/** Offsets refer to the original text, before whitespace is normalized. */
export function vocabularyExample(text: string, start: number, end: number): string {
  if (start < 0 || end <= start || end > text.length) return "";
  const segments: Array<{ index: number; segment: string }> = [];
  // A line break inside an HTML paragraph is spacing, not a sentence boundary.
  // Replace one character at a time so selection offsets remain unchanged.
  for (const segment of sentences.segment(text.replace(/\s/g, " "))) {
    const previous = segments.at(-1);
    // ICU may treat an English title as a sentence ending before a surname.
    if (previous && /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St)\.\s*$/u.test(previous.segment)) {
      previous.segment += segment.segment;
    } else {
      segments.push({ index: segment.index, segment: segment.segment });
    }
  }
  const matching = segments.filter(segment =>
    segment.index < end && segment.index + segment.segment.length > start);
  const example = matching.map(segment => segment.segment).join("").replace(/\s+/g, " ").trim();
  // The save form accepts 2,000 characters. Leave an overlong sentence for the
  // student to enter instead of silently turning it into an incomplete example.
  return example.length <= 2000 ? example : "";
}

export function vocabularyExampleFromRange(root: HTMLElement, range: Range): string {
  const ancestor = range.commonAncestorContainer;
  const element = ancestor.nodeType === Node.ELEMENT_NODE ? ancestor as Element : ancestor.parentElement;
  const block = element?.closest("p,li,td,th,blockquote,figcaption,h1,h2,h3,h4,h5,h6");
  const scope = block && root.contains(block) ? block : root;
  const before = range.cloneRange();
  before.selectNodeContents(scope);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return vocabularyExample(scope.textContent ?? "", start, start + range.toString().length);
}

/** Resolve saved highlights against the full current text, not their short anchors. */
export function vocabularyExampleAtOffsets(root: HTMLElement | null, start: number, end: number): string {
  if (!root || start < 0 || end <= start) return "";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  let foundStart = false;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const next = offset + (node.textContent?.length ?? 0);
    if (!foundStart && start >= offset && start < next) {
      range.setStart(node, start - offset);
      foundStart = true;
    }
    if (foundStart && end <= next) {
      range.setEnd(node, end - offset);
      return vocabularyExampleFromRange(root, range);
    }
    offset = next;
  }
  return "";
}
