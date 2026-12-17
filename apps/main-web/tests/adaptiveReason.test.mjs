import assert from "node:assert/strict";
import { adaptiveReasonText, adaptiveSelectionLabels } from "../../../packages/contracts/src/adaptive-reason.ts";
const r={componentCode:"a",componentName:"Điền từ",mastery:.9,evidenceSupportScore:.1,evidenceSupportLevel:"LOW",evidenceCount:2,assessmentStatus:"PROVISIONAL",daysSincePractice:3,reviewReason:null,weakness:0,impactWeight:1,reviewBonus:0,priorityScore:.25,policyVersion:"priority-v1",masteryVersion:"weighted-average-v2",skippedContent:[],teacherReason:null};
assert.match(adaptiveReasonText({reasonDetails:r}),/sơ bộ từ 2 câu/);
assert.match(adaptiveReasonText({reasonDetails:r}),/chắc chắn thấp/);
assert.doesNotMatch(adaptiveReasonText({reasonDetails:r}),/0.1|90%|Đạt ngưỡng/);
assert.match(adaptiveReasonText({reasonDetails:{...r,reviewReason:"REACHED_THRESHOLD_SPACED_REVIEW",assessmentStatus:"ASSESSED",skippedContent:[{componentCode:"b",contentMappingId:null,code:"NO_CONTENT"}]}}),/Ôn lại kiến thức đã đạt/);
assert.match(adaptiveSelectionLabels.NO_CONTENT,/Chưa có nhóm câu/);
assert.equal(adaptiveReasonText({reason:"Legacy"}),"Legacy");
