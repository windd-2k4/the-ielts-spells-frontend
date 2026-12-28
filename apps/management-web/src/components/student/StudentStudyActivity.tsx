import { ArrowClockwise, ArrowLeft, BookOpenText, Books, CalendarDots, CaretLeft, CaretRight, CircleNotch, Sparkle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { StudentStudyActivity as Activity } from "../../academic-types";
import { apiFetch } from "../../lib/api";

const masteryLabels: Record<string, string> = {
  NOT_LEARNED: "Chưa học", FAMILIAR: "Đã quen", MASTERED: "Đã nhớ",
};

export default function StudentStudyActivity({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(0);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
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

  const firstDayOffset = data.days.length
    ? (new Date(`${data.days[0].date}T00:00:00`).getDay() + 6) % 7
    : 0;
  const deckGroups = Array.from(data.notebook.content.reduce((groups, card) => {
    const name = card.topic?.trim() || "Từ chưa phân bộ";
    const cards = groups.get(name) ?? [];
    cards.push(card);
    groups.set(name, cards);
    return groups;
  }, new Map<string, typeof data.notebook.content>()), ([name, cards]) => ({ name, cards }));
  const activeDeck = deckGroups.find(deck => deck.name === selectedTopic);

  return <div className="grid gap-4 xl:grid-cols-[minmax(250px,0.82fr)_minmax(0,1.65fr)]">
    <section className="h-fit rounded-2xl border border-outline-variant/40 bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-primary"><CalendarDots size={21} /><h2 className="text-lg font-bold text-on-surface">Tần suất học</h2></div>
        <span className="text-xs font-medium text-on-surface-variant">30 ngày</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-on-surface-variant">Ngày có làm bài, ôn flashcard hoặc thêm từ, theo giờ Việt Nam.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat value={data.activeDaysLast7} label="ngày / 7 ngày" />
        <Stat value={data.activeDaysLast30} label="ngày / 30 ngày" />
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center" aria-label="Lịch hoạt động trong 30 ngày gần nhất">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(label => <span key={label} className="pb-1 text-[10px] font-semibold text-on-surface-variant">{label}</span>)}
        {Array.from({ length: firstDayOffset }, (_, index) => <span key={`empty-${index}`} aria-hidden="true" />)}
        {data.days.map(day => {
          const total = day.testAttempts + day.flashcardReviews + day.vocabularyAdded;
          return <div key={day.date} title={`${day.date}: ${day.testAttempts} lượt làm bài, ${day.flashcardReviews} lượt ôn, ${day.vocabularyAdded} từ mới`} className={`flex aspect-square items-center justify-center rounded-lg border text-xs font-semibold ${total ? "border-primary/30 bg-primary-container/35 text-primary" : "border-outline-variant/40 bg-surface-container-low text-on-surface-variant"}`}>
            {day.date.slice(8)}
          </div>;
        })}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-on-surface-variant"><span className="size-2.5 rounded-sm border border-primary/30 bg-primary-container/35" /> Có hoạt động học</div>
    </section>

    <section className="min-w-0 rounded-2xl border border-outline-variant/40 bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative flex size-11 items-center justify-center overflow-hidden rounded-xl bg-primary-container/35 text-primary"><BookOpenText size={25} weight="duotone" /><Sparkle size={12} weight="fill" className="absolute right-1 top-1" /></div>
          <div><h2 className="text-lg font-bold text-on-surface">Sổ từ vựng</h2><p className="text-xs text-on-surface-variant">{data.totalVocabulary} từ · {data.familiarVocabulary} đã quen · {data.masteredVocabulary} đã nhớ</p></div>
        </div>
        {loading && <span className="text-xs text-on-surface-variant">Đang tải trang…</span>}
      </div>

      {data.notebook.content.length === 0 ? <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-container-low px-5 py-8 text-center">
        <div className="relative mb-3 flex size-16 items-center justify-center rounded-2xl bg-primary-container/30 text-primary"><Books size={35} weight="duotone" /><Sparkle size={14} weight="fill" className="absolute right-1 top-1" /></div>
        <h3 className="font-semibold text-on-surface">Sổ từ đang chờ những từ đầu tiên</h3><p className="mt-1 max-w-sm text-sm text-on-surface-variant">Học viên chưa lưu từ vựng nào.</p>
      </div> : activeDeck ? <>
        <button type="button" onClick={() => setSelectedTopic(null)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-primary hover:bg-primary-container/20"><ArrowLeft size={17} /> Tất cả bộ từ</button>
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-primary-container/20 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs"><Books size={24} weight="duotone" /></div>
          <div className="min-w-0"><h3 className="truncate font-bold text-on-surface">{activeDeck.name}</h3><p className="text-xs text-on-surface-variant">{activeDeck.cards.length} từ trong trang này</p></div>
        </div>
        <div className="mt-3 divide-y divide-outline-variant/50">
          {activeDeck.cards.map(card => <VocabularyCard key={card.id} card={card} />)}
        </div>
      </> : <>
        <div className="mt-5 flex items-center justify-between gap-3"><div><h3 className="text-sm font-bold text-on-surface">Chọn bộ từ</h3><p className="mt-0.5 text-xs text-on-surface-variant">Mở một bộ để xem danh sách từ bên trong.</p></div><span className="text-xs text-on-surface-variant">{deckGroups.length} bộ</span></div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {deckGroups.map((deck, index) => <button key={deck.name} type="button" onClick={() => setSelectedTopic(deck.name)} className={`group relative flex min-h-[92px] items-center gap-3 overflow-hidden rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${deckColors[index % deckColors.length]}`}>
            <span className="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/75 text-primary shadow-xs"><Books size={27} weight="duotone" /><Sparkle size={12} weight="fill" className="absolute right-1 top-1" /></span>
            <span className="relative min-w-0"><strong className="block truncate text-sm text-on-surface">{deck.name}</strong><span className="mt-1 block text-xs text-on-surface-variant">{deck.cards.length} từ đang hiển thị</span></span>
            <span className="absolute -bottom-4 -right-2 rotate-[-14deg] text-primary/10 transition group-hover:scale-110"><BookOpenText size={72} weight="duotone" /></span>
          </button>)}
        </div>
      </>}

      {data.notebook.totalPages > 1 && <div className="mt-4 flex items-center justify-end gap-3 border-t border-outline-variant/40 pt-3 text-sm"><button type="button" aria-label="Trang trước" disabled={page === 0 || loading} onClick={() => { setSelectedTopic(null); setPage(value => value - 1); }} className="flex size-11 items-center justify-center rounded-xl border border-outline-variant/50 disabled:opacity-40"><CaretLeft size={16} /></button><span>Trang {page + 1}/{data.notebook.totalPages}</span><button type="button" aria-label="Trang sau" disabled={data.notebook.last || loading} onClick={() => { setSelectedTopic(null); setPage(value => value + 1); }} className="flex size-11 items-center justify-center rounded-xl border border-outline-variant/50 disabled:opacity-40"><CaretRight size={16} /></button></div>}
    </section>
  </div>;
}

function Stat({ value, label }: { value: number; label: string }) {
  return <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2"><strong className="text-lg text-primary">{value}</strong><span className="ml-1.5 text-xs text-on-surface-variant">{label}</span></div>;
}

const deckColors = [
  "border-[#E8D8DE] bg-[#FFF8FA]",
  "border-[#DDDCEF] bg-[#F8F7FF]",
  "border-[#D8E9E3] bg-[#F6FBF8]",
  "border-[#EAE2D3] bg-[#FFFBF4]",
];

function VocabularyCard({ card }: { card: Activity["notebook"]["content"][number] }) {
  return <article className="py-3 first:pt-1">
    <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-on-surface">{card.term}</strong><span className="rounded-md bg-primary-container/25 px-2 py-0.5 text-xs text-primary">{masteryLabels[card.masteryStatus]}</span></div>
    {card.meaning && <p className="mt-1 text-sm text-on-surface-variant">{card.meaning}</p>}
    {card.exampleSentence && <p className="mt-1 text-xs italic text-on-surface-variant">{card.exampleSentence}</p>}
    {card.note && <p className="mt-1 text-xs text-on-surface-variant">Ghi chú: {card.note}</p>}
  </article>;
}
