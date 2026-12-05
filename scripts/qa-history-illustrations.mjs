// Isolated UI fixtures: never send business requests to a live database/account.
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const management = "http://localhost:5174", main = "http://localhost:3000", output = "D:/KLTN/artifacts/history-illustrations";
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
      if(path.includes("/student/test-assets/qa-cover-")&&path.endsWith("/signed-url")){const index=Number(path.match(/qa-cover-(\d+)/)[1]);return route.fulfill({json:{url:`${main}/images/practice/${["reading-orbit-book.png","listening-orbit-headphones.png","writing-orbit-pen.png","speaking-orbit-microphone.png"][(index+(index>=4?1:0))%4]}`}});}
      if(path==="/api/v1/student/portal/attempts")return route.fulfill({json:Array.from({length:12},(_,i)=>({attemptId:id(910+i),assignmentId:null,attemptOrigin:"SELF_PRACTICE",coverImage:i===9?{}:{fileUrl:`/student/test-assets/qa-cover-${i}/content`},title:["Reading Passage 1: Birds and migration","Listening Part 1: A day at university","Writing Task 2: Modern education","AI Speaking Examiner - Full Mock Test"][i%4],skill:["READING","LISTENING","WRITING","SPEAKING"][i%4],status:i===3?"IN_PROGRESS":"SUBMITTED",startedAt:"2026-12-04T08:00:00+07:00",submittedAt:i===3?null:"2026-12-04T08:20:00+07:00",score:null,maxScore:40,correctCount:null,totalQuestions:40}))});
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
 const ctx=await context("student"),p=await ctx.newPage();debugPage=p;p.on("pageerror",e=>errors.push(e.message));
 await p.goto(`${main}/student/history`);const rows=p.locator("tbody tr");await rows.first().locator("img").waitFor({timeout:90000});
 await p.waitForFunction(()=>Array.from(document.querySelectorAll("tbody img")).every((i,index)=>i.complete&&i.naturalWidth>0&&(index===9||!i.src.includes("_next/image"))));
 assert.equal(await rows.count(),10);assert.equal(await p.locator("tbody img").count(),10);
 const first=await rows.nth(0).locator("img").getAttribute("src"),anotherReading=await rows.nth(4).locator("img").getAttribute("src");assert.notEqual(first,anotherReading);assert(!first.includes("_next/image"),"Uses returned test cover rather than generic skill image");assert((await rows.nth(9).locator("img").getAttribute("src")).includes("_next/image"),"Missing cover uses local fallback");
 for(let i=0;i<4;i++){const row=rows.nth(i);const img=await row.locator("img").boundingBox(),title=await row.getByRole("link").first().boundingBox();assert(img&&title&&img.x+img.width<=title.x);const frame=await row.locator("td").first().locator("span[aria-hidden=true]").boundingBox();assert(frame&&frame.width===64&&frame.height===48);}
 await p.screenshot({path:`${output}/desktop-light.png`,fullPage:true});
 await p.getByPlaceholder("Tìm theo tên bài...").fill("Speaking");await p.waitForFunction(()=>document.querySelectorAll("tbody tr").length===3);assert.equal(await p.locator("tbody img").count(),3);await p.getByRole("link",{name:"Tiếp tục",exact:true}).waitFor();
 await p.getByPlaceholder("Tìm theo tên bài...").fill("");await p.waitForFunction(()=>document.querySelectorAll("tbody tr").length===10);
 await p.getByRole("button",{name:/Tài khoản của/}).click();await p.getByRole("button",{name:"Chuyển sang giao diện tối",exact:true}).click();await p.keyboard.press("Escape");await p.screenshot({path:`${output}/desktop-dark.png`,fullPage:true});
 await p.setViewportSize({width:390,height:844});await p.reload();await p.locator("tbody img").first().waitFor();await p.waitForFunction(()=>Array.from(document.querySelectorAll("tbody img")).every(i=>i.complete&&i.naturalWidth>0));assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:`${output}/mobile-dark.png`,fullPage:true});
 assert.deepEqual(errors,[]);console.log("PASS: each test cover loads as a 64x48 thumbnail left of its title, different covers for same skill, local fallback for missing covers; search and continue links preserved; light/dark and mobile fit.");
} catch(error) {if(debugPage){await debugPage.screenshot({path:`${output}/failure.png`});console.log("DEBUG",await debugPage.locator("body").innerText(),errors);}throw error;} finally {await browser.close();}
