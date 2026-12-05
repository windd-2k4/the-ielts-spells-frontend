// Isolated UI fixtures: never send business requests to a live database/account.
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const management = "http://localhost:5174", main = "http://localhost:3000", output = "D:/KLTN/artifacts/student-plans-enrollment";
await mkdir(output, {recursive:true});
let supabaseUrl;
for (const path of [".env.local","apps/management-web/.env.local","apps/management-web/.env","apps/main-web/.env.local"]) {
  try { const value=await readFile(path,"utf8");supabaseUrl ||= value.match(/^(?:VITE|NEXT_PUBLIC)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)?.[1]; } catch {}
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
      if(path.endsWith("/access-plan")) {
        if(failPlan)return route.fulfill({status:503,json:{message:"Không tải được gói học viên."}});
        if(method==="PUT") { if(conflict)return route.fulfill({status:409,json:{message:"Gói học viên đã thay đổi. Tải lại trước khi lưu."}});plan=input.plan;limit=input.weeklyLimit;revision++; }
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
  const ctx=await context("admin"),p=await ctx.newPage();debugPage=p;p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
  await p.goto(`${management}/courses/${course.id}?tab=students`);
  await p.getByRole("button",{name:"Ghi danh học viên",exact:true}).click();
  let modal=p.getByRole("dialog");await modal.getByText("Danh sách học viên đang hoạt động",{exact:false}).waitFor();
  await modal.getByRole("button",{name:/Học viên 1 HV001.*Đã trong khóa/}).waitFor();
  assert.equal(await modal.getByRole("button",{name:/Học viên 1 HV001.*Đã trong khóa/}).isDisabled(),true);
  assert.equal(await modal.getByText("Điều kiện ghi danh",{exact:true}).count(),0);
  assert.equal(await modal.getByText("Học phí",{exact:false}).count(),0);
  await p.screenshot({path:`${output}/desktop-enrollment-list.png`});
  await modal.getByRole("button",{name:"Sau",exact:true}).click();
  await modal.getByRole("button",{name:/Học viên 11 HV011.*Chọn/}).click();
  await modal.getByLabel("Ghi chú",{exact:false}).fill("Ghi danh trực tiếp");
  await p.screenshot({path:`${output}/desktop-enrollment-selected.png`});
  await modal.getByRole("button",{name:"Ghi danh học viên",exact:true}).click();await modal.waitFor({state:"detached"});
  assert.equal(requests.filter(r=>r.path==="/api/v1/admin/enrollments"&&r.method==="POST").length,1);
  assert.equal(requests.filter(r=>r.path.includes("/enrollments/")&&r.method==="PATCH").length,0);
  failStudents=true;await p.getByRole("button",{name:"Ghi danh học viên",exact:true}).click();modal=p.getByRole("dialog");
  await modal.getByRole("alert").getByText("Danh sách học viên đang lỗi. Thử lại.").waitFor();failStudents=false;await modal.getByRole("button",{name:"Thử lại",exact:true}).click();
  await modal.getByRole("button",{name:/Học viên 2 HV002.*Chọn/}).waitFor();await p.keyboard.press("Escape");
  await p.goto(`${management}/courses`);await p.getByRole("button",{name:"Tạo khóa học mới",exact:false}).first().click();modal=p.getByRole("dialog");
  assert.equal(await modal.getByLabel("Học phí",{exact:false}).count(),0);await modal.getByLabel("Tên khóa học",{exact:true}).fill("Khóa không nhập học phí");await modal.getByLabel("Ngày bắt đầu",{exact:true}).fill("2026-12-10");
  await p.screenshot({path:`${output}/desktop-course-create.png`});await modal.getByRole("button",{name:"Tạo khóa học",exact:true}).click();await modal.waitFor({state:"detached"});
  await p.goto(`${management}/students/${id(3)}`);await p.getByRole("button",{name:"Gói & quyền AI",exact:true}).click();
  await p.getByLabel("Gói hiện tại",{exact:true}).waitFor();await p.getByLabel("Gói hiện tại",{exact:true}).selectOption("PRO");await p.getByLabel("Tổng lượt AI / tuần",{exact:true}).fill("5");
  conflict=true;await p.getByRole("button",{name:"Lưu gói",exact:true}).click();await p.getByRole("alert").getByText("Gói học viên đã thay đổi.",{exact:false}).waitFor();assert.equal(await p.getByLabel("Tổng lượt AI / tuần",{exact:true}).inputValue(),"5");
  conflict=false;await p.getByRole("button",{name:"Lưu gói",exact:true}).click();await p.getByText("Quỹ AI chung: còn 3/5 lượt",{exact:false}).waitFor();
  await p.screenshot({path:`${output}/desktop-admin-plan.png`});
  await p.getByLabel("Gói hiện tại",{exact:true}).selectOption("BASIC");await p.getByRole("button",{name:"Lưu gói",exact:true}).click();await p.getByText("Gói Cơ bản chưa bao gồm",{exact:false}).waitFor();
  assert.equal(planView(id(3)).usedThisWeek,2);plan="PRO";limit=7;
  for(const [name,viewport] of [["mobile",{width:390,height:844}],["tablet",{width:1024,height:768}]]) {
    const c=await context("admin",viewport),v=await c.newPage();v.on("dialog",d=>d.accept());v.on("pageerror",e=>errors.push(e.message));
    await v.goto(`${management}/courses/${course.id}?tab=students`);await v.getByRole("button",{name:"Ghi danh học viên",exact:true}).click();await v.getByRole("dialog").getByRole("button",{name:/Học viên 2 HV002.*Chọn/}).waitFor();
    assert.equal(await v.getByRole("dialog").evaluate(e=>e.scrollWidth>e.clientWidth),false);await v.screenshot({path:`${output}/${name}-enrollment.png`});await v.keyboard.press("Escape");
    await v.goto(`${management}/students/${id(3)}`);await v.getByRole("button",{name:"Gói & quyền AI",exact:true}).click();await v.getByText("Quỹ AI chung: còn 5/7 lượt",{exact:false}).waitFor();
    assert.equal(await v.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await v.screenshot({path:`${output}/${name}-admin-plan.png`});await c.close();
  }
  const studentCtx=await context("student"),s=await studentCtx.newPage();s.on("pageerror",e=>errors.push(e.message));
  await s.goto(`${main}/student/settings?tab=subscriptions`);await s.getByRole("region",{name:"Gói học tập",exact:true}).getByText("Còn 5/7 lượt AI tuần này",{exact:false}).waitFor({timeout:90000});
  await s.screenshot({path:`${output}/desktop-student-plan.png`});plan="BASIC";await s.reload();await s.getByRole("region",{name:"Gói học tập",exact:true}).getByText("Cơ bản",{exact:true}).waitFor();await s.screenshot({path:`${output}/desktop-student-basic.png`});
  failPlan=true;await s.reload();await s.getByRole("region",{name:"Gói học tập",exact:true}).getByRole("alert").waitFor();failPlan=false;await s.getByRole("region",{name:"Gói học tập",exact:true}).getByRole("button",{name:"Thử lại",exact:true}).click();await s.getByRole("region",{name:"Gói học tập",exact:true}).getByText("Cơ bản",{exact:true}).waitFor();
  plan="PRO";await s.setViewportSize({width:390,height:844});await s.reload();await s.getByRole("region",{name:"Gói học tập",exact:true}).getByText("Còn 5/7 lượt AI tuần này",{exact:false}).waitFor();assert.equal(await s.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await s.screenshot({path:`${output}/mobile-student-plan.png`,fullPage:true});
  assert.deepEqual(errors,[]);console.log("PASS: fee-free course form; immediate paginated student list, duplicate protection, retry and one atomic enrollment request; Admin plan update/conflict/downgrade preserving shared usage; student Basic/Pro allowance; desktop/tablet/mobile.");
} catch(error) { if(debugPage) {await debugPage.screenshot({path:`${output}/failure.png`});console.log("UI DEBUG", await debugPage.locator("body").innerText(),errors);}throw error;} finally {await browser.close();}
