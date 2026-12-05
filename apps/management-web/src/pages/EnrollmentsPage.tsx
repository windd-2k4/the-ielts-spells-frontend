import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChatCircleDots, GraduationCap, Student, Users } from "@phosphor-icons/react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Course, Enrollment, EnrollmentStatus, Page, StudentSummary } from "../academic-types";
import { enrollmentStatusLabel } from "../academic-types";
import { Drawer, LoadState, PageHeader, PrimaryAction } from "../components/AdminUi";
import { apiFetch } from "../lib/api";

import AdmissionsLeads, { type ConsultingLead } from "../components/enrollment/AdmissionsLeads";
import ClassEnrollments from "../components/enrollment/ClassEnrollments";
import EnrollmentStudentPicker from "../components/enrollment/EnrollmentStudentPicker";
import { useAuth } from "../auth/AuthContext";
import { StudentsPage } from "./StudentsPage";

type TabType = "students" | "leads" | "enrollments";

export function EnrollmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { roles } = useAuth();
  const canActivate = roles.includes("admin");
  const initializedFromUrl = useRef(false);
  const [items, setItems] = useState<Enrollment[]>([]);
  const [classes, setClasses] = useState<Course[]>([]);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Enrollment | null>(null);

  // Placement drawer states
  const [studentId, setStudentId] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<StudentSummary | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<EnrollmentStatus>("ACTIVE");
  const [saving, setSaving] = useState(false);
  const [leadForEnrollment, setLeadForEnrollment] = useState<ConsultingLead | null>(null);

  // Dashboard tabs state
  const [activeTab, setActiveTab] = useState<TabType>("students");

  const deferredQuery = useDeferredValue(query);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [enrollmentPage, classPage, studentPage] = await Promise.all([
        apiFetch<Page<Enrollment>>("/admin/enrollments?size=200"),
        apiFetch<Page<Course>>("/admin/courses?size=100"),
        apiFetch<Page<StudentSummary>>("/admin/students?size=200"),
      ]);
      setItems(enrollmentPage.content);
      setClasses(classPage.content);
      setStudents(studentPage.content);
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không tải được dữ liệu tuyển sinh");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const requestedTab = searchParams.get("tab") as TabType | null;
    if (requestedTab && ["students", "leads", "enrollments"].includes(requestedTab)) setActiveTab(requestedTab);
  }, [searchParams]);

  useEffect(() => {
    if (initializedFromUrl.current || !classes.length) return;
    const requestedClassId = searchParams.get("courseId");
    const requestedStudentId = searchParams.get("studentId");
    if (searchParams.get("action") !== "create") return;
    initializedFromUrl.current = true;
    if (requestedClassId && classes.some(item => item.id === requestedClassId)) setClassId(requestedClassId);
    setEditing(null); setNotes(""); setStatus(canActivate ? "ACTIVE" : "PENDING"); setOpen(true);
    if (requestedStudentId) {
      void apiFetch<StudentSummary>(`/admin/students/${requestedStudentId}`)
        .then(student => { setSelectedStudent(student); setStudentId(student.id); })
        .catch(value => setError(value instanceof Error ? value.message : "Không tải được học viên đã chọn"));
    }
  }, [classes, searchParams, canActivate]);

  const visibleEnrollments = useMemo(
    () =>
      items.filter(item => {
        if (classId !== "all" && item.courseId !== classId) return false;
        const student = students.find(value => value.id === item.studentId);
        return `${student?.studentCode ?? ""} ${student?.fullName ?? ""} ${student?.email ?? ""} ${student?.phone ?? ""} ${item.notes ?? ""}`
          .toLowerCase().includes(deferredQuery.toLowerCase());
      }),
    [items, students, deferredQuery, classId]
  );

  function createPlacement(presetCourseId?: string) {
    if (presetCourseId) setClassId(presetCourseId);
    setEditing(null);
    setStudentId("");


    setSelectedStudent(null);
    setNotes("");
    setStatus(canActivate ? "ACTIVE" : "PENDING");
    setLeadForEnrollment(null);
    setOpen(true);
  }

  function editPlacement(item: Enrollment) {
    setEditing(item);
    setStudentId(item.studentId);
    setNotes(item.notes ?? "");
    setStatus(item.status);
    setLeadForEnrollment(null);
    setOpen(true);
  }

  // Handle incoming lead conversion
  const handleConvertLead = (lead: ConsultingLead) => {
    // Open placement drawer, pre-fill student details and interested course if available
    setEditing(null);
    setLeadForEnrollment(lead);
    if (lead.interestedCourseId && classes.some(item => item.id === lead.interestedCourseId)) {
      setClassId(lead.interestedCourseId);
    }
    setStudentId(lead.convertedStudentId ?? "");

    setSelectedStudent(null);
    const sourceLabel = lead.source ? `qua ${lead.source}` : "từ form tư vấn";
    const bandNote = lead.targetBand ? ` Target Band ${lead.targetBand}.` : "";
    setNotes(lead.notes ? `Yêu cầu tư vấn (${sourceLabel}): ${lead.notes}${bandNote}` : `Khách tư vấn ${sourceLabel}.${bandNote}`);
    setStatus(canActivate ? "ACTIVE" : "PENDING");
    setOpen(true);
  };

  async function savePlacement(event: FormEvent) {
    event.preventDefault();
    const convertingLead = Boolean(leadForEnrollment);
    setSaving(true);
    setError("");
    try {
      if (editing) {
        await apiFetch(`/admin/enrollments/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status, notes: notes || null }),
        });
      } else {
        if (!studentId) throw new Error("Hãy chọn một hồ sơ học viên trước khi ghi danh");
        const courseId = classId === "all" ? classes[0]?.id : classId;
        if (!courseId) throw new Error("Hãy chọn khóa học trước khi ghi danh");
        await apiFetch("/admin/enrollments", {
          method: "POST",
          body: JSON.stringify({
            courseId,
            studentId,
            status,
            notes: notes || null,
          }),
        });
        if (leadForEnrollment) {
          await apiFetch(`/admin/leads/${leadForEnrollment.id}/convert`, {
            method: "PATCH",
            body: JSON.stringify({ studentId }),
          });
        }
      }
      setOpen(false);
      setLeadForEnrollment(null);
      await load();
      if (convertingLead) selectTab("enrollments");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể lưu thông tin xếp lớp");
    } finally {
      setSaving(false);
    }
  }

  function selectTab(tab: TabType) {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set("tab", tab);
    next.delete("action");
    next.delete("studentId");
    setSearchParams(next, { replace: true });
  }

  return (
    <section className="space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/25 text-primary shadow-2xs ring-1 ring-primary/20">
            <GraduationCap size={18} weight="duotone" />
          </span>
          <h1 className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-on-surface">
            Tuyển sinh &amp; học viên
          </h1>
        </div>

        <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
      <nav className="flex shrink-0 gap-1 rounded-lg border border-outline-variant/35 bg-surface p-0.5" role="tablist" aria-label="Phân hệ tuyển sinh và học viên">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "students"}
          onClick={() => selectTab("students")}
          className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-bold transition ${
            activeTab === "students"
              ? "bg-primary text-on-primary shadow-xs"
              : "text-on-surface-variant hover:bg-primary-container/10 hover:text-primary"
          }`}
        >
          <Users size={16} /> Danh sách học viên
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "leads"}
          onClick={() => selectTab("leads")}
          className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-bold transition ${
            activeTab === "leads"
              ? "bg-primary text-on-primary shadow-xs"
              : "text-on-surface-variant hover:bg-primary-container/10 hover:text-primary"
          }`}
        >
          <ChatCircleDots size={16} /> Yêu cầu tư vấn
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "enrollments"}
          onClick={() => selectTab("enrollments")}
          className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-bold transition ${
            activeTab === "enrollments"
              ? "bg-primary text-on-primary shadow-xs"
              : "text-on-surface-variant hover:bg-primary-container/10 hover:text-primary"
          }`}
        >
          <Student size={16} /> Ghi danh &amp; xếp lớp
        </button>
      </nav>
          {activeTab === "enrollments" && <PrimaryAction onClick={() => createPlacement()}>Xếp học viên vào lớp</PrimaryAction>}
        </div>
      </div>

      {activeTab === "students" && <StudentsPage embedded />}

      {activeTab === "leads" && (
        <AdmissionsLeads
          courses={classes}
          onConvert={handleConvertLead}
          onOpenStudent={studentIdValue => navigate(`/students/${studentIdValue}`)}
        />
      )}

      {activeTab === "enrollments" && (
        <ClassEnrollments
          items={visibleEnrollments}
          allEnrollments={items}
          classes={classes}
          students={students}
          query={query}
          setQuery={setQuery}
          classId={classId}
          setClassId={setClassId}
          onEdit={editPlacement}
          onSelectStudent={sId => navigate(`/students/${sId}`)}
          onQuickAddToClass={courseId => createPlacement(courseId)}
          onRefresh={load}
        />
      )}

      <LoadState loading={loading && activeTab === "enrollments"} error={error} empty={false} onRetry={() => void load()} />

      {/* Placement Drawer */}
      {open && (
        <Drawer
          title={editing ? "Cập nhật lượt tham gia" : "Xếp học viên vào lớp"}
          description={
            editing
              ? "Điều chỉnh trạng thái hoặc ghi chú của lượt ghi danh."
              : "Chọn lớp và chọn học viên từ danh sách hoặc tìm kiếm."
          }
          onClose={() => setOpen(false)}
        >
          <form className="space-y-4 flex flex-col h-full" onSubmit={savePlacement}>
            <div className="space-y-4 flex-1">
              {!editing && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Lớp học</label>
                    <select
                      required
                      value={classId === "all" ? classes[0]?.id ?? "" : classId}
                      onChange={event => setClassId(event.target.value)}
                      className="px-4 py-2 border border-outline-variant/60 rounded-xl bg-surface text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                    >
                      {classes.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <EnrollmentStudentPicker value={selectedStudent} disabled={saving} enrolledIds={items.filter(item => item.courseId === (classId === "all" ? classes[0]?.id : classId)).map(item => item.studentId)} onChange={student => { setSelectedStudent(student); setStudentId(student?.id ?? ""); }} />
                  <p className="text-sm text-on-surface-variant">Sau khi ghi danh: <strong>{status === "ACTIVE" ? "Đang học" : "Chờ xác nhận học vụ"}</strong></p>
                </>
              )}

              {editing && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Trạng thái</label>
                  <select
                    value={status}
                    onChange={event => setStatus(event.target.value as EnrollmentStatus)}
                    className="px-4 py-2 border border-outline-variant/60 rounded-xl bg-surface text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                  >
                    {Object.entries(enrollmentStatusLabel).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Ghi chú</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={event => setNotes(event.target.value)}
                  placeholder="Thông tin bàn giao, nhu cầu đặc biệt..."
                  className="px-4 py-2.5 border border-outline-variant/60 rounded-xl bg-surface text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none resize-none transition-all"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs font-semibold text-error bg-error-container/20 border border-error/20 p-3 rounded-xl" role="alert">
                {error}
              </p>
            )}

            <footer className="sticky bottom-0 flex justify-end gap-3 pt-4 border-t border-outline-variant/20 bg-surface">
              <button
                type="button"
                className="px-5 py-2.5 border border-outline-variant/60 hover:bg-surface-container rounded-full text-sm font-semibold transition-colors"
                onClick={() => setOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || (!editing && (!classes.length || !studentId || !selectedStudent))}
                className="px-5 py-2.5 bg-primary hover:opacity-95 text-on-primary rounded-full text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Xác nhận xếp lớp"}
              </button>
            </footer>
          </form>
        </Drawer>
      )}
    </section>
  );
}
