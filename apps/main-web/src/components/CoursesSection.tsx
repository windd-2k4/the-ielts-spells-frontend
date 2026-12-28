"use client";

import { useEffect, useState } from "react";
import ScrollReveal from "./ScrollReveal";
import OptimizedImage from "./OptimizedImage";
import { Clock, Check, X, ArrowRight, Star } from "@phosphor-icons/react";
import { useLandingSection } from "./LandingContentProvider";
import { resolveLandingMedia } from "@/lib/landingContent";

interface Course {
  id: string;
  category: "kickstart" | "stepping-stone" | "intensive";
  badge: string;
  title: string;
  level: string;
  duration: string;
  target: string;
  highlights: string[];
  description: string;
  popular?: boolean;
  image: string;
  detailImage: string;
  entry?: string;
  outcome?: string;
  schedule?: string;
  curriculum?: { skill: string; detail: string }[];
}

const COURSES: Course[] = [
  {
    id: "kickstart",
    category: "kickstart",
    badge: "Kickstart",
    title: "IELTS Kickstart",
    level: "Người mới bắt đầu",
    duration: "32 buổi",
    target: "Xây nền tảng tiếng Anh và làm quen IELTS",
    highlights: [
      "Nền tảng ngữ pháp, từ vựng và phát âm",
      "Làm quen cả 4 kỹ năng IELTS",
      "8 buổi bổ trợ cùng trợ giảng",
    ],
    description: "Dành cho người mới bắt đầu hoặc muốn xây lại nền tảng tiếng Anh trước khi chinh phục IELTS.",
    popular: true,
    image: "https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=800&q=80",
    detailImage: "/course-details/kickstart.png",
    entry: "Người mới bắt đầu, mất gốc hoặc đã có nền tảng tiếng Anh cơ bản.",
    outcome: "Sẵn sàng học IELTS ở các band điểm tiếp theo.",
    schedule: "23 buổi học chính, 1 buổi kiểm tra và 8 buổi bổ trợ cùng trợ giảng.",
    curriculum: [
      { skill: "Listening", detail: "Nghe ý chính và chi tiết trong hội thoại, bài nghe ngắn; làm quen dạng bài IELTS." },
      { skill: "Reading", detail: "Đọc đoạn văn ngắn, tìm thông tin bằng scanning và nhận diện từ đồng nghĩa." },
      { skill: "Writing", detail: "Viết câu đúng ngữ pháp, đoạn văn mạch lạc và làm quen biểu đồ Task 1." },
      { skill: "Speaking", detail: "Chuẩn hóa phát âm IPA, trọng âm, nối âm và luyện Part 1 & 2." },
      { skill: "Grammar", detail: "Hệ thống hóa các thì và cấu trúc ngữ pháp cốt lõi." },
    ],
  },
  {
    id: "stepping-stone",
    category: "stepping-stone",
    badge: "Stepping Stone",
    title: "IELTS Stepping Stone 4.0 → 5.0+",
    level: "Đầu vào 4.0–4.5",
    duration: "32 buổi",
    target: "IELTS 5.0+ ở cả 4 kỹ năng",
    highlights: [
      "Chiến lược làm bài Listening & Reading",
      "Viết Task 1, Task 2 và luyện Speaking 3 Parts",
      "8 buổi bổ trợ cùng trợ giảng",
    ],
    description: "Hoàn thiện nền tảng ngôn ngữ và kỹ năng làm bài để hướng đến IELTS 5.0+.",
    image: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=800&q=80",
    detailImage: "/course-details/stepping-stone.png",
    entry: "IELTS 4.0–4.5 hoặc tương đương.",
    outcome: "IELTS 5.0+ toàn diện 4 kỹ năng.",
    schedule: "22 buổi học chính, 2 buổi kiểm tra và 8 buổi bổ trợ cùng trợ giảng.",
    curriculum: [
      { skill: "Listening", detail: "Nghe ý chính, chi tiết và xử lý các dạng bài IELTS." },
      { skill: "Reading", detail: "Định vị thông tin và xử lý các dạng bài IELTS Reading." },
      { skill: "Writing", detail: "Phát triển ý, viết Task 1 và Task 2 mạch lạc." },
      { skill: "Speaking", detail: "Luyện phản xạ, phát âm và trình bày ý cho cả 3 Parts." },
    ],
  },
  {
    id: "sw-intensive",
    category: "intensive",
    badge: "Intensive",
    title: "Intensive Writing & Speaking",
    level: "Đầu vào W&S 5.0–6.0+",
    duration: "30 buổi",
    target: "Tăng 0.5–1.5 band Writing & Speaking",
    highlights: [
      "Chuyên sâu cặp kỹ năng Speaking + Writing",
      "Viết bài mạch lạc và phát triển lập luận",
      "Luyện phản xạ cho cả 3 Parts Speaking",
    ],
    description: "Phát triển tư duy lập luận, khả năng diễn đạt và phản xạ ngôn ngữ cho Writing & Speaking.",
    image: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=80",
    detailImage: "/course-details/intensive-ws.png",
    entry: "IELTS Writing & Speaking 5.0–6.0+.",
    outcome: "Mục tiêu tăng 0.5–1.5 band.",
    schedule: "20 buổi học chính, 2 buổi kiểm tra và 8 buổi bổ trợ cùng trợ giảng. Buổi Speaking giới hạn tối đa 8 học viên.",
    curriculum: [
      { skill: "Writing", detail: "Phân tích đề, phát triển ý, xây dựng lập luận và viết bài mạch lạc." },
      { skill: "Speaking", detail: "Phát triển ý tự nhiên cho cả 3 Parts và luyện trả lời linh hoạt." },
    ],
  },
  {
    id: "lr-intensive",
    category: "intensive",
    badge: "Intensive",
    title: "Intensive Listening & Reading",
    level: "Đầu vào L&R 5.0–6.0+",
    duration: "20 buổi",
    target: "Tăng 0.5–1.5 band Listening & Reading",
    highlights: [
      "Chuyên sâu cặp kỹ năng Listening + Reading",
      "Phương pháp Core Listening",
      "Phương pháp Two-Track Reading",
    ],
    description: "Củng cố nghe hiểu, đọc hiểu, tốc độ và độ chính xác khi làm bài IELTS.",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80",
    detailImage: "/course-details/intensive-lr.png",
    entry: "IELTS Listening & Reading 5.0–6.0+.",
    outcome: "Mục tiêu tăng 0.5–1.5 band.",
    schedule: "20 buổi, khoảng 2 giờ mỗi buổi.",
    curriculum: [
      { skill: "Listening", detail: "Nghe ý chính và chi tiết, xử lý dạng bài theo phương pháp Core Listening." },
      { skill: "Reading", detail: "Định vị thông tin, xử lý bài phức tạp theo phương pháp Two-Track Reading." },
    ],
  },
];

export default function CoursesSection() {
  const content = useLandingSection("courses");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  useEffect(() => {
    if (!selectedCourse) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedCourse(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCourse]);

  const enabledCourseItems = content?.items?.filter(item => item.enabled) ?? [];
  const courses: Course[] = enabledCourseItems.length ? enabledCourseItems.map(item => ({
    id: item.id,
    category: item.id === "kickstart" ? "kickstart" : item.id === "stepping-stone" ? "stepping-stone" : "intensive",
    badge: item.badge || "Khóa học",
    title: item.title || "Khóa học IELTS",
    level: item.subScore || item.badge,
    duration: item.subtitle,
    target: item.score,
    highlights: item.items.filter(child => child.enabled).map(child => child.title),
    description: item.description,
    popular: item.featured,
    image: resolveLandingMedia(item.mediaPath),
    detailImage: resolveLandingMedia(item.detailMediaPath || item.mediaPath),
  })) : COURSES;
  const filteredCourses = activeTab === "all" ? courses : courses.filter((c) => c.category === activeTab);

  return (
    <section id="courses" className="section-padding bg-white relative border-b border-[#F3E8C4]">
      <div className="lp-container">
        {/* Header & Filter Tabs */}
        <ScrollReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="space-y-3 max-w-xl">
              <div data-cms-path="courses.eyebrow" data-cms-label="Nhãn section" className="inline-block px-4 py-1 bg-[#FEF9C3] text-[#894C5B] rounded-full text-xs font-bold uppercase tracking-wider border border-[#F3E8C4]">
                {content?.eyebrow ?? "Các Khóa Học IELTS"}
              </div>
              <h2 data-cms-path="courses.title" data-cms-label="Tiêu đề section" className="font-display text-3xl sm:text-4xl font-extrabold text-[#1E1B18]">
                {content?.title ?? "Lộ trình thiết kế chuẩn cho từng mục tiêu"}
              </h2>
              <p data-cms-path="courses.description" data-cms-label="Mô tả section" className="text-base text-[#5C5752]">
                {content?.description ?? "Chọn khóa học phù hợp với xuất phát điểm và nhu cầu bứt phá của bạn."}
              </p>
            </div>

            {/* Tabs Filter */}
            <div className="flex flex-wrap gap-2 bg-[#FEFDF5] p-1.5 rounded-2xl border border-[#F3E8C4]">
              {[
                { id: "all", label: "Tất cả" },
                { id: "kickstart", label: "Khoá Kickstart" },
                { id: "stepping-stone", label: "Khoá Stepping Stone" },
                { id: "intensive", label: "Khoá Chuyên Sâu (Intensive)" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    activeTab === tab.id
                      ? "bg-[#F5C842] text-[#1E1B18] shadow-sm font-bold"
                      : "text-[#5C5752] hover:text-[#1E1B18] hover:bg-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* Course Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {filteredCourses.map((course, idx) => (
            <ScrollReveal key={course.id} delay={((idx % 4) + 1) as 1 | 2 | 3}>
              <div
                data-cms-path={`courses.items.${course.id}`}
                data-cms-label="Thẻ khóa học"
                className={`bg-[#FEFDF5] rounded-3xl overflow-hidden border transition-all duration-300 flex flex-col justify-between h-full group hover:shadow-xl ${
                  course.popular
                    ? "border-2 border-[#F5C842] shadow-md relative"
                    : "border-[#F3E8C4] hover:border-[#F5C842]"
                }`}
              >
                {course.popular && (
                  <div className="absolute top-4 right-4 z-10 bg-[#F5C842] text-[#1E1B18] px-3 py-1 rounded-full text-xs font-extrabold shadow-md flex items-center gap-1">
                    <Star size={14} weight="fill" />
                    <span>NỔI BẬT</span>
                  </div>
                )}

                <div>
                  {/* Card Image */}
                  <div className="h-48 relative overflow-hidden bg-gray-100">
                    <OptimizedImage
                      fill
                      sizes="(max-width: 768px) 100vw, 320px"
                      data-cms-path={`courses.items.${course.id}.mediaPath`}
                      data-cms-label="Ảnh khóa học"
                      src={course.image}
                      alt={course.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B18]/70 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-white text-xs gap-2">
                      <span className="bg-[#894C5B] px-2.5 py-1.5 rounded-lg font-bold whitespace-nowrap shrink-0">
                        {course.level}
                      </span>
                      <span className="flex items-center gap-1 bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0">
                        <Clock size={14} className="shrink-0" />
                        <span>{course.duration}</span>
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-6 space-y-4">
                    <h3 data-cms-path={`courses.items.${course.id}.title`} data-cms-label="Tên khóa học" className="font-display text-xl font-bold text-[#1E1B18] group-hover:text-[#894C5B] transition-colors">
                      {course.title}
                    </h3>
                    <p data-cms-path={`courses.items.${course.id}.description`} data-cms-label="Mô tả khóa học" className="text-xs text-[#5C5752] line-clamp-2 leading-relaxed">
                      {course.description}
                    </p>

                    <div className="space-y-2 pt-2 border-t border-[#F3E8C4]/60">
                      {course.highlights.map((h, i) => (
                        <div key={i} data-cms-path={`courses.items.${course.id}.items.${content?.items.find(item => item.id === course.id)?.items[i]?.id || i}`} data-cms-label="Điểm nổi bật" className="flex items-start gap-2 text-xs text-[#1E1B18]">
                          <Check size={16} weight="bold" className="text-[#F5C842] shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Footer Action */}
                <div className="p-6 pt-0">
                  <button
                    onClick={() => setSelectedCourse(course)}
                    className="w-full py-3 rounded-2xl border-2 border-[#F5C842] bg-[#F5C842]/10 hover:bg-[#F5C842] text-[#1E1B18] font-bold text-sm transition-all flex items-center justify-center gap-2"
                  >
                    <span>Xem Chi Tiết Khóa Học</span>
                    <ArrowRight size={16} weight="bold" />
                  </button>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>

      {selectedCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết khóa học ${selectedCourse.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in"
          onClick={() => setSelectedCourse(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full max-h-[95vh] overflow-y-auto border border-[#F3E8C4] shadow-2xl relative p-3 sm:p-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedCourse(null)}
              className="absolute top-5 right-5 p-2.5 rounded-full bg-black/60 hover:bg-black text-white transition-all z-20 shadow-lg backdrop-blur-sm"
              title="Đóng chi tiết"
            >
              <X size={22} weight="bold" />
            </button>

            <figure className="w-full rounded-2xl overflow-hidden bg-[#FEFDF5] border border-[#F3E8C4]">
              <OptimizedImage src={selectedCourse.detailImage} alt={`Chi tiết khóa học ${selectedCourse.title}`} width={1400} height={1750} sizes="(max-width: 768px) 100vw, 900px" className="w-full h-auto object-contain block" />
              {selectedCourse.id === "lr-intensive" && (
                <figcaption className="px-3 py-2 text-center text-xs font-semibold text-[#894C5B]">
                  Thời lượng hiện hành: 20 buổi. Ảnh giới thiệu gốc ghi 18 buổi.
                </figcaption>
              )}
            </figure>
          </div>
        </div>
      )}
    </section>
  );
}
