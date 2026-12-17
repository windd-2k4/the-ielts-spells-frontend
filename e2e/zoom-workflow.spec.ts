import { test, expect, staffSession, qaOrigin, pageOf } from "./fixtures";

test("Zoom settings keep saved secrets hidden and save connection once", async ({ page }) => {
  await staffSession(page);
  await page.route("http://127.0.0.1:5396/**", route=>route.continue());
  let settings = { enabled:true, mode:"BASIC", configured:true, apiConfigured:true, encryptionReady:true, accountId:"qa-account", clientId:"qa-client", hostId:"teacher@example.test", hasClientSecret:true, hasWebhookSecret:true };
  let writes = 0;
  await page.route(`${qaOrigin}/api/v1/admin/settings/zoom`, async route => {
    if(route.request().method()==="PUT") {
      writes++;
      const request=route.request().postDataJSON();
      expect(request.clientSecret).toBe(""); expect(request.webhookSecret).toBe("");
      settings={...settings,hostId:request.hostId};
    }
    await route.fulfill({json:settings});
  });
  await page.route(`${qaOrigin}/api/v1/admin/settings/zoom/check`, route=>route.fulfill({status:204}));
  await page.goto("/settings/zoom");
  await expect(page.getByRole("heading",{name:"Kết nối Zoom"})).toBeVisible();
  await expect(page.getByLabel("Client Secret",{exact:true})).toHaveValue("");
  await page.getByLabel("Email hoặc ID tài khoản chủ trì").fill("host@example.test");
  await page.getByRole("button",{name:"Lưu kết nối",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu kết nối");
  expect(writes).toBe(1);
  await page.getByRole("button",{name:"Kiểm tra kết nối đã lưu"}).click();
  await expect(page.getByRole("status")).toContainText("Đã xác thực Zoom");
  await page.screenshot({path:"test-results/zoom/settings-desktop.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByLabel("Email hoặc ID tài khoản chủ trì")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/zoom/settings-mobile.png",fullPage:true});
});

test("Room creation and manual name review work without chat on desktop and mobile", async ({page})=>{
  await staffSession(page);
  await page.route("http://127.0.0.1:5396/**", route=>route.continue());
  const courseId="22222222-2222-4222-8222-222222222222", sessionId="33333333-3333-4333-8333-333333333333", studentId="44444444-4444-4444-8444-444444444444";
  const prefix=`/api/v1/admin/courses/${courseId}`;
  const student={recordId:"record-1",studentId,studentCode:"HV001",fullName:"Nguyễn Phương Anh",email:null,avatarPath:null,status:"PENDING",joinedAt:null,leftAt:null,durationSeconds:null,interactionCount:0,source:"MANUAL",note:null,importEligible:true};
  const session={sessionId,sessionNo:1,title:"Listening practice",startsAt:"2026-12-16T12:00:00Z",endsAt:"2026-12-16T13:00:00Z",teacherName:"Giáo viên",sheetStatus:"DRAFT",totalStudents:1,markedCount:0,presentCount:0,lateCount:0,leftEarlyCount:0,absentCount:0,excusedCount:0,pendingCount:1,attendanceRate:0,lockedAt:null};
  const rules={minimumAttendancePercent:75,lateMinutes:10,earlyLeaveMinutes:10,timeZone:"Asia/Ho_Chi_Minh",confirmed:true,updatedAt:null};
  let roomCreated=false;
  let confirmed=false;
  await page.route(`${qaOrigin}/api/v1/admin/**`,async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path===`${prefix}/attendance/sessions/${sessionId}/zoom/room`) {roomCreated=true;return route.fulfill({json:{meetingId:"12345678901",joinUrl:"https://zoom.us/j/12345678901"}});}
    if(path.endsWith("/zoom/jobs/job-1/preview")) return route.fulfill({json:{fingerprint:"test-fingerprint",alreadyImported:false,rules,warnings:["Không có chat không đồng nghĩa vắng."],rows:[{key:"0",displayName:"Nguyen Phuong Anh (iPhone)",email:null,interactionCount:0,durationSeconds:3500,suggestedStudentId:null,suggestedStatus:"PRESENT",warning:"Chọn học viên phù hợp."}]}});
    if(path.endsWith("/zoom/jobs/job-1/confirm")) { const request=route.request().postDataJSON();expect(request.choices[0].studentId).toBe(studentId);confirmed=true;return route.fulfill({json:{session,students:[{...student,status:"PRESENT",importEligible:false}]}}); }
    if(path===`${prefix}/attendance/sessions/${sessionId}/zoom`) return route.fulfill({json:{enabled:true,configured:true,mode:"BASIC",meetingId:roomCreated?"12345678901":null,meetingUuid:null,joinUrl:roomCreated?"https://zoom.us/j/12345678901":null,canCreateRoom:true,jobs:[{id:"job-1",meetingId:"12345678901",meetingUuid:"qa-occurrence",startedAt:session.startsAt,status:"READY",attempts:0,message:null,updatedAt:null,source:"BASIC",endedAt:session.endsAt,autoDraftedAt:null}]}});
    if(path===`${prefix}/attendance/sessions`) return route.fulfill({json:[session]});
    if(path===`${prefix}/attendance/sessions/${sessionId}`) return route.fulfill({json:{session,students:[student]}});
    if(path===`${prefix}/attendance/rules`) return route.fulfill({json:rules});
    if(path.endsWith("/imports") || path==="/api/v1/admin/zoom/unmatched") return route.fulfill({json:[]});
    if(path===prefix) return route.fulfill({json:{id:courseId,name:"IELTS Foundation",code:"ZOOM-QA",skillPair:"LISTENING_READING",status:"ACTIVE",totalSessions:12,capacity:15,startsOn:"2026-12-01",endsOn:"2027-02-01",isActive:true,isPublic:false,targetBand:5.5}});
    if(path===`${prefix}/students` || path==="/api/v1/admin/enrollments") return route.fulfill({json:pageOf([])});
    return route.fallback();
  });
  await page.goto(`/courses/${courseId}?tab=attendance`);
  await page.getByRole("button",{name:"Tạo phòng cho buổi học"}).click();
  await expect(page.getByRole("button",{name:"Bắt đầu lớp",exact:true})).toBeEnabled();
  await page.getByRole("button",{name:"Đồng bộ & đối chiếu Zoom"}).click();
  await page.getByRole("button",{name:"Đối chiếu thủ công",exact:true}).first().click();
  await expect(page.getByRole("heading",{name:"Đối chiếu người tham gia"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Nguyễn Phương Anh · HV001"})).toBeVisible();
  await page.getByRole("heading",{name:"Đối chiếu người tham gia"}).scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/zoom/review-desktop.png"});
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("heading",{name:"Đối chiếu người tham gia"}).scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/zoom/review-mobile.png"});
  await page.getByRole("button",{name:"Nguyễn Phương Anh · HV001"}).click();
  await page.getByRole("button",{name:"Đã chọn",exact:true}).click();
  await expect(page.getByLabel("Học viên cho Nguyen Phuong Anh (iPhone)")).toHaveValue(studentId);
  await page.getByRole("checkbox",{name:/Tôi đã kiểm tra đúng buổi học/}).check();
  await page.getByRole("button",{name:"Xác nhận nhập vào bản nháp"}).click();
  await expect(page.getByRole("status")).toContainText("Đã nhập vào bản nháp");
  expect(confirmed).toBe(true);
});
