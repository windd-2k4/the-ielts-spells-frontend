// Isolated UI fixtures: never send business requests to a live database/account.
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const management = "http://localhost:5174", main = "http://localhost:3000", output = "D:/KLTN/artifacts/student-plan-compact";
await mkdir(output, {recursive:true});
let supabaseUrl, examinerEnabled=false;
for (const path of [".env.local","apps/management-web/.env.local","apps/management-web/.env","apps/main-web/.env.local"]) {
  try { const value=await readFile(path,"utf8");examinerEnabled ||= /^NEXT_PUBLIC_AI_SPEAKING_EXAMINER_ENABLED\s*=\s*["\']?true/m.test(value);supabaseUrl ||= value.match(/^(?:VITE|NEXT_PUBLIC)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)?.[1]; } catch {}
}
assert(supabaseUrl);
const storageKey=`sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const students=Array.from({length:23},(_,i)=>({id:id(i+1),studentCode:`HV${String(i+1).padStart(3,"0")}`,fullName:`Học viên ${i+1}`,email:`student${i+1}@example.test`,phone:null,avatarPath:null,currentBand:4,targetBand:6.5,active:true,lifecycleStatus:"NOT_ENROLLED",currentCourseId:null,currentCourseName:null,currentCourseCode:null,enrollmentCount:0,joinedAt:"2026-11-01",dateOfBirth:null,address:null,emergencyContact:{},notes:null}));
const course={id:id(100),name:"IELTS Foundation",code:"LR-2612-001",programId:null,description:"Khóa học kiểm thử",coverImageUrl:null,coverImageAltText:null,level:"Foundation",skillPair:"LISTENING_READING",targetBand:6.5,totalSessions:20,tuitionAmount:1800000,capacity:20,startsOn:"2026-12-10",endsOn:"2027-02-10",status:"OPEN",defaultZoomUrl:null,isPublic:true,isActive:true,createdAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z"};
const enrollments=[{id:id(200),courseId:course.id,studentId:students[0].id,status:"ACTIVE",enrolledAt:"2026-12-01T00:00:00Z",startedOn:"2026-12-01",endedOn:null,notes:null,attendanceNote:null}];
const page=(content,index=0,size=10,total=content.length)=>({content,page:index,size,totalElements:total,totalPages:Math.ceil(total/size),first:index===0,last:index+1>=Math.ceil(total/size)});
let plan="BASIC",limit=7,revision=0,failStudents=false,failPlan=false,conflict=false;
const requests=[],errors=[];
let debugPage;
let latestRequest=null,upgradeFail=false,statusFail=false;
const planView=studentId=>({studentId,plan,weeklyLimit:limit,revision,usedThisWeek:2,remainingThisWeek:plan==="PRO"?Math.max(0,limit-2):0,weekStartsAt:"2026-11-30T00:00:00+07:00",resetsAt:"2026-12-07T00:00:00+07:00",features:Object.fromEntries(["SPEAKING_EXAMINER","SPEAKING_EVALUATION","WRITING_EVALUATION"].map((f,i)=>[f,{used:i<2?1:0,available:plan==="PRO"&&limit>2}]))});
const browser=await chromium.launch({channel:"chrome",headless:true});
async function context(role,viewport={width:1366,height:768}) {
  const ctx=await browser.newContext({viewport});
  const now=Math.floor(Date.now()/1000),token=`${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({sub:id(1),exp:now+3600,iat:now,user_roles:[role]})).toString("base64url")}.isolated-qa`;
  await ctx.addInitScript(({storageKey,token,now,role,studentId})=>localStorage.setItem(storageKey,JSON.stringify({access_token:token,refresh_token:"qa-only",token_type:"bearer",expires_in:3600,expires_at:now+3600,user:{id:studentId,email:"student@example.test",app_metadata:{provider:"email"},user_metadata:{},aud:"authenticated",role}})),{storageKey,token,now,role,studentId:id(1)});
  await ctx.route("**/*",async route=>{
    const url=new URL(route.request().url()),method=route.request().method(),path=url.pathname;
    if(path.startsWith("/api/v1/")) {
      const input=method==="POST"||method==="PUT"||method==="PATCH"?route.request().postDataJSON():null;
      requests.push({path,method,query:url.search,input});
      if(path==="/api/v1/student/practice-tests")return route.fulfill({json:page([{testId:id(800),testVersionId:id(801),code:"SP-001",title:"Speaking Pro practice",description:null,skill:"SPEAKING",testType:"FULL_TEST",format:"FULL_SPEAKING",sectionsCount:3,totalItems:12,durationMinutes:15,tags:[],questionTypes:[],coverImage:{},publishedAt:"2026-12-01T00:00:00Z",attemptsCount:0,activeAttemptId:null,activeAttemptExpiresAt:null,lastScore:null,deliveryReady:true}],0,24)});
      if(path===`/api/v1/student/writing/attempts/${id(900)}/result`)return route.fulfill({json:{attemptId:id(900),status:"SUBMITTED",submittedAt:"2026-12-04T08:00:00+07:00",resultVisible:true,attemptOrigin:"SELF_PRACTICE",aiEligible:false,overallBandAi:null,overallBandTeacher:null,tasks:[],responses:[],evaluations:[{taskKey:"task1",aiStatus:"NOT_ELIGIBLE",overallBandAi:null,teacherStatus:"AVAILABLE"}]}});
      if(path===`/api/v1/student/speaking/attempts/${id(901)}/result`)return route.fulfill({json:{attemptId:id(901),status:"SUBMITTED",variant:null,partsEvaluated:[],overallBandAvailable:false,submittedAt:"2026-12-04T08:00:00+07:00",resultVisible:true,aiEligible:false,parts:[],responses:[],evaluations:[]}});
      if(path.endsWith("/access-plan/upgrade-request")) {
        if(method==="GET"&&statusFail)return route.fulfill({status:503,json:{message:"Không tải được trạng thái yêu cầu."}});
        if(method==="POST") {if(upgradeFail)return route.fulfill({status:503,json:{message:"Chưa gửi được yêu cầu. Thử lại."}});latestRequest ||= {id:id(700),studentId:id(1),fullName:"Học viên 1",studentCode:"HV001",email:"student1@example.test",status:"PENDING",requestedAt:"2026-12-04T08:00:00+07:00",resolvedAt:null};return route.fulfill({json:latestRequest});}
        return route.fulfill({json:{request:latestRequest}});
      }
      if(path==="/api/v1/admin/student-plan-upgrade-requests")return route.fulfill({json:page(latestRequest?.status==="PENDING"?[latestRequest]:[],0,10)});
      if(path.includes("/student-plan-upgrade-requests/")&&method==="POST") {latestRequest={...latestRequest,status:"REJECTED",resolvedAt:new Date().toISOString()};return route.fulfill({json:latestRequest});}
      if(path==="/api/v1/admin/writing-evaluations/filter-options")return route.fulfill({json:{courses:[],teachers:[]}});
      if(path==="/api/v1/admin/writing-evaluations")return route.fulfill({json:page([],0,20)});
      if(path.endsWith("/access-plan")) {
        if(failPlan)return route.fulfill({status:503,json:{message:"Không tải được gói học viên."}});
        if(method==="PUT") { if(conflict)return route.fulfill({status:409,json:{message:"Gói học viên đã thay đổi. Tải lại trước khi lưu."}});plan=input.plan;limit=input.weeklyLimit;revision++;if(plan==="PRO"&&latestRequest)latestRequest={...latestRequest,status:"APPROVED",resolvedAt:new Date().toISOString()}; }
        return route.fulfill({json:planView(path.startsWith("/api/v1/admin/")?path.split("/").at(-2):id(1))});
      }
      if(path==="/api/v1/admin/students") {
        if(failStudents)return route.fulfill({status:503,json:{message:"Danh sách học viên đang lỗi. Thử lại."}});
        assert.equal(url.searchParams.get("active"),"true","Picker requests only active students");
        const q=(url.searchParams.get("q")??"").toLowerCase(),index=Number(url.searchParams.get("page")??0),size=Number(url.searchParams.get("size")??10);
        const filtered=students.filter(s=>`${s.fullName} ${s.studentCode} ${s.email}`.toLowerCase().includes(q));
        return route.fulfill({json:page(filtered.slice(index*size,(index+1)*size),index,size,filtered.length)});
      }
      if(path.startsWith("/api/v1/admin/students/")&&!path.endsWith("learning-insights"))return route.fulfill({json:students.find(s=>s.id===path.split("/").at(-1))??students[0]});
      if(path==="/api/v1/admin/enrollments") {
        if(method==="POST") { assert.equal(input.status,"ACTIVE");assert.equal("tuitionAmount" in input,false);const row={id:id(201),...input,enrolledAt:new Date().toISOString(),startedOn:"2026-12-04"};enrollments.push(row);return route.fulfill({status:201,json:row}); }
        const rows=url.searchParams.has("studentId")?enrollments.filter(e=>e.studentId===url.searchParams.get("studentId")):enrollments;
        return route.fulfill({json:page(rows,0,100)});
      }
      if(path===`/api/v1/admin/courses/${course.id}/students`)return route.fulfill({json:page(students.filter(s=>enrollments.some(e=>e.studentId===s.id)),0,100)});
      if(path===`/api/v1/admin/courses/${course.id}`)return route.fulfill({json:course});
      if(path==="/api/v1/admin/courses") { if(method==="POST"){assert.equal("tuitionAmount" in input,false);return route.fulfill({status:201,json:{...course,...input}});}return route.fulfill({json:page([course],0,100)}); }
      if(path==="/api/v1/student/portal/overview")return route.fulfill({json:{profile:{...students[0],listeningTarget:6,readingTarget:6,writingTarget:6,speakingTarget:6,plannedExamDate:null,examPlanStatus:"NONE",learningSetupComplete:true},metrics:{assignedTests:0,pendingTests:0,pendingCourseAssignments:0,completedAttempts:0,currentStreakDays:0,lastActivityAt:null},enrollments:[],upcomingSessions:[],recentAttempts:[],activityCalendar:[],readingAssignments:[],courseAssignments:[],recommendedCourses:[],aiStatus:"AVAILABLE"}});
      if(path==="/api/v1/student/portal/preferences")return route.fulfill({json:{headline:"",biography:"",language:"vi",showProfileToClass:true,showLeaderboardScore:true,allowTeacherFeedbackShare:true,defaultPracticeSkill:"READING",examFontSize:"md",autoSaveAnswers:true,countdownWarning:true,focusMode:false}});
      if(path.includes("notification")&&path.includes("preferences"))return route.fulfill({json:{}});
      if(path.includes("notification"))return route.fulfill({json:{content:[],unreadCount:0,totalElements:0}});
      if(path.includes("learning-insights"))return route.fulfill({status:503,json:{message:"Insights not used by this fixture"}});
      return route.fulfill({json:[]});
    }
    if(url.origin===management||url.origin===main)return route.continue();
    return route.abort();
  });
  return ctx;
}
try {
  const student=await context("student"),p=await student.newPage();debugPage=p;p.on("pageerror",e=>errors.push(e.message));
  await p.goto(`${main}/student/plans`);await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).waitFor({timeout:90000});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const proCard=p.locator('article[aria-labelledby="pro-title"]');
  assert.equal(await proCard.locator("del").innerText(),"19.000đ");
  await proCard.getByText("Miễn phí trong giai đoạn phát triển. Liên hệ để được cấp Pro.",{exact:true}).waitFor();
  assert.equal(await proCard.evaluate(e=>getComputedStyle(e).backgroundImage.includes("linear-gradient")),true);
  assert.equal(await p.locator('article[aria-labelledby="basic-title"]').evaluate(e=>getComputedStyle(e).backgroundImage.includes("linear-gradient")),true);
  const header=await p.locator("main header").last().boundingBox(),cta=await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).boundingBox(),card=await proCard.boundingBox();
  assert(header&&header.height<110);assert(cta&&cta.y+cta.height<700);assert(card&&card.width<470&&card.height<600);
  await p.screenshot({path:`${output}/desktop-basic-viewport.png`});await p.screenshot({path:`${output}/desktop-basic.png`,fullPage:true});
  await p.getByRole("link",{name:"Đến nội dung học tập",exact:true}).focus();await p.keyboard.press("Tab");
  statusFail=true;await p.reload();await p.getByRole("alert").getByText("Không tải được trạng thái yêu cầu.",{exact:true}).waitFor();assert.equal(await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).isDisabled(),true);
  statusFail=false;await p.getByRole("button",{name:"Thử lại trạng thái",exact:true}).click();await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).waitFor();
  upgradeFail=true;await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).click();await p.getByRole("alert").getByText("Chưa gửi được yêu cầu. Thử lại.",{exact:true}).waitFor();
  upgradeFail=false;await p.getByRole("button",{name:"Thử lại trạng thái",exact:true}).click();await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).click();await p.getByRole("button",{name:"Đã yêu cầu · Chờ Admin",exact:false}).waitFor();await p.getByText("Yêu cầu nâng cấp đã được ghi nhận",{exact:true}).waitFor();
  await p.reload();await p.getByRole("button",{name:"Đã yêu cầu · Chờ Admin",exact:false}).waitFor();assert.equal(requests.filter(r=>r.path.endsWith("/access-plan/upgrade-request")&&r.method==="POST").length,2);
  await p.screenshot({path:`${output}/desktop-pending.png`,fullPage:true});
  await p.getByRole("button",{name:/Tài khoản của/}).click();await p.getByRole("link",{name:/Gói học tập.*Cơ bản.*Nâng cấp Pro/}).waitFor();await p.screenshot({path:`${output}/account-menu.png`});await p.keyboard.press("Escape");
  const admin=await context("admin"),a=await admin.newPage();a.on("pageerror",e=>errors.push(e.message));a.on("dialog",d=>d.accept());
  debugPage=a;await a.goto(`${management}/writing-evaluations`);await a.getByRole("button",{name:"Gói Cơ bản / Pro",exact:true}).click();await a.getByRole("region",{name:"Yêu cầu nâng cấp Pro",exact:true}).getByText("Học viên 1",{exact:true}).waitFor();await a.screenshot({path:`${output}/admin-requests.png`});
  await a.getByRole("link",{name:"Xem và cấp gói",exact:false}).click();await a.getByLabel("Gói hiện tại",{exact:true}).waitFor();await a.getByLabel("Gói hiện tại",{exact:true}).selectOption("PRO");await a.getByRole("button",{name:"Lưu gói",exact:true}).click();await a.getByText("Quỹ AI chung: còn 5/7 lượt",{exact:false}).waitFor();assert.equal(latestRequest.status,"APPROVED");
  debugPage=p;await p.reload();await p.getByText("/ 7 lượt AI còn lại",{exact:false}).waitFor();await p.getByRole("link",{name:"Tiếp tục luyện tập",exact:false}).waitFor();assert.equal(await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).count(),0);await p.screenshot({path:`${output}/desktop-pro.png`,fullPage:true});
  for(const [name,viewport] of [["mobile",{width:390,height:844}],["tablet",{width:1024,height:768}]]) {await p.setViewportSize(viewport);await p.reload();await p.getByRole("link",{name:"Tiếp tục luyện tập",exact:false}).waitFor();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:`${output}/${name}-pro.png`,fullPage:true});}
  plan="BASIC";latestRequest=null;await p.reload();await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).waitFor();await p.screenshot({path:`${output}/tablet-basic.png`,fullPage:true});
  await p.setViewportSize({width:390,height:844});await p.reload();await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).waitFor();await p.screenshot({path:`${output}/mobile-basic.png`,fullPage:true});
  await p.evaluate(()=>window.scrollTo(0,0));
  const mobileCta=await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).boundingBox();assert(mobileCta&&mobileCta.y+mobileCta.height<740);
  await p.screenshot({path:`${output}/mobile-basic-viewport.png`});
  await p.setViewportSize({width:1366,height:768});await p.goto(`${main}/student/plans?feature=writing`);await p.getByText("Writing Evaluation là một trong ba quyền lợi của gói Pro.",{exact:true}).waitFor();
  await p.getByRole("button",{name:/Tài khoản của/}).click();await p.getByRole("button",{name:"Chuyển sang giao diện tối",exact:true}).click();await p.locator("html.dark").waitFor();await p.keyboard.press("Escape");await p.screenshot({path:`${output}/desktop-dark.png`,fullPage:true});
  await p.goto(`${main}/student/settings?tab=subscriptions`);await p.getByRole("link",{name:"Xem gói và nâng cấp Pro",exact:true}).waitFor();
  plan="PRO";limit=0;await p.goto(`${main}/student/plans`);await p.getByText("/ 0 lượt AI còn lại",{exact:false}).waitFor();await p.getByRole("link",{name:"Tiếp tục luyện tập",exact:false}).waitFor();
  failPlan=true;await p.reload();await p.getByRole("alert").getByText("Không tải được gói học viên.",{exact:true}).waitFor();assert.equal(await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).isDisabled(),true);failPlan=false;await p.getByRole("button",{name:"Thử lại",exact:true}).click();await p.getByText("/ 0 lượt AI còn lại",{exact:false}).waitFor();
  plan="BASIC";limit=7;await p.goto(`${main}/student/writing/attempts/${id(900)}/result`);await p.getByRole("tab",{name:/TIS sửa bài/}).click();await p.getByRole("link",{name:"Khám phá gói Pro",exact:false}).waitFor();await p.getByRole("link",{name:"Khám phá gói Pro",exact:false}).click();await p.getByText("Writing Evaluation là một trong ba quyền lợi của gói Pro.",{exact:true}).waitFor();
  await p.goto(`${main}/student/speaking/attempts/${id(901)}/result`);await p.getByRole("link",{name:"Khám phá gói Pro",exact:false}).waitFor();await p.getByRole("link",{name:"Khám phá gói Pro",exact:false}).click();await p.getByText("AI Speaking là một trong ba quyền lợi của gói Pro.",{exact:true}).waitFor();
  await p.goto(`${main}/student/practice?skill=SPEAKING&type=FULL_TEST&experience=AI_EXAMINER`);
  if(examinerEnabled) {await p.getByRole("link",{name:"Khám phá gói Pro",exact:false}).waitFor();await p.getByRole("button",{name:"Vào phỏng vấn AI",exact:false}).click();await p.getByText("AI Speaking Examiner là một trong ba quyền lợi của gói Pro.",{exact:true}).waitFor();assert.equal(requests.some(r=>r.method==="POST"&&r.path.includes("/student/speaking/")),false);console.log("PASS: Basic Examiner entry redirects before creating an attempt.");}
  await p.goto(`${main}/student/plans?feature=__proto__`);await p.getByRole("button",{name:"Yêu cầu nâng cấp Pro",exact:true}).waitFor();
  assert.deepEqual(errors,[]);assert.equal(requests.some(r=>/billing|invoice|sepay|payment|orders/.test(r.path)),false);
  console.log("PASS: Basic/Pro plans, shared allowance, request persistence and retries, account entry, Admin inbox and grant, responsive desktop/tablet/mobile, no finance requests.");
} catch(error) {if(debugPage){await debugPage.screenshot({path:`${output}/failure.png`});console.log("UI DEBUG",await debugPage.locator("body").innerText(),errors);}throw error;} finally {await browser.close();}
