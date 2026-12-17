import { readFileSync } from "node:fs";
import { adaptiveReasonText, type StudentReadingAttempt } from "@ielts/contracts";
import { test, expect, qaOrigin, staffSession } from "./fixtures";

// goal/gap requests go to the real disposable Spring/PostgreSQL server.
// Only unrelated portal/auth/navigation services use browser fixtures.
test.skip(!process.env.GOAL_GAP_READY_FILE, "Requires the opt-in GoalGapBrowserTests backend");
const ready = process.env.GOAL_GAP_READY_FILE
  ? JSON.parse(readFileSync(process.env.GOAL_GAP_READY_FILE, "utf8")) as {
      port: number; verified: string; unverified: string; missing: string; course: string;
    } : {port: 0, verified: "", unverified: "", missing: "", course:""};

for (const scenario of ["verified", "unverified", "missing"] as const) {
  test(`goal/gap real backend: ${scenario}`, async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const id = ready[scenario];
    const base = `http://127.0.0.1:${ready.port}`;
    const headers = { Authorization: `Bearer gap-qa-${id}` };
    await staffSession(page, "student");
    await page.route(`${qaOrigin}/api/v1/student/portal/overview`, r => r.fulfill({json:{
      profile:{id,fullName:"Goal Gap QA",learningSetupComplete:true},metrics:{},enrollments:[],
      upcomingSessions:[],recentAttempts:[],activityCalendar:[],readingAssignments:[],courseAssignments:[],recommendedCourses:[],
    }}));
    await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, r => r.fulfill({json:{language:"vi",defaultPracticeSkill:"READING"}}));
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({json:{plan:"BASIC"}}));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({json:[]}));

    for (const path of ["/student/placement-tests/**", "/student/adaptive-learning/**", "/student/reading/**"]) {
      await page.route(`${qaOrigin}/api/v1${path}`, async r => {
        if (r.request().method()==="OPTIONS") return r.fulfill({status:204,headers:{
          "access-control-allow-origin":"*","access-control-allow-headers":"authorization,content-type",
          "access-control-allow-methods":"GET,POST,PUT,DELETE,OPTIONS",
        }});
        const url = new URL(r.request().url());
        const forwarded = {...r.request().headers(),...headers};
        delete forwarded.origin;
        const response = await r.fetch({url:`${base}${url.pathname}${url.search}`,headers:forwarded});
        expect([200,204]).toContain(response.status());
        await r.fulfill({response,headers:{...response.headers(),"access-control-allow-origin":"*"}});
      });
    }
    const gapUrl = `${base}/api/v1/student/placement-tests/goal-gap`;
    const beforeResponse = await request.get(gapUrl,{headers});
    expect(beforeResponse.status()).toBe(200);
    const before = await beforeResponse.json();
    await page.goto("/student/journey");
    const card = page.getByRole("region",{name:"Mục tiêu Reading",exact:true});
    const band = card.getByText("Band Reading đầu vào",{exact:true}).locator("..");
    await expect(band).toBeVisible();
    await expect(card.getByText("Mục tiêu Reading",{exact:true}).last()).toBeVisible();
    await expect(card.getByText("Đang tải mục tiêu…")).toHaveCount(0);
    expect(before.weakestKnowledge.length).toBeGreaterThan(0);
    if (scenario==="verified") expect(before.weakestKnowledge.some((k:{evidenceCount:number})=>k.evidenceCount===1)).toBe(true);
    expect(before.weakestKnowledge.every((k:{status:string;mastery:number|null;evidenceCount:number}) => k.evidenceCount<2 ? k.status==="UNASSESSED" && k.mastery===null : k.status===(k.evidenceCount<5 ? "PROVISIONAL" : "ASSESSED"))).toBe(true);
    if(scenario === "verified") {
      expect(before.readingBand).toBe(6.5);
      await expect(band.getByText("6.5",{exact:true})).toBeVisible();
      await expect(card).toContainText("Còn 1.0 band");
      await expect(card).toContainText("Nguồn: bài đầu vào");
    } else {
      expect(before.readingBand).toBeNull();
      expect(before.gap).toBeNull();
      await expect(band.getByText("Chưa xác minh",{exact:true})).toBeVisible();
    }
    if(scenario === "missing") {
      expect(before.targetBand).toBeNull();
      expect(before.daysRemaining).toBeNull();
      await expect(card.getByText("Chưa thiết lập",{exact:true})).toBeVisible();
      await expect(card).toContainText("Chưa đặt ngày thi");
    } else {
      const tampered = await request.post(`${base}/api/v1/student/gap-qa/tamper`,{headers});
      expect(tampered.status()).toBe(200);
      expect(await tampered.json()).toEqual({changedRows:1,estimatedReadingBand:9,remainingReadingLinks:0});
      const after = await (await request.get(gapUrl,{headers})).json();
      expect(after).toEqual(before);
      await page.reload();
      await expect(band.getByText(scenario==="verified" ? "6.5" : "Chưa xác minh",{exact:true})).toBeVisible();
      await expect(band.getByText("9.0",{exact:true})).toHaveCount(0);
    }
    await page.screenshot({path:testInfo.outputPath(`${scenario}-goal-gap.png`),fullPage:true});
    if(scenario==="verified") {
      await page.setViewportSize({width:390,height:844});
      await expect(band.getByText("6.5",{exact:true})).toBeVisible();
      await page.screenshot({path:testInfo.outputPath("one-evidence-mobile.png"),fullPage:true});
    }
    if(scenario==="verified") {
      const profile=await (await request.get(`${base}/api/v1/student/adaptive-learning/profile`,{headers})).json();
      const preliminary=profile.knowledgeStates.find((s:{evidenceCount:number})=>s.evidenceCount>=2 && s.evidenceCount<5);
      expect(preliminary.assessmentStatus).toBe("PROVISIONAL");expect(preliminary.thresholdReached).toBe(false);
      await page.setViewportSize({width:1366,height:768});
      // Each new view is backed by Spring/PostgreSQL; capture both required viewport sizes.
      for(const view of ["today","practice","progress"]) {
        await page.goto(`/student/journey?view=${view}`);
        await expect(page.getByRole("heading",{name:"Học tập Reading",exact:true})).toBeVisible();
        await expect(page.getByText("Đang mở hành trình…",{exact:true})).toHaveCount(0);
        if(view==="today") { await expect(page.getByRole("region",{name:"Ôn lại đến hạn"})).toContainText("đúng, sai"); }
        if(view==="progress") {
          const list=page.locator("[class*=priorityList]");
          await expect(list).toBeVisible();
          const unknown=list.locator("li").filter({hasText:"Chưa đánh giá"}).first();
          await expect(unknown).not.toContainText("% mastery");
          for(const status of ["Sơ bộ","Chưa đánh giá","Đạt ngưỡng","Cần luyện"]) await expect(list).toContainText(status);
          const liveJourney=await (await request.post(`${base}/api/v1/student/adaptive-learning/journey/refresh`,{headers})).json();
          const actualCodes=await list.locator("li").evaluateAll(rows=>rows.map(row=>row.getAttribute("data-component-code")));
          expect(actualCodes.slice(0,liveJourney.priorities.length)).toEqual(liveJourney.priorities.map((r:{componentCode:string})=>r.componentCode));
        }
        for(const viewport of [{width:1366,height:768},{width:390,height:844}]) {
          await page.setViewportSize(viewport);
          await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
          const primary=view==="progress" ? page.locator("[class*=priorityRow]").first() : page.getByRole("button",{name:/^(Bắt đầu làm bài|Tiếp tục làm bài)$/});
          const box=await primary.boundingBox();
          expect(box).not.toBeNull();expect(box!.y).toBeLessThan(viewport.height);expect(box!.height).toBeGreaterThanOrEqual(44);
          await page.keyboard.press("Tab");await primary.focus();await expect(primary).toBeFocused();
          const outline=await primary.evaluate(el=>getComputedStyle(el).outlineStyle);expect(outline).not.toBe("none");
          const contrast=await page.evaluate(()=>{
            const rgb=(s:string)=>(s.match(/[\d.]+/g)??[]).map(Number);
            const luminance=(c:number[])=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
            return [...document.querySelectorAll('nav[aria-label="Hành trình học tập"] a, section[aria-label="Mục tiêu Reading"] p, [class*="priorityRow"] small, [class*="practiceAction"] button')].map(el=>{
              const style=getComputedStyle(el);const color=rgb(style.color);
              let parent:Element|null=el,bg=[255,255,255];
              while(parent){const candidate=rgb(getComputedStyle(parent).backgroundColor);if(candidate.length===3 || candidate[3]===1){bg=candidate;break;}parent=parent.parentElement;}
              const a=luminance(color),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
            });
          });
          expect(contrast.length).toBeGreaterThan(0);expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5);
          await page.screenshot({path:testInfo.outputPath(`4a-${view}-${viewport.width}.png`),fullPage:true});
        }
        await page.setViewportSize({width:1366,height:768});
      }
      await page.goto("/student/journey?view=practice");
      await expect(page.getByRole("button",{name:/^(Bắt đầu làm bài|Tiếp tục làm bài)$/})).toBeVisible();
      const prepared=await request.post(`${base}/api/v1/student/gap-qa/expired-lock`,{headers});
      expect(prepared.status()).toBe(200);
      expect((await (await request.get(`${base}/api/v1/student/adaptive-learning/recommendation-status`,{headers})).json()).status).toBe("LOCKED");
      await page.getByRole("navigation",{name:"Hành trình học tập",exact:true}).getByRole("link",{name:"Hôm nay",exact:true}).click();
      await expect.poll(async()=> (await (await request.get(`${base}/api/v1/student/adaptive-learning/recommendation-status`,{headers})).json()).status).toBe("READY");
      await page.goto("/student/journey?view=skills");
      await expect(page).toHaveURL(/view=progress&tab=knowledge/);
      await page.getByRole("button",{name:new RegExp(preliminary.componentName)}).first().click();
      await expect(page.getByText(/Độ chắc chắn: Thấp/).first()).toBeVisible();
      await expect(page.getByText("Sơ bộ",{exact:true}).first()).toBeVisible();
      await page.screenshot({path:testInfo.outputPath("preliminary-low-certainty.png"),fullPage:true});
      await page.getByRole("button",{name:"Đóng chi tiết",exact:true}).click();
      await page.goto("/student/journey?view=mistakes");
      await expect(page).toHaveURL(/view=progress&tab=mistakes/);
      await page.screenshot({path:testInfo.outputPath("4a-error-notebook.png"),fullPage:true});
      await page.getByRole("link",{name:"Lịch sử",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Hành trình tiến bộ",exact:true})).toBeVisible();
      await page.screenshot({path:testInfo.outputPath("4a-history.png"),fullPage:true});
      // Preserve separate coverage of review selection above, then exercise a teacher-directed open-answer micro.
      const adminHeaders={Authorization:"Bearer mastery-qa-admin"};
      const catalog=await (await request.get(`${base}/api/v1/admin/adaptive-learning/content-mappings`,{headers:adminHeaders})).json();
      const mapping=catalog.mappings.find((m:{active:boolean;componentCode:string})=>m.active && m.componentCode===preliminary.componentCode);
      const override=await request.post(`${base}/api/v1/admin/courses/${ready.course}/adaptive-learning/learners/${id}/overrides`,{headers:adminHeaders,data:{contentMappingId:mapping.id,reason:"Kiểm định bài luyện điền từ",lockedUntil:new Date(Date.now()+86400000).toISOString()}});
      expect(override.status()).toBe(200);
      await page.goto("/student/journey?view=practice");
      await page.getByText("Vì sao chọn bài này?",{exact:true}).click();
      const chosen=await (await request.post(`${base}/api/v1/student/adaptive-learning/journey/refresh`,{headers})).json();
      await expect(page.getByText(adaptiveReasonText(chosen.nextPractice),{exact:true})).toBeVisible();
      await page.getByRole("button",{name:/^(Bắt đầu làm bài|Tiếp tục làm bài)$/}).click();
      await expect(page).toHaveURL(/reading\/attempts\/[0-9a-f-]+$/);
      const attemptId=page.url().split("/").pop();
      const delivered:StudentReadingAttempt=await (await request.get(`${base}/api/v1/student/reading/attempts/${attemptId}`,{headers})).json();
      expect(delivered.adaptivePractice).toBe(true);
      const questions=delivered.sections.flatMap(s=>s.questionGroups.flatMap(g=>g.questions));
      const fill=questions.find(q=>q.typeFormat==="SENTENCE_COMPLETION")!;
      expect(fill).toBeDefined();
      const input=page.getByRole("textbox",{name:`Câu ${fill.number}`,exact:true});
      await expect(input).toBeVisible();
      await input.fill("word");
      await expect.poll(async()=>{
        const payload=await (await request.get(`${base}/api/v1/student/reading/attempts/${attemptId}`,{headers})).json();
        return payload.responses.find((r:{questionKey:string})=>r.questionKey===fill.key)?.answer?.value;
      }).toBe("word");
      await page.screenshot({path:testInfo.outputPath("phase3-micro-practice.png"),fullPage:true});
      await page.setViewportSize({width:390,height:844});
      await expect(input).toBeVisible();
      await page.screenshot({path:testInfo.outputPath("phase3-micro-practice-mobile.png"),fullPage:true});
      await page.setViewportSize({width:1366,height:768});
      await page.getByRole("button",{name:/^(Hoàn thành|Nộp bài|Submit)$/}).first().click();
      const dialog=page.getByRole("dialog");
      if(await dialog.count()) await dialog.getByRole("button",{name:"Nộp bài",exact:true}).click();
      await expect(page).toHaveURL(/\/result$/);
      const result=await (await request.get(`${base}/api/v1/student/reading/attempts/${attemptId}/result`,{headers})).json();
      expect(result.questions.map((q:{questionKey:string})=>q.questionKey).sort()).toEqual(questions.map(q=>q.key).sort());
      expect(result.unansweredCount).toBe(questions.length-1);
      const after=await (await request.post(`${base}/api/v1/student/adaptive-learning/refresh`,{headers})).json();
      expect(after.recommendations.find((r:{practiceAttemptId:string})=>r.practiceAttemptId===attemptId).status).toBe("COMPLETED");
    }
    await testInfo.attach("goal-gap-real-api.json",{body:JSON.stringify(before,null,2),contentType:"application/json"});
  });
}
