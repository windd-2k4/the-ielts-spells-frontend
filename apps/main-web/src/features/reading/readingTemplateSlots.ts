import type { ReadingQuestion, ReadingQuestionGroup } from "@ielts/contracts";

export function templateUsesRelativeQuestionSlots(group: ReadingQuestionGroup, template: string) {
  const slots = Array.from(template.matchAll(/\[\[(\d+)\]\]/g), (match) => Number(match[1]));
  if (slots.length === 0) return false;

  const questionNumbers = new Set(group.questions.map((question) => question.number));
  const allAbsolute = slots.every((slot) => questionNumbers.has(slot));
  const allRelative = slots.every((slot) => slot >= 1 && slot <= group.questions.length);
  return allRelative && !allAbsolute;
}

export function resolveTemplateQuestion(
  group: ReadingQuestionGroup,
  questionByNumber: Map<number, ReadingQuestion>,
  questionNo: number,
  useRelativeSlots: boolean,
) {
  return useRelativeSlots
    ? group.questions[questionNo - 1]
    : questionByNumber.get(questionNo) ?? group.questions[questionNo - 1];
}
