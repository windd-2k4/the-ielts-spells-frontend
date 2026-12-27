import { ArrowClockwise, BookOpenText, CalendarDots, CaretLeft, CaretRight, CircleNotch } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { StudentStudyActivity as Activity } from "../../academic-types";
import { apiFetch } from "../../lib/api";

const masteryLabels: Record<string, string> = {
  NOT_LEARNED: "Chưa học", FAMILIAR: "Đã quen", MASTERED: "Đã nhớ",
};

export default function StudentStudyActivity({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    void apiFetch<Activity>(`/admin/students/${studentId}/study-activity?page=${page}&size=20`)
      .then(value => { if (!cancelled) setData(value); })
      .catch(value => { if (!cancelled) setError(value instanceof Error ? value.message : "Không tải được dữ liệu học tập"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [studentId, page, retry]);

  if (loading && !data) return <div className="flex items-center gap-2 rounded-2xl border border-outline-variant/40 bg-surface p-6 text-on-surface-variant"><CircleNotch size={20} className="animate-spin" /> Đang tải sổ từ vựng...</div>;
  if (error) return <div className="rounded-2xl border border-error/30 bg-surface p-6 text-error"><p>{error}</p><button type="button" className="mt-3 inline-flex items-center gap-2 font-semibold" onClick={() => setRetry(value => value + 1)}><ArrowClockwise size={16} /> Thử lại</button></div>;
  if (!data) return null;

  return <div className="space-y-4">
    <section className="rounded-2xl border border-outline-variant/40 bg-surface p-5 shadow-xs">
      <div className="flex items-center gap-2 text-primary"><CalendarDots size={22} /><h2 className="text-lg font-bold text-on-surface">Tần suất học</h2></div>
      <p className="mt-1 text-sm text-on-surface-variant">Ngày có lượt làm bài, ôn flashcard hoặc thêm từ vào sổ; theo giờ Việt Nam. Không tính thời gian mở trang.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Stat value={data.activeDaysLast7} label="ngày hoạt động / 7 ngày" />
        <Stat value={data.activeDaysLast30} label="ngày hoạt động / 30 ngày" />
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5 sm:grid-cols-10 lg:grid-cols-15" aria-label="Hoạt động trong 30 ngày gần nhất">
        {data.days.map(day => {
          const total = day.testAttempts + day.flashcardReviews + day.vocabularyAdded;
          return <div key={day.date} title={`${day.date}: ${day.testAttempts} lượt làm bài, ${day.flashcardReviews} lượt ôn, ${day.vocabularyAdded} từ mới`} className={`flex min-h-10 items-center justify-center rounded-lg border text-xs font-semibold ${total ? "border-primary/30 bg-primary-container/35 text-primary" : "border-outline-variant/40 bg-surface-container-low text-on-surface-variant"}`}>
            {day.date.slice(8)}
          </div>;
        })}
      </div>
      <p className="mt-2 text-xs text-on-surface-variant">Mỗi ô là một ngày trong tháng; ô màu hồng có hoạt động học được ghi nhận.</p>
    </section>

    <section className="rounded-2xl border border-outline-variant/40 bg-surface p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><BookOpenText size={22} className="text-primary" /><h2 className="text-lg font-bold">Sổ từ vựng</h2></div><span className="text-sm text-on-surface-variant">{data.totalVocabulary} từ · {data.familiarVocabulary} đã quen · {data.masteredVocabulary} đã nhớ</span></div>
      {loading && <p className="mt-3 text-sm text-on-surface-variant">Đang tải trang...</p>}
      {data.notebook.content.length === 0 ? <p className="mt-5 rounded-xl bg-surface-container-low p-5 text-sm text-on-surface-variant">Học viên chưa lưu từ vựng nào.</p> : <div className="mt-4 divide-y divide-outline-variant/50">
        {data.notebook.content.map(card => <article key={card.id} className="py-3 first:pt-0">
          <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-on-surface">{card.term}</strong><span className="rounded-md bg-primary-container/25 px-2 py-0.5 text-xs text-primary">{masteryLabels[card.masteryStatus]}</span>{card.topic && <span className="text-xs text-on-surface-variant">{card.topic}</span>}</div>
          {card.meaning && <p className="mt-1 text-sm text-on-surface-variant">{card.meaning}</p>}
          {card.exampleSentence && <p className="mt-1 text-xs italic text-on-surface-variant">{card.exampleSentence}</p>}
          {card.note && <p className="mt-1 text-xs text-on-surface-variant">Ghi chú: {card.note}</p>}
        </article>)}
      </div>}
      {data.notebook.totalPages > 1 && <div className="mt-4 flex items-center justify-end gap-3 text-sm"><button type="button" aria-label="Trang trước" disabled={page === 0 || loading} onClick={() => setPage(value => value - 1)} className="rounded-lg border border-outline-variant/50 p-2 disabled:opacity-40"><CaretLeft size={16} /></button><span>Trang {page + 1}/{data.notebook.totalPages}</span><button type="button" aria-label="Trang sau" disabled={data.notebook.last || loading} onClick={() => setPage(value => value + 1)} className="rounded-lg border border-outline-variant/50 p-2 disabled:opacity-40"><CaretRight size={16} /></button></div>}
    </section>
  </div>;
}

function Stat({ value, label }: { value: number; label: string }) {
  return <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3"><strong className="text-xl text-primary">{value}</strong><span className="ml-2 text-sm text-on-surface-variant">{label}</span></div>;
}
