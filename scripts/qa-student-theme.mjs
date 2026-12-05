// Defaults to named browser fixtures. JOURNEY_QA_REAL=true forwards to the disposable Spring/PG harness.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = await import(
  pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
);
const real = process.env.JOURNEY_QA_REAL === "true";
const output = `D:/KLTN/artifacts/student-theme`;
await mkdir(output, { recursive: true });
const ready = real
  ? JSON.parse(
      await readFile("D:/KLTN/artifacts/adaptive-studio/ready.json", "utf8"),
    )
  : { learnerId: "00000000-0000-4000-8000-000000000001" };
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let supabaseUrl;
for (const file of [
  "apps/main-web/.env.local",
  "apps/management-web/.env.local",
]) {
  try {
    supabaseUrl ||= (await readFile(file, "utf8")).match(
      /^(?:NEXT_PUBLIC|VITE)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m,
    )?.[1];
  } catch {}
}
assert(supabaseUrl);
const storageKey = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const components = [
  ["reading.main-idea", "Xác định ý chính"],
  ["reading.multiple", "Chọn nhiều đáp án"],
  ["reading.detail", "Tìm vị trí thông tin"],
  ["reading.diagram", "Điền nhãn sơ đồ"],
  ["reading.tfng", "Đúng / Sai / Không có thông tin"],
  ["reading.unknown", "Nhận diện quan điểm tác giả"],
].map(([code, name]) => ({
  code,
  name,
  description: `Theo dõi ${name.toLowerCase()} từ bằng chứng Reading.`,
  skill: "READING",
  active: true,
}));
const states = components
  .slice(0, 5)
  .map((c, i) => ({
    componentCode: c.code,
    componentName: c.name,
    skill: "READING",
    masteryProbability: [0.68, 0.32, 0.4, 0.52, 0.83][i],
    confidence: 0.4,
    evidenceCount: 4,
    correctCount: 2,
    modelVersion: "weighted-average-v1",
    lastEvidenceAt: "2026-12-04T07:00:00Z",
  }));
const recommendation = {
  id: id(2),
  componentCode: components[1].code,
  title: "Luyện chọn nhiều đáp án",
  reason:
    "Kiến thức này có mức thành thạo thấp nhất dưới ngưỡng trong bằng chứng đã lưu.",
  status: "ACTIVE",
  sourceAttemptId: id(3),
  modelVersion: "weighted-average-v1",
  createdAt: "2026-12-04T07:00:00Z",
  href: "/student/practice?skill=READING",
  decisionSource: "AUTOMATIC",
  acceptedAt: null,
  practiceAttemptId: null,
  completedAt: null,
  masteryBefore: null,
  masteryAfter: null,
};
const complete = {
  ...recommendation,
  id: id(7),
  componentCode: components[0].code,
  componentName: components[0].name,
  title: "Luyện xác định ý chính",
  status: "COMPLETED",
  practiceAttemptId: id(8),
  completedAt: "2026-12-04T06:00:00Z",
  masteryBefore: 0.4,
  masteryAfter: 0.68,
  masteryAtDecision: 0.4,
  confidenceAtDecision: 0.2,
};
const fixture = {
  profile: {
    enabled: true,
    learnerId: ready.learnerId,
    knowledgeStates: states,
    recommendations: [recommendation, complete],
    recentMistakes: [
      {
        attemptId: id(3),
        testTitle: "Reading · QA fixture",
        questionKey: "q1",
        questionType: "MULTIPLE_ANSWERS",
        submittedAt: "2026-12-04T07:00:00Z",
      },
    ],
  },
  nextPractice: {
    ...recommendation,
    componentName: components[1].name,
    masteryProbability: 0.32,
    confidence: 0.4,
    evidenceCount: 4,
    durationMinutes: 15,
    difficulty: "MEDIUM",
  },
  graph: {
    components,
    relations: [
      {
        prerequisiteCode: components[0].code,
        targetCode: components[2].code,
        relationType: "SUPPORTS",
      },
    ],
    threshold: 0.75,
    modelVersion: "weighted-average-v1",
  },
};
const page = (content) => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: content.length ? 1 : 0,
  first: true,
  last: true,
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [],
  failures = [],
  captures = [],
  checks = [];
async function context(width = 1366, height = 768, theme = "light") {
  const ctx = await browser.newContext({
    viewport: { width, height },
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  const now = Math.floor(Date.now() / 1000),
    token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: ready.learnerId, exp: now + 3600, user_roles: ["student"] })).toString("base64url")}.qa-only`;
  await ctx.addInitScript(
    ({ storageKey, token, now, learnerId, theme }) => {
      localStorage.setItem("theme", theme);
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          access_token: token,
          refresh_token: "qa-only",
          token_type: "bearer",
          expires_at: now + 3600,
          expires_in: 3600,
          user: {
            id: learnerId,
            email: "journey@example.test",
            app_metadata: { provider: "email" },
            user_metadata: {},
            aud: "authenticated",
            role: "authenticated",
          },
        }),
      );
    },
    { storageKey, token, now, learnerId: ready.learnerId, theme },
  );
  const state = {
    error: false,
    empty: false,
    disabled: false,
    hidden: false,
    startError: false,
  };
  await ctx.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    if (real) {
      const response = await route.fetch({
        url: `http://localhost:${ready.port}${path}${url.search}`,
        headers: {
          ...route.request().headers(),
          authorization: "Bearer studio-qa-student",
        },
      });
      if (response.status() >= 500)
        failures.push({ path, status: response.status() });
      return route.fulfill({ response });
    }
    if (path.includes("/adaptive-learning")) {
      if (state.error)
        return route.fulfill({
          status: 503,
          json: { message: "Không tải được hành trình. Vui lòng thử lại." },
        });
      if (path.endsWith("/journey/refresh")) {
        const value = structuredClone(fixture);
        value.profile.enabled = !state.disabled;
        if (state.empty) {
          value.profile.knowledgeStates = [];
          value.profile.recentMistakes = [];
          value.profile.recommendations = [];
          value.nextPractice = null;
        }
        return route.fulfill({ json: value });
      }
      if (path.endsWith("/mistakes/review"))
        return route.fulfill({
          json: state.hidden
            ? {
                attemptId: id(3),
                questionKey: "q1",
                questionNo: 0,
                prompt: "",
                answer: {},
                correctAnswers: [],
                explanation: null,
                reasoningSteps: [],
                resultVisible: false,
              }
            : {
                attemptId: id(3),
                questionKey: "q1",
                questionNo: 1,
                prompt: "Which TWO features are mentioned in the passage?",
                answer: { values: ["A", "D"] },
                correctAnswers: ["A", "C"],
                explanation: "The passage mentions A and C. D is not stated.",
                reasoningSteps: [],
                resultVisible: true,
              },
        });
      if (path.endsWith("/mistakes/items"))
        return route.fulfill({
          json: page([
            {
              attemptId: id(3),
              questionKey: "q1",
              questionType: "MULTIPLE_ANSWERS",
              componentCode: components[1].code,
              componentName: components[1].name,
              testTitle: "Reading · QA fixture",
              submittedAt: "2026-12-04T07:00:00Z",
            },
          ]),
        });
      if (path.endsWith("/mistakes"))
        return route.fulfill({
          json: page([
            {
              key: components[1].code,
              label: components[1].name,
              mistakeCount: 1,
              latestAt: "2026-12-04T07:00:00Z",
            },
          ]),
        });
      if (path.endsWith("/decisions"))
        return route.fulfill({
          json: page([
            {
              ...recommendation,
              componentName: components[1].name,
              masteryAtDecision: 0.32,
              confidenceAtDecision: 0.4,
            },
            complete,
          ]),
        });
      if (path.endsWith("/start"))
        return route.fulfill({
          status: 409,
          json: { message: "Chưa có đề Reading phù hợp để luyện." },
        });
    }
    if (path.endsWith("/portal/overview"))
      return route.fulfill({
        json: {
          profile: {
            id: ready.learnerId,
            fullName: "Nguyễn Minh Anh · QA",
            email: "journey@example.test",
            currentBand: null,
            targetBand: 6.5,
            listeningTarget: 6.5,
            readingTarget: 6.5,
            writingTarget: 6.5,
            speakingTarget: 6.5,
            plannedExamDate: null,
            examPlanStatus: "NONE",
            learningSetupComplete: true,
          },
          metrics: {
            assignedTests: 0,
            pendingTests: 0,
            pendingCourseAssignments: 0,
            completedAttempts: 2,
            currentStreakDays: 2,
            lastActivityAt: null,
          },
          enrollments: [],
          upcomingSessions: [],
          recentAttempts: [],
          activityCalendar: [],
          readingAssignments: [],
          courseAssignments: [],
          recommendedCourses: [],
          aiStatus: "AVAILABLE",
        },
      });
    if (path.endsWith("/access-plan"))
      return route.fulfill({
        json: {
          studentId: ready.learnerId,
          plan: "BASIC",
          weeklyLimit: 0,
          revision: 0,
          usedThisWeek: 0,
          remainingThisWeek: 0,
          weekStartsAt: "2026-11-30",
          resetsAt: "2026-12-07",
          features: {},
        },
      });
    if (path.includes("notification"))
      return route.fulfill({
        json: { content: [], unreadCount: 0, totalElements: 0 },
      });
    if (path.endsWith("/portal/preferences"))
      return route.fulfill({
        json: { defaultPracticeSkill: "READING", language: "vi" },
      });
    return route.fulfill({ json: page([]) });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return { ctx, p, state };
}
async function open(p, view = "today", extra = "") {
  await p.goto(`http://localhost:3000/student/journey?view=${view}${extra}`);
  await p.locator("[data-journey]").waitFor();
  await p
    .getByRole("button", { name: "Làm mới hành trình", exact: true })
    .waitFor({ state: "visible" });
  await p.waitForFunction(() => {
    const root = document.querySelector("[data-journey]");
    return root && !root.querySelector('[role="status"]');
  });
}
async function capture(p, name) {
  await p.screenshot({ path: `${output}/${name}.png` });
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > innerWidth + 1,
  );
  captures.push({ name, overflow });
  assert(!overflow, `${name} overflows`);
}

// Explicit browser fixtures: exercise presentation and interactions without changing learner data.
const attemptId=id(91), now=new Date().toISOString();
const sections=[{key:'section-1',sectionNo:1,title:'Reading and learning',contentHtml:'<h2>Learning through practice</h2><p>Students learn by reviewing their answers. Practice improves understanding.</p>',questionGroups:[{key:'group-1',title:'Questions 1–3',typeFormat:'MULTIPLE_CHOICE',instructions:'Choose the correct answer.',answerConfig:{},sharedOptions:[],questions:[1,2,3].map(n=>({key:`q${n}`,number:n,typeFormat:'MULTIPLE_CHOICE',prompt:`What helps students learn? (${n})`,maxScore:1,options:[{key:'A',code:'A',text:'Review and practice'},{key:'B',code:'B',text:'Avoiding feedback'}]}))}]}];
const attempt={attemptId,assignmentId:null,courseId:null,classActivityId:null,attemptOrigin:'SELF_PRACTICE',testVersionId:id(92),status:'IN_PROGRESS',startedAt:now,expiresAt:new Date(Date.now()+3600000).toISOString(),remainingSeconds:3600,title:'Theme QA · Learning through practice',description:null,allowResultAfterSubmit:true,sections,responses:[],annotations:[],autoScore:null,finalScore:null};
const result={attemptId,status:'GRADED',attemptOrigin:'SELF_PRACTICE',submittedAt:now,expiresAt:attempt.expiresAt,autoScore:1,maxScore:3,correctCount:1,incorrectCount:1,unansweredCount:1,resultVisible:true,questions:[1,2,3].map(n=>({questionKey:`q${n}`,questionNo:n,answer:n===3?{}:{value:n===1?'A':'B'},answered:n!==3,correct:n===1,score:n===1?1:0,maxScore:1,correctAnswers:['A'],explanation:'Reviewing answers helps students learn.',solution:{explanation:'Reviewing answers helps students learn.',reasoningSteps:['Locate the first sentence.','Compare the options.'],trapAnalysis:'The second option contradicts the passage.',vocabularyNotes:null,relatedLessonUrl:null},evidenceSpans:[],evidenceSpan:null}))};
const tasks=[{taskKey:'task-1',taskNo:1,title:'Describe a useful habit',promptHtml:'<p>Describe how students can improve their learning habits.</p>',imageUrl:null,imageAltText:null,minWords:150,suggestedTimeMinutes:20,responseMode:'FREEFORM',sampleBand8Answer:null}];
const parts=[{id:'part-1',partNo:1,topicTitle:'Study habits',hintsEnabled:false,preparationTimeSeconds:0,answerTimeSeconds:60,questions:[{key:'s1',questionNo:1,promptText:'How do you usually study?',audioUrl:null,hintsEnabled:false,hintSteps:[]}]}];
let mode='normal';
async function fixtureRoutes(ctx){
 await ctx.route('**/api/v1/**',async route=>{
  const u=new URL(route.request().url()),path=u.pathname;
  if(path.endsWith('/portal/attempts')) return route.fulfill({json:mode==='empty'?[]:['READING','LISTENING','WRITING','SPEAKING'].map((skill,i)=>({attemptId,assignmentId:null,attemptOrigin:'SELF_PRACTICE',title:`${skill} · Practice and review`,skill,status:'GRADED',startedAt:new Date(Date.now()-600000).toISOString(),submittedAt:now,score:i<2?1:6,maxScore:i<2?3:9,correctCount:i<2?1:null,totalQuestions:3}))});
  if(!path.includes('/attempts/')) return route.fallback();
  if(mode==='error') return route.fulfill({status:503,json:{message:'Chưa thể tải bài làm. Vui lòng thử lại.'}});
  const skill=path.split('/student/')[1]?.split('/')[0];
  const base=skill==='writing'?{...attempt,tasks,responses:[]}:skill==='speaking'?{...attempt,mode:'FIXED_PRACTICE',durationMinutes:60,pausedRemainingSeconds:null,isPaused:false,parts,responses:[]}:attempt;
  if(path.endsWith('/result')&&mode==='hidden') return route.fulfill({json:{...result,resultVisible:false,questions:[]}});
  if(path.endsWith('/result')) return route.fulfill({json:skill==='writing'?{...result,status:'SUBMITTED',aiEligible:false,overallBandAi:null,overallBandTeacher:null,tasks,responses:[{taskKey:'task-1',text:'Reviewing my answers helps me understand mistakes and choose a useful practice activity.',wordCount:15,clientRevision:1,answeredAt:now}],evaluations:[]}:skill==='speaking'?{...result,aiEligible:false,parts,partsEvaluated:[],overallBandAvailable:false,responses:[],evaluations:[]}:result});
  if(path.endsWith('/annotations')||path.endsWith('/reviews')) return route.fulfill({json:[]});
  if(path.endsWith('/responses')&&route.request().method()!=='GET') return route.fulfill({json:{...base,responses:JSON.parse(route.request().postData()||'{}').responses||[]}});
  return route.fulfill({json:base});
 });
}
try{
 for(const [width,height] of [[1366,768],[390,844]]) for(const theme of ['light','dark']){
  const run=await context(width,height,theme);await fixtureRoutes(run.ctx);run.p.setDefaultNavigationTimeout(90000);
  const routes=[['history','/student/history'],...['reading','listening','writing','speaking'].flatMap(skill=>[[`${skill}-attempt`,`/student/${skill}/attempts/${attemptId}`],[`${skill}-result`,`/student/${skill}/attempts/${attemptId}/result`]]),['reading-explanations',`/student/reading/attempts/${attemptId}/explanations`],['listening-explanations',`/student/listening/attempts/${attemptId}/explanations`]];
  for(const [name,path] of (process.env.THEME_QA_STATES_ONLY==='true'?[]:process.env.THEME_QA_INTERACTIONS_ONLY==='true'?routes.filter(([name])=>['reading-attempt','reading-explanations'].includes(name)):routes)){
   mode='normal'; await run.p.goto('http://localhost:3000'+path);await run.p.waitForTimeout(900);
   await run.p.screenshot({path:`${output}/${name}-${theme}-${width}.png`});
   assert.equal(await run.p.getByText('Chưa thể xem kết quả',{exact:true}).count(),0,name+' unexpectedly failed to load');
   if(name==='writing-result') await run.p.getByText('Reviewing my answers helps me understand mistakes and choose a useful practice activity.',{exact:true}).waitFor();
   if(name==='reading-result') {
    const details=run.p.getByRole('button',{name:'Xem chi tiết',exact:true});
    await details.click();await run.p.locator('#question-q1').waitFor();
    await run.p.locator('#question-q1').scrollIntoViewIfNeeded();
    await run.p.screenshot({path:`${output}/reading-result-details-${theme}-${width}.png`});
    await run.p.evaluate(()=>scrollTo(0,0));
   }
   if(name==='reading-attempt') {
    await run.p.getByRole('radio').first().check();
    await run.p.getByRole('button',{name:'Nộp bài',exact:true}).click();
    await run.p.getByRole('dialog').waitFor();
    await run.p.screenshot({path:`${output}/reading-submit-dialog-${theme}-${width}.png`});
   }
   if(name==='reading-explanations') {
    await run.p.getByRole('button',{name:'Chuẩn',exact:true}).click();
    await run.p.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
    assert.equal(await run.p.evaluate(()=>localStorage.getItem('theme')),'light');
    await run.p.getByRole('button',{name:'Ban đêm',exact:true}).click();
    await run.p.waitForFunction(()=>document.documentElement.classList.contains('dark'));
    assert.equal(await run.p.evaluate(()=>localStorage.getItem('theme')),'dark');
    if(theme==='light') await run.p.getByRole('button',{name:'Chuẩn',exact:true}).click();
   }
   if(name==='writing-attempt') {
    await run.p.locator('textarea').first().fill('I review my answers and use feedback to improve my learning.');
    await run.p.getByRole('button',{name:'Nộp bài',exact:true}).click();
    await run.p.getByRole('dialog').waitFor();
    await run.p.screenshot({path:`${output}/writing-submit-dialog-${theme}-${width}.png`});
   }
   const audit=await run.p.evaluate(()=>{const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight};return {dark:document.documentElement.classList.contains('dark'),overflow:document.documentElement.scrollWidth>innerWidth+1,lightPanels:[...document.querySelectorAll('main,section,header,article,textarea,[role="dialog"]')].filter(visible).filter(e=>{const c=getComputedStyle(e).backgroundColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/);return c&&Math.min(+c[1],+c[2],+c[3])>210}).map(e=>({tag:e.tagName,cls:e.className})).slice(0,10)}});
   checks.push({name,theme,width,...audit});
  }
  for(const state of ['empty','error','hidden']) {
   mode=state;
   await run.p.goto('http://localhost:3000'+(state==='empty'?'/student/history':`/student/reading/attempts/${attemptId}/result`),{waitUntil:'domcontentloaded'});
   if(state==='error') await run.p.locator('section[role=alert]').waitFor();
   else if(state==='hidden') await run.p.getByRole('heading',{name:'Bài làm đã được ghi nhận',exact:true}).waitFor();
   else await run.p.getByText('Không có lượt làm bài nào',{exact:true}).waitFor();
   await run.p.screenshot({path:`${output}/${state}-${theme}-${width}.png`});
  }
  mode='normal';await run.ctx.close();
 }
 await writeFile(`${output}/${process.env.THEME_QA_STATES_ONLY==='true'?'states-results':process.env.THEME_QA_INTERACTIONS_ONLY==='true'?'interaction-results':'results'}.json`,JSON.stringify({checks,errors},null,2));
 assert.deepEqual(errors,[]);
 assert(checks.every(c=>!c.overflow),'Horizontal viewport overflow');
 assert(checks.filter(c=>c.theme==='dark').every(c=>!c.lightPanels.length),'Light panels remain in dark mode');
 assert(checks.every(c=>c.dark===(c.theme==='dark')),'Theme preference not applied');
 console.log(JSON.stringify({screenshots:checks.length,overflow:checks.filter(c=>c.overflow).map(c=>c.name+'-'+c.width),lightPanelsInDark:checks.filter(c=>c.theme==='dark'&&c.lightPanels.length)},null,2));
}finally{await browser.close();}
