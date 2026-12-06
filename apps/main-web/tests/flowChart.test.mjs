import test from "node:test";
import assert from "node:assert/strict";
import { parseFlowChartSteps, parseInlineFlowOptions, flowChartOptionValue } from "../../../packages/ui/src/flowChart.ts";

test("Baytown chart has six content steps and five gaps, never arrow-only boxes", () => {
  const steps = parseFlowChartSteps("Buy the Baytown Gazette and check [[1]]\n↓\nCut out and complete the form\n↓\nChoose [[2]]\n↓\nPut [[3]] on the back\n↓\nAdd [[4]] on a separate sheet\n↓\nSecure [[5]] and submit your entry");
  assert.equal(steps.length, 6);
  assert.equal(steps.flatMap(step => [...step.body.matchAll(/\[\[\d+\]\]/g)]).length, 5);
  assert.equal(steps[1].body, "Cut out and complete the form");
  assert.ok(steps.every(step => !step.body.includes("↓")));
});

test("flow charts retain authored titles, multiline blocks and meaningful arrow text", () => {
  assert.deepEqual(parseFlowChartSteps("# Preparation\nCollect samples\n\n# Analysis\nRecord results"), [
    { stepNo: 1, title: "Preparation", body: "Collect samples" },
    { stepNo: 2, title: "Analysis", body: "Record results" },
  ]);
  assert.equal(parseFlowChartSteps("Follow the ↓ symbol to the exit")[0].body, "Follow the ↓ symbol to the exit");
  assert.deepEqual(parseFlowChartSteps("\n↓\n"), []);
});

test("legacy inline A–G bank is separated without inventing or dropping options", () => {
 const instructions="Choose FIVE correct letters, A–G, next to questions 16–20.";
 const parsed=parseInlineFlowOptions(instructions+" A a short paragraph B a picture C the answers D the competition rules E the papers F a title G your prize");
 assert.equal(parsed.instructions,instructions);
 assert.equal(parsed.options.length,7);
 assert.equal(parsed.options[3].text,"the competition rules");
 assert.equal(parseInlineFlowOptions("Choose A or B.").options.length,0);
});

test("flow choices persist letters, normalize old dragged labels and retain explicit option IDs", () => {
  const options = [{ key: "option-b", code: "B", text: "a picture" }];
  for (const value of ["option-b", "B", " b ", "B a picture", "B. a picture", "a picture"]) {
    assert.equal(flowChartOptionValue(options, value), "B");
  }
  assert.equal(flowChartOptionValue(options, "B", true), "option-b");
  assert.equal(flowChartOptionValue(options, "unknown text"), null);
  assert.equal(flowChartOptionValue(options, ""), null);
});
