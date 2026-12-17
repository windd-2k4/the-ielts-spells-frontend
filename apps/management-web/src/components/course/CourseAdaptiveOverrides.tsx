import { useId, useState } from "react";
import {
  adaptiveReasonText,
  type AdaptiveLearnerProfile,
} from "@ielts/contracts";
import { apiFetch } from "../../lib/api";
import { useStudioData } from "../../features/adaptive-studio/studio";

type Override = {
  id: string;
  component_code: string;
  reason: string;
  created_by: string;
  created_at: string;
  locked_until: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  creator_name: string | null;
  canceller_name: string | null;
};
type Context = {
  profile: AdaptiveLearnerProfile;
  mappings: {
    id: string;
    title: string;
    componentCode: string;
    active: boolean;
  }[];
  overrideMaximumDays: number;
};
const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

export default function CourseAdaptiveOverrides({
  courseId,
  students,
}: {
  courseId: string;
  students: { id: string; fullName: string }[];
}) {
  const [learner, setLearner] = useState("");
  return (
    <details className="rounded-xl border border-outline-variant/50 bg-surface p-4">
      <summary className="cursor-pointer font-semibold">
        Bài luyện ưu tiên theo giáo viên
      </summary>
      <label className="my-3 block">
        Học viên đang học
        <select
          className="ml-2 rounded-lg"
          value={learner}
          onChange={(e) => setLearner(e.target.value)}
        >
          <option value="">Chọn học viên…</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.fullName}
            </option>
          ))}
        </select>
      </label>
      {learner && (
        <CourseAdaptiveOverrideForm
          key={learner}
          courseId={courseId}
          learner={learner}
        />
      )}
    </details>
  );
}

export function CourseAdaptiveOverrideForm({
  courseId,
  learner,
}: {
  courseId: string;
  learner: string;
}) {
  const id = useId();
  const base = `/admin/courses/${courseId}/adaptive-learning/learners/${learner}/overrides`;
  const [revision, setRevision] = useState(0);
  const context = useStudioData<Context>(`${base}/context`, revision);
  const history = useStudioData<Override[]>(base, revision);
  const [mapping, setMapping] = useState("");
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const maximum = context.data?.overrideMaximumDays;
  const active = context.data?.profile.recommendations.find(
    (r) => r.status === "ACTIVE",
  );
  const locked = history.data?.find(
    (o) => !o.cancelled_at && new Date(o.locked_until).getTime() > Date.now(),
  );
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setNotice("");
    try {
      await action();
      setRevision((r) => r + 1);
      setNotice("Đã cập nhật bài ưu tiên.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa cập nhật được.");
    } finally {
      setBusy(false);
    }
  }
  if (context.loading || history.loading)
    return <p role="status">Đang tải ghi đè…</p>;
  if (context.error || history.error)
    return <p role="alert">{context.error || history.error}</p>;
  return (
    <div className="space-y-3">
      {active && <p>{adaptiveReasonText(active)}</p>}
      {locked ? (
        <div>
          <p>
            Đang khóa đến{" "}
            {new Date(locked.locked_until).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}{" "}
            (giờ Việt Nam). {locked.reason}
          </p>
          <label htmlFor={`${id}-cancel`}>Lý do hủy sớm</label>
          <textarea
            id={`${id}-cancel`}
            className="block w-full rounded-lg"
            maxLength={1000}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <button
            type="button"
            className="rounded-lg border px-3 py-2"
            disabled={busy || !cancelReason.trim()}
            onClick={() => {
              if (
                window.confirm(
                  "Hủy khóa bài ưu tiên và cho phép hệ thống chọn lại?",
                )
              )
                void run(() =>
                  apiFetch(`${base}/${locked.id}/cancel`, {
                    method: "POST",
                    body: JSON.stringify({ reason: cancelReason.trim() }),
                  }),
                );
            }}
          >
            Hủy ghi đè
          </button>
        </div>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() =>
              apiFetch(base, {
                method: "POST",
                body: JSON.stringify({
                  contentMappingId: mapping,
                  reason: reason.trim(),
                  lockedUntil: new Date(until).toISOString(),
                }),
              }),
            );
          }}
        >
          <div>
            <label htmlFor={`${id}-mapping`}>Học liệu</label>
            <select
              id={`${id}-mapping`}
              required
              className="block w-full rounded-lg"
              value={mapping}
              onChange={(e) => setMapping(e.target.value)}
            >
              <option value="">Chọn học liệu…</option>
              {context.data?.mappings
                .filter(
                  (m) =>
                    m.active &&
                    context.data?.profile.knowledgeStates.some(
                      (s) =>
                        s.componentCode === m.componentCode &&
                        s.evidenceCount >= 2,
                    ),
                )
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-until`}>Khóa đến (giờ máy của bạn)</label>
            <small className="block" id={`${id}-limit`}>
              Tối đa {maximum} ngày
            </small>
            <input
              id={`${id}-until`}
              aria-describedby={`${id}-limit`}
              className="block w-full rounded-lg"
              required
              type="datetime-local"
              min={localDate(new Date(Date.now() + 60000))}
              max={
                maximum
                  ? localDate(new Date(Date.now() + maximum * 86400000))
                  : undefined
              }
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-reason`}>Lý do ưu tiên</label>
            <textarea
              id={`${id}-reason`}
              className="block w-full rounded-lg"
              required
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-primary px-3 py-2 text-on-primary"
            disabled={busy || !reason.trim() || !mapping || !until || !maximum}
          >
            {busy ? "Đang lưu…" : "Lưu bài ưu tiên và khóa"}
          </button>
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
      {history.data && history.data.length > 0 && (
        <details>
          <summary>Lịch sử ghi đè ({history.data.length})</summary>
          <ul>
            {history.data.map((o) => (
              <li key={o.id}>
                {o.reason} · {new Date(o.created_at).toLocaleString("vi-VN")} ·{" "}
                {o.cancelled_at
                  ? "Đã hủy"
                  : new Date(o.locked_until).getTime() > Date.now()
                    ? "Đang khóa"
                    : "Hết hạn"}{" "}
                · Người tạo: {o.creator_name ?? o.created_by}
                {o.cancelled_at &&
                  ` · Người hủy: ${o.canceller_name ?? o.cancelled_by} · Lý do hủy: ${o.cancellation_reason}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
