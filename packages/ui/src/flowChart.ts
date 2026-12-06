/** Arrow-only lines connect steps; they are never content boxes. */
export function parseFlowChartSteps(template: string) {
  const content = template.replace(/^\s*[↓⇓⇩⬇↧]+\s*$/gm, "\n\n").trim();
  if (!content) return [];
  const chunks = content.split(/\r?\n\s*\r?\n/).map(value => value.trim()).filter(Boolean);
  const blocks = chunks.length > 1 ? chunks : content.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  return blocks.map((block, index) => {
    const lines = block.split(/\r?\n/);
    const first = lines[0].trim();
    const titled = (first.startsWith("#") || first.endsWith(":")) && lines.length > 1;
    return {
      stepNo: index + 1,
      title: titled ? first.replace(/^#+\s*/, "").replace(/:$/, "") : undefined,
      body: titled ? lines.slice(1).join(" ") : block,
    };
  });
}

/** Older snapshots stored the complete A–G bank at the end of instructions. */
export function parseInlineFlowOptions(value?: string | null) {
  const instructions = value ?? "";
  const matches = [...instructions.matchAll(/(?:^|\s)([A-G])[.)]?\s+([\s\S]*?)(?=(?:\s+[A-G][.)]?\s+)|$)/g)];
  if (matches.map(match => match[1]).join("") !== "ABCDEFG" || matches.some(match => !match[2].trim())) {
    return { instructions, options: [] as Array<{ key: string; code: string; text: string }> };
  }
  return {
    instructions: instructions.slice(0, matches[0].index).trim(),
    options: matches.map(match => ({ key: `inline-flow-${match[1]}`, code: match[1], text: match[2].trim() })),
  };
}

export function flowChartOptionValue(options: ReadonlyArray<{ key: string; code?: string | null; text: string }>, value: string, useKeys = false) {
  const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  const target = normalize(value);
  if (!target) return null;
  const option = options.find(item => [item.key, item.code ?? "", item.text, `${item.code} ${item.text}`, `${item.code}. ${item.text}`].some(label => normalize(label) === target));
  return option ? useKeys ? option.key : option.code || option.key : null;
}
