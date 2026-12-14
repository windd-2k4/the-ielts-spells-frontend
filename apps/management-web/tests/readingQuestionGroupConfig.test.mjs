import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultGapFillLayout,
  defaultWordLimit,
  gradePreviewAnswerCluster,
  isPreviewAnswerCorrect,
  normalizeGroupedQuestionCount,
  normalizeReadingAnswer,
  questionTypeUsesQuestionOptions,
  questionTypeUsesGapTemplate,
  questionTypeUsesSharedOptions,
  readingQuestionTypeDefinitions,
} from "../src/components/test-builder/readingQuestionGroupConfig.ts";

test("NOT GIVEN uses the server enum while legacy and displayed spellings still grade correctly", () => {
  for (const type of ["TRUE_FALSE_NOT_GIVEN", "YES_NO_NOT_GIVEN"]) {
    for (const value of ["NOT GIVEN", "not given", " NOT   GIVEN ", "NOT_GIVEN"]) {
      assert.equal(normalizeReadingAnswer(type, value), "NOT_GIVEN");
      const question = { typeFormat: type, options: [], correctAnswers: ["NOT_GIVEN"] };
      const group = { typeFormat: type };
      assert.equal(isPreviewAnswerCorrect(question, group, [value]), true);
      assert.equal(isPreviewAnswerCorrect({ ...question, correctAnswers: [value] }, group, ["NOT_GIVEN"]), true);
      assert.equal(isPreviewAnswerCorrect(question, group, ["NO"]), false);
      assert.equal(isPreviewAnswerCorrect(question, group, []), false);
    }
  }
  assert.equal(normalizeReadingAnswer("SUMMARY_COMPLETION", "not given"), "not given");
  assert.equal(normalizeReadingAnswer("TRUE_FALSE_NOT_GIVEN", "maybe"), "MAYBE");
});

test("numbered multiple-answer slots award unordered distinct selections and partial credit", () => {
  const cluster = [24, 25].map(number => ({
    id: `q${number}`, typeFormat: "MULTIPLE_ANSWERS",
    options: ["A", "D", "E"].map(label => ({ id: `q${number}-${label}`, label, text: label })),
    correctAnswers: [`q${number}-D`, `q${number}-E`],
  }));
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["q24-D"], q25: ["q24-E"] }), [true, true]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["q24-E"], q25: ["q24-D"] }), [true, true]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["q24-D"], q25: ["q24-A"] }), [true, false]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["q24-D"], q25: ["q24-D"] }), [true, false]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["q24-D"] }), [true, false]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, { q24: ["unknown-D"], q25: ["foreign-E"] }), [false, false]);
  assert.deepEqual(gradePreviewAnswerCluster(cluster, {}), [false, false]);
});

test("Summary preview grades the Foundation letter answers against their own bank IDs", () => {
  const words = ["fast", "isolated", "emotional", "worrying", "many", "hard", "combined", "thorough"];
  const sharedOptions = words.map((text, index) => ({ id: `foundation-option-${index}`, code: String.fromCharCode(65 + index), text }));
  const group = { typeFormat: "SUMMARY_COMPLETION", answerSource: "OPTION_BANK", sharedOptions };
  for (const code of ["D", "H", "F", "B", "C"]) {
    const option = sharedOptions.find(option => option.code === code);
    const question = { typeFormat: "SUMMARY_COMPLETION", options: [], correctAnswers: [option.id] };
    for (const answer of [code, ` ${code.toLowerCase()} `, option.id]) {
      assert.equal(isPreviewAnswerCorrect(question, group, [answer]), true, `${code}: ${answer}`);
    }
    for (const answer of ["A", "unknown-id", "foreign-bank-D", ""]) {
      assert.equal(isPreviewAnswerCorrect(question, group, [answer]), false, `${code}: reject ${answer}`);
    }
    assert.equal(isPreviewAnswerCorrect(question, group, []), false);
    assert.equal(isPreviewAnswerCorrect({ ...question, correctAnswers: [code] }, group, [option.id]), true);
  }
});

test("preview retains text alternatives, local choice banks and exact multiple-answer sets", () => {
  const text = { typeFormat: "FILL_IN_BLANK", options: [], correctAnswers: ["two weeks"], acceptableAnswers: ["2 weeks"] };
  const group = { typeFormat: "FILL_IN_BLANK", answerSource: "PASSAGE", sharedOptions: [{ id: "foreign", code: "2 weeks", text: "unrelated" }] };
  assert.equal(isPreviewAnswerCorrect(text, group, ["  TWO   weeks  "]), true);
  assert.equal(isPreviewAnswerCorrect(text, group, ["2 weeks"]), true);
  assert.equal(isPreviewAnswerCorrect(text, group, ["foreign"]), false);
  const options = [{ id: "local-D", label: "D", text: "depression" }, { id: "local-E", label: "E", text: "mental state" }];
  const multiple = { typeFormat: "MULTIPLE_ANSWERS", options, correctAnswers: ["local-D", "local-E"] };
  assert.equal(isPreviewAnswerCorrect(multiple, group, ["E", "D"]), true);
  assert.equal(isPreviewAnswerCorrect(multiple, group, ["local-E", "local-D"]), true);
  for (const response of [["D"], ["D", "D"], ["D", "foreign-E"], ["D", "E", "A"]]) {
    assert.equal(isPreviewAnswerCorrect(multiple, group, response), false);
  }
  const matching = { typeFormat: "MATCHING_HEADINGS", options: [], correctAnswers: ["heading-v"] };
  assert.equal(isPreviewAnswerCorrect(matching, { typeFormat: "MATCHING_HEADINGS", sharedOptions: [{ id: "heading-v", code: "v", text: "Sleep" }] }, ["V"]), true);
  const map = { typeFormat: "DIAGRAM_LABELING", options: [], correctAnswers: ["map-B"] };
  assert.equal(isPreviewAnswerCorrect(map, { typeFormat: "DIAGRAM_LABELING", sharedOptions: [{ id: "map-B", code: "B", text: "Location B" }] }, ["b"]), true);
});

test("completion editors stay available for passage and option-bank answers", () => {
  for (const type of [
    "FILL_IN_BLANK",
    "SENTENCE_COMPLETION",
    "SUMMARY_COMPLETION",
    "NOTE_COMPLETION",
    "TABLE_COMPLETION",
    "FLOW_CHART_COMPLETION",
  ]) {
    assert.equal(questionTypeUsesGapTemplate(type, "PASSAGE"), true);
  }
  assert.equal(questionTypeUsesGapTemplate("SUMMARY_COMPLETION", "OPTION_BANK"), true);
  assert.equal(questionTypeUsesGapTemplate("MULTIPLE_CHOICE", "PASSAGE"), false);
});

test("multiple-answer groups always contain complete question-number blocks", () => {
  assert.equal(normalizeGroupedQuestionCount("MULTIPLE_ANSWERS", 1, 2), 2);
  assert.equal(normalizeGroupedQuestionCount("MULTIPLE_ANSWERS", 5, 2), 6);
  assert.equal(normalizeGroupedQuestionCount("MULTIPLE_ANSWERS", 20, 3), 18);
  assert.equal(normalizeGroupedQuestionCount("MULTIPLE_CHOICE", 5, 2), 5);
});

test("completion layouts select the expected editor", () => {
  assert.equal(defaultGapFillLayout("TABLE_COMPLETION"), "TABLE");
  assert.equal(defaultGapFillLayout("NOTE_COMPLETION"), "LIST");
  assert.equal(defaultGapFillLayout("SUMMARY_COMPLETION"), "PARAGRAPH");
});

test("every Reading question type has a usable authoring definition", () => {
  assert.equal(readingQuestionTypeDefinitions.length, 16);
  for (const definition of readingQuestionTypeDefinitions) {
    assert.ok(definition.label.trim(), `${definition.type} needs a label`);
    assert.ok(definition.defaultInstructions.trim(), `${definition.type} needs default instructions`);
    if (definition.usesWordLimit) assert.ok(defaultWordLimit(definition.type));
  }
  assert.equal(questionTypeUsesQuestionOptions("MULTIPLE_CHOICE"), true);
  assert.equal(questionTypeUsesQuestionOptions("MULTIPLE_ANSWERS"), true);
  assert.equal(questionTypeUsesSharedOptions("MATCHING_HEADINGS", "PASSAGE"), true);
  assert.equal(questionTypeUsesSharedOptions("SUMMARY_COMPLETION", "OPTION_BANK"), true);
  assert.equal(questionTypeUsesSharedOptions("SUMMARY_COMPLETION", "PASSAGE"), false);
});
