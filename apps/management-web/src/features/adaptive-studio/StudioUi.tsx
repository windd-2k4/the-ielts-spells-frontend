import { useEffect, useRef, type ReactNode } from "react";
import { useBlocker } from "react-router-dom";
import type { Page } from "../../academic-types";

export function DataState({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean;
  error: string;
  empty?: boolean;
  children: ReactNode;
}) {
  if (loading)
    return (
      <div className="as-state" role="status">
        <span className="as-loading" />
        Đang tải dữ liệu…
      </div>
    );
  if (error)
    return (
      <div className="as-state as-error" role="alert">
        {error}
        <p>
          Dùng nút làm mới để thử lại. Dữ liệu chưa tải được sẽ không hiển thị
          như dữ liệu trống.
        </p>
      </div>
    );
  if (empty)
    return (
      <div className="as-state">
        <strong>Chưa có dữ liệu phù hợp</strong>
        <p>
          Thay đổi bộ lọc hoặc bổ sung bằng chứng và ánh xạ từ dữ liệu thực tế.
        </p>
      </div>
    );
  return <>{children}</>;
}
export function Pagination({
  page,
  change,
}: {
  page: Pick<Page<unknown>, "page" | "totalPages" | "totalElements">;
  change: (value: number) => void;
}) {
  return (
    <footer className="as-pagination">
      <span>
        {page.totalElements} kết quả · Trang {page.page + 1}/
        {Math.max(1, page.totalPages)}
      </span>
      <button disabled={!page.page} onClick={() => change(page.page - 1)}>
        Trước
      </button>
      <button
        disabled={page.page + 1 >= page.totalPages}
        onClick={() => change(page.page + 1)}
      >
        Sau
      </button>
    </footer>
  );
}
export function Inspector({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 900px)").matches)
      panel.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <aside className="as-inspector" ref={panel}>
      <header>
        <h2>{title}</h2>
        {close && (
          <button onClick={close} aria-label="Đóng chi tiết">
            ×
          </button>
        )}
      </header>
      {children}
    </aside>
  );
}
export function Technical({ children }: { children: ReactNode }) {
  return (
    <details className="as-technical">
      <summary>Thông tin kỹ thuật</summary>
      {children}
    </details>
  );
}
export function useUnsavedStudioChanges(dirty: boolean) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm("Bỏ các thay đổi chưa lưu?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
export function ResizeHandle({
  onResize,
}: {
  onResize: (width: number) => void;
}) {
  return (
    <div
      className="as-resizer"
      role="separator"
      aria-label="Độ rộng bảng chi tiết"
      aria-orientation="vertical"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") onResize(360);
        if (event.key === "ArrowRight") onResize(320);
      }}
      onPointerDown={(event) => {
        const handle = event.currentTarget;
        handle.setPointerCapture(event.pointerId);
        const move = (next: PointerEvent) =>
          onResize(
            Math.min(
              480,
              Math.max(
                260,
                handle.parentElement!.getBoundingClientRect().right -
                  next.clientX,
              ),
            ),
          );
        const stop = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", stop);
          handle.removeEventListener("pointercancel", stop);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", stop);
        handle.addEventListener("pointercancel", stop);
      }}
    />
  );
}
