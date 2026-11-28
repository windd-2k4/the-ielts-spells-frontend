import type { Campaign, CmsBanner, CmsPage, CmsPost, PublishStatus } from "@ielts/contracts";
import { LANDING_SCHEMA_VERSION } from "@ielts/contracts/landing-cms";
import {
  ArrowRight,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  Eye,
  FileText,
  Layout,
  Megaphone,
  Newspaper,
  PencilSimple,
  SpinnerGap,
  TelevisionSimple,
  TextAa,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../lib/api";
import { LandingPageVisualEditor } from "../features/cms/LandingPageVisualEditor";
import {
  currentLandingDraft,
  draftFromPage,
  editableFingerprint,
  type PageDraft,
} from "../features/cms/landingEditorModel";

type CmsTab = "pages" | "posts" | "banners" | "campaigns";
type Page<T> = { content: T[] };
type PublicationType = Exclude<CmsTab, "campaigns">;

const tabs: { id: CmsTab; label: string; icon: typeof TextAa; description: string }[] = [
  { id: "pages", label: "Landing page", icon: Layout, description: "Trang đích và nội dung giới thiệu" },
  { id: "posts", label: "Bài viết", icon: Newspaper, description: "Nội dung chuyên môn và tin tức" },
  { id: "banners", label: "Banner", icon: TelevisionSimple, description: "Các vị trí quảng bá trên trang" },
  { id: "campaigns", label: "Chiến dịch", icon: Megaphone, description: "Theo dõi nguồn chiến dịch" },
];

const statusLabel: Record<PublishStatus, string> = {
  DRAFT: "Bản nháp",
  SCHEDULED: "Đã lên lịch",
  PUBLISHED: "Đã xuất bản",
  ARCHIVED: "Đã lưu trữ",
};


function formatDate(value: string | null): string {
  if (!value) return "Chưa lưu";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Chưa lưu";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function statusTone(status: PublishStatus): string {
  if (status === "PUBLISHED") return "cms-status cms-status-success";
  if (status === "SCHEDULED") return "cms-status cms-status-info";
  if (status === "ARCHIVED") return "cms-status cms-status-muted";
  return "cms-status cms-status-draft";
}

function StatusBadge({ status }: { status: PublishStatus }) {
  return <span className={statusTone(status)}><span className="cms-status-dot" />{statusLabel[status]}</span>;
}

export function CmsContentPage() {
  const [activeTab, setActiveTab] = useState<CmsTab>("pages");
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [posts, setPosts] = useState<CmsPost[]>([]);
  const [banners, setBanners] = useState<CmsBanner[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [draft, setDraft] = useState<PageDraft | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState<"save" | "publish" | "restore" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const [pageData, postData, bannerData, campaignData] = await Promise.all([
        apiFetch<Page<CmsPage>>("/social-media/cms/pages?size=100"),
        apiFetch<Page<CmsPost>>("/social-media/cms/posts?size=100"),
        apiFetch<Page<CmsBanner>>("/social-media/cms/banners?size=100"),
        apiFetch<Page<Campaign>>("/social-media/cms/campaigns?size=100"),
      ]);
      setPages(pageData.content);
      setPosts(postData.content);
      setBanners(bannerData.content);
      setCampaigns(campaignData.content);
      const existingLandingPage = pageData.content.find((page) => page.slug === "trang-chu");
      const nextDraft = existingLandingPage ? draftFromPage(existingLandingPage) : currentLandingDraft();
      setDraft((current) => {
        if (current) return current;
        setSavedFingerprint(editableFingerprint(nextDraft));
        return nextDraft;
      });
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không tải được nội dung CMS.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = editableFingerprint(draft) !== savedFingerprint;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const itemCount = useMemo(() => ({ pages: pages.length || (draft ? 1 : 0), posts: posts.length, banners: banners.length, campaigns: campaigns.length }), [banners.length, campaigns.length, draft, pages.length, posts.length]);

  function startEditingExistingPage() {
    const nextDraft = currentLandingDraft();
    setActiveTab("pages");
    setDraft(nextDraft);
    setSavedFingerprint(editableFingerprint(nextDraft));
    setNotice("");
    setError("");
  }

  function validateDraft(value: PageDraft): string | null {
    if (!value.title.trim()) return "Hãy nhập tên trang trước khi lưu.";
    if (!value.slug.trim()) return "Hãy nhập slug cho trang.";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slug.trim())) return "Slug chỉ gồm chữ thường, số và dấu gạch ngang.";
    return null;
  }

  async function persistDraft(value: PageDraft, intent: "save" | "publish" = "save"): Promise<CmsPage | null> {
    const validationError = validateDraft(value);
    if (validationError) {
      setError(validationError);
      return null;
    }

    if (intent === "save") setSaving("save");
    setError("");
    setNotice("");
    const body = JSON.stringify({
      slug: value.slug.trim(),
      title: value.title.trim(),
      excerpt: value.excerpt.trim() || null,
      content: { schemaVersion: LANDING_SCHEMA_VERSION, sections: value.sections },
      seoMetadata: value.seoMetadata,
    });

    try {
      const saved = await apiFetch<CmsPage>(value.id ? `/social-media/cms/pages/${value.id}` : "/social-media/cms/pages", {
        method: value.id ? "PUT" : "POST",
        body,
      });
      setPages((current) => value.id ? current.map((page) => page.id === saved.id ? saved : page) : [saved, ...current]);
      const nextDraft = draftFromPage(saved);
      setDraft(nextDraft);
      setSavedFingerprint(editableFingerprint(nextDraft));
      setNotice("Đã lưu bản nháp.");
      return saved;
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể lưu nội dung landing page.");
      return null;
    } finally {
      if (intent === "save") setSaving(null);
    }
  }

  async function publishDraft() {
    if (!draft) return;
    setSaving("publish");
    const saved = await persistDraft(draft, "publish");
    if (!saved) {
      setSaving(null);
      return;
    }
    try {
      const published = await apiFetch<CmsPage>(`/social-media/cms/pages/${saved.id}/publication`, {
        method: "PATCH",
        body: JSON.stringify({ status: "PUBLISHED" }),
      });
      setPages((current) => current.map((page) => page.id === published.id ? published : page));
      const nextDraft = draftFromPage(published);
      setDraft(nextDraft);
      setSavedFingerprint(editableFingerprint(nextDraft));
      setNotice("Landing page đã được xuất bản.");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể xuất bản landing page.");
    } finally {
      setSaving(null);
    }
  }

  async function restorePageRevision(revisionId: string): Promise<boolean> {
    if (!draft?.id) return false;
    setSaving("restore");
    setError("");
    setNotice("");
    try {
      const restored = await apiFetch<CmsPage>(`/social-media/cms/pages/${draft.id}/revisions/${revisionId}/restore`, {
        method: "POST",
      });
      setPages((current) => current.map((page) => page.id === restored.id ? restored : page));
      const nextDraft = draftFromPage(restored);
      setDraft(nextDraft);
      setSavedFingerprint(editableFingerprint(nextDraft));
      setNotice("Đã khôi phục phiên bản cũ thành bản nháp. Bản đang xuất bản không thay đổi.");
      return true;
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể khôi phục phiên bản đã chọn.");
      return false;
    } finally {
      setSaving(null);
    }
  }

  async function changePublication(type: PublicationType, id: string, status: PublishStatus) {
    setError("");
    setNotice("");
    try {
      if (type === "pages") {
        const page = await apiFetch<CmsPage>(`/social-media/cms/pages/${id}/publication`, { method: "PATCH", body: JSON.stringify({ status }) });
        setPages((current) => current.map((item) => item.id === id ? page : item));
        if (draft?.id === id) setDraft(draftFromPage(page));
      } else if (type === "posts") {
        const post = await apiFetch<CmsPost>(`/social-media/cms/posts/${id}/publication`, { method: "PATCH", body: JSON.stringify({ status }) });
        setPosts((current) => current.map((item) => item.id === id ? post : item));
      } else {
        const banner = await apiFetch<CmsBanner>(`/social-media/cms/banners/${id}/publication`, { method: "PATCH", body: JSON.stringify({ status }) });
        setBanners((current) => current.map((item) => item.id === id ? banner : item));
      }
      setNotice(`Đã cập nhật trạng thái thành ${statusLabel[status].toLowerCase()}.`);
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể cập nhật trạng thái nội dung.");
    }
  }

  if (activeTab === "pages") {
    return <div className="cms-page cms-page-editor">
      {isLoading ? <div className="cms-loading cms-loading-editor" role="status"><SpinnerGap className="spin" size={20} /> Đang tải Visual CMS...</div> : draft ? <LandingPageVisualEditor
        draft={draft}
        dirty={dirty}
        saving={saving}
        error={error}
        notice={notice}
        onChange={(next) => { setDraft(next); setNotice(""); }}
        onSave={() => void persistDraft(draft)}
        onPublish={() => void publishDraft()}
        onRestoreRevision={restorePageRevision}
        onDismissError={() => setError("")}
        onDismissNotice={() => setNotice("")}
        onBack={() => setActiveTab("posts")}
      /> : <div className="cms-loading cms-loading-editor"><FileText size={22} /> Không tìm thấy landing page. <button type="button" className="cms-button cms-button-primary" onClick={startEditingExistingPage}>Tạo nội dung trang chủ</button></div>}
    </div>;
  }

  return (
    <div className="cms-page">
      <header className="cms-header">
        <div className="cms-breadcrumb"><Megaphone size={15} weight="fill" /> Nội dung truyền thông <ArrowRight size={14} /> Landing page</div>
        <div className="cms-header-row">
          <div>
            <p className="cms-eyebrow">CONTENT STUDIO</p>
            <div className="cms-title-line">
              <h1>Landing page</h1>
              {draft?.id ? <StatusBadge status={draft.status} /> : draft && <span className="cms-status cms-status-info"><span className="cms-status-dot" />Nội dung hiện tại</span>}
            </div>
            <p className="cms-header-description">Chỉnh sửa nội dung đang có trên trang chủ, xem trước thay đổi và xuất bản khi đã sẵn sàng.</p>
          </div>
          <div className="cms-header-actions">
            <button type="button" className="cms-button cms-button-secondary" onClick={() => setNotice("Bản xem trước đang hiển thị ở khu vực bên phải.")}><Eye size={17} /> Xem trước</button>
            <button type="button" className="cms-button cms-button-primary" onClick={() => draft ? void persistDraft(draft) : startEditingExistingPage()} disabled={saving !== null}><PencilSimple size={17} /> {saving === "save" ? "Đang lưu" : "Lưu nội dung hiện tại"}</button>
          </div>
        </div>
      </header>

      {error && <div className="cms-alert cms-alert-error" role="alert"><CircleNotch size={18} /><span>{error}</span><button type="button" onClick={() => setError("")}>Đóng</button></div>}
      {notice && <div className="cms-alert cms-alert-success" role="status"><CheckCircle size={18} weight="fill" /><span>{notice}</span><button type="button" onClick={() => setNotice("")}>Đóng</button></div>}

      <section className="cms-summary-bar" aria-label="Tóm tắt landing page">
        <div className="cms-summary-item cms-summary-item-primary"><span>ĐANG CHỈNH SỬA</span><strong>{draft?.title || "Trang chủ IELTS"}</strong><small>{draft?.slug ? `/${draft.slug}` : "Landing page hiện tại"}</small></div>
        <div className="cms-summary-item"><span>TRẠNG THÁI</span>{draft?.id ? <StatusBadge status={draft.status} /> : <strong className="cms-summary-status"><span className="cms-summary-dot" />Nội dung hiện tại</strong>}</div>
        <div className="cms-summary-item"><span>KHU VỰC</span><strong>{draft?.sections.length ?? 0} phần nội dung</strong><small>{draft?.sections.filter((section) => section.enabled).length ?? 0} đang hiển thị</small></div>
        <div className="cms-summary-item cms-summary-process"><span>QUY TRÌNH</span><strong>Chỉnh sửa <ArrowRight size={14} /> Lưu <ArrowRight size={14} /> Xuất bản</strong></div>
      </section>

      <nav className="cms-tabs" aria-label="Loại nội dung CMS">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = tab.id === activeTab;
          return <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`cms-tab ${selected ? "cms-tab-active" : ""}`} aria-current={selected ? "page" : undefined} title={tab.description}><Icon size={18} /> <span>{tab.label}</span><strong>{itemCount[tab.id]}</strong></button>;
        })}
      </nav>

      {isLoading ? <div className="cms-loading" role="status"><SpinnerGap className="spin" size={20} /> Đang tải nội dung CMS...</div> : (
        <section className="cms-table-card">
          <div className="cms-table-heading"><div><span className="cms-eyebrow">CONTENT LIBRARY</span><h2>{tabs.find((tab) => tab.id === activeTab)?.label}</h2></div><span className="cms-table-count">{itemCount[activeTab]} nội dung</span></div>
          {activeTab === "campaigns" ? <CampaignTable items={campaigns} /> : <ContentTable type={activeTab} items={activeTab === "posts" ? posts : banners} onPublication={changePublication} />}
        </section>
      )}
    </div>
  );
}

function ContentTable({ type, items, onPublication }: { type: Exclude<CmsTab, "campaigns" | "pages">; items: (CmsPost | CmsBanner)[]; onPublication: (type: PublicationType, id: string, status: PublishStatus) => Promise<void> }) {
  return <div className="cms-data-table-wrap"><table className="cms-data-table"><thead><tr><th>Nội dung</th><th>Vị trí / Slug</th><th>Trạng thái</th><th className="text-right">Thao tác</th></tr></thead><tbody>{items.length === 0 ? <tr><td colSpan={4}><div className="cms-table-empty"><FileText size={23} /><strong>Chưa có nội dung</strong><span>Dữ liệu sẽ hiển thị ở đây sau khi được tạo từ CMS.</span></div></td></tr> : items.map((item) => { const isBanner = "position" in item; const subtitle = "subtitle" in item ? item.subtitle : item.excerpt; const reference = isBanner ? item.position : item.slug; return <tr key={item.id}><td><strong>{item.title}</strong>{subtitle && <small>{subtitle}</small>}</td><td><code>{reference}</code></td><td><StatusBadge status={item.status} /></td><td><div className="cms-table-actions">{item.status !== "PUBLISHED" && <button type="button" onClick={() => void onPublication(type, item.id, "PUBLISHED")}><Check size={15} /> Xuất bản</button>}{item.status !== "ARCHIVED" && <button type="button" className="muted" onClick={() => void onPublication(type, item.id, "ARCHIVED")}><Clock size={15} /> Lưu trữ</button>}</div></td></tr>; })}</tbody></table></div>;
}

function CampaignTable({ items }: { items: Campaign[] }) {
  return <div className="cms-data-table-wrap"><table className="cms-data-table"><thead><tr><th>Chiến dịch</th><th>Mã chiến dịch</th><th>Nguồn</th><th>Trạng thái</th></tr></thead><tbody>{items.length === 0 ? <tr><td colSpan={4}><div className="cms-table-empty"><Megaphone size={23} /><strong>Chưa có chiến dịch</strong><span>Tạo chiến dịch để theo dõi hiệu quả các nguồn truy cập.</span></div></td></tr> : items.map((campaign) => <tr key={campaign.id}><td><strong>{campaign.name}</strong><small>{campaign.startsAt ? formatDate(campaign.startsAt) : "Chưa đặt thời gian"}</small></td><td><code>{campaign.campaignCode || "Chưa có mã"}</code></td><td>{campaign.source || "Chưa có nguồn"}{campaign.medium ? ` / ${campaign.medium}` : ""}</td><td><span className={`cms-status ${campaign.active ? "cms-status-success" : "cms-status-muted"}`}><span className="cms-status-dot" />{campaign.active ? "Đang chạy" : "Tạm dừng"}</span></td></tr>)}</tbody></table></div>;
}
