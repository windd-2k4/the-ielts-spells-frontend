import { adaptiveReasonText } from "@ielts/contracts";
import { hasReachedThreshold,isProvisional } from "@ielts/contracts";
import { ArrowClockwise, ArrowUpRight } from "@phosphor-icons/react";
import type { AdaptiveLearnerProfile } from "@ielts/contracts";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useStudioData, percent } from "../../features/adaptive-studio/studio";

const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-outline-variant/60 px-3 text-sm font-semibold disabled:opacity-50";

export default function StudentAdaptiveLearning({
  studentId,
}: {
  studentId: string;
  canManage: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const {
    data: profile,
    loading,
    error,
  } = useStudioData<AdaptiveLearnerProfile>(
    `/admin/adaptive-learning/learners/${studentId}/refresh`,
    revision,
    "POST",
  );
  const active = profile?.recommendations.find(
    (item) => item.status === "ACTIVE",
  );
  const known =
    profile?.knowledgeStates.filter((state) => state.evidenceCount >= 2) ?? [];
  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Học tập thích ứng</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Tóm tắt bằng chứng Reading. Mở Studio để phân tích và điều phối bài
            luyện.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={button}
            disabled={loading}
            onClick={() => setRevision((v) => v + 1)}
          >
            <ArrowClockwise size={16} />
            Làm mới
          </button>
          <Link
            className={`${button} bg-primary text-on-primary`}
            to={`/adaptive-learning/learners?learnerId=${studentId}`}
          >
            Mở Adaptive Learning Studio
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      {loading ? (
        <p className="py-8 text-sm text-on-surface-variant" role="status">
          Đang tải dữ liệu học tập…
        </p>
      ) : error ? (
        <p className="py-5 text-sm text-error" role="alert">
          {error}
        </p>
      ) : (
        profile && (
          <>
            {!profile.enabled && (
              <p className="mt-4 text-sm text-on-surface-variant">
                Học tập thích ứng đang tạm tắt.
              </p>
            )}
            <dl className="my-5 grid grid-cols-2 gap-4 border-y border-outline-variant/40 py-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-on-surface-variant">
                  Kiến thức có bằng chứng
                </dt>
                <dd className="mt-1 text-xl font-bold">{known.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">
                  Cần củng cố dưới 75%
                </dt>
                <dd className="mt-1 text-xl font-bold">
                  {known.filter((s) => !hasReachedThreshold(s,s.masteryProbability)).length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-variant">
                  Đề xuất đang ưu tiên
                </dt>
                <dd className="mt-1 text-xl font-bold">
                  {active ? "Có" : "Chưa có"}
                </dd>
              </div>
            </dl>
            <h3 className="text-sm font-bold">Bài luyện tiếp theo</h3>
            {active ? (
              <div className="mt-2">
                <p className="font-semibold text-primary">{active.title}</p>
                <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                  {adaptiveReasonText(active)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-on-surface-variant">
                Chưa có đề xuất phù hợp. Cần bài Reading đã công bố kết quả và
                hoạt động có nội dung luyện tập.
              </p>
            )}
            {!!known.length && (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="pb-3 text-left font-bold">
                    Kiến thức ưu tiên theo dõi · tối đa 5 mục
                  </caption>
                  <thead>
                    <tr className="border-b border-outline-variant/40 text-xs text-on-surface-variant">
                      <th className="py-2 font-medium">Kiến thức</th>
                      <th className="px-3 py-2 font-medium">
                        Thành thạo ước lượng
                      </th>
                      <th className="py-2 font-medium">Bằng chứng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...known]
                      .sort(
                        (a, b) => a.masteryProbability - b.masteryProbability,
                      )
                      .slice(0, 5)
                      .map((s) => (
                        <tr
                          key={s.componentCode}
                          className="border-b border-outline-variant/40"
                        >
                          <th className="py-3 font-medium">
                            {s.componentName}
                          </th>
                          <td className="px-3 py-3">
                            {isProvisional(s) ? "Sơ bộ · " : ""}{percent(s.masteryProbability)}
                          </td>
                          <td className="py-3">{s.evidenceCount} câu</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-4 text-xs leading-5 text-on-surface-variant">
              {known.length
                ? "Không quy đổi phần trăm thành IELTS Band. Bằng chứng, lỗi sai, can thiệp và lịch sử quyết định nằm trong Studio."
                : "Chưa có bằng chứng để đánh giá; không hiển thị 0% cho kiến thức chưa được theo dõi."}
            </p>
          </>
        )
      )}
    </section>
  );
}
