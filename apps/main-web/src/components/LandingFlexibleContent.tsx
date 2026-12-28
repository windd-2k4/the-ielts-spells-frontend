"use client";

import type { CSSProperties } from "react";
import type { LandingItem, LandingLayout, LandingSection } from "@ielts/contracts/landing-cms";
import { ApiMediaImage } from "./ApiMediaImage";

const radius: Record<LandingLayout["borderRadius"], string> = { inherit: "inherit", none: "0", small: "8px", medium: "16px", large: "28px", pill: "999px" };
const gap: Record<LandingLayout["gap"], string> = { small: "8px", medium: "16px", large: "28px" };

function layoutStyle(layout: LandingLayout): CSSProperties {
  return {
    width: `${layout.widthPercent}%`,
    maxWidth: layout.maxWidth > 0 ? `${layout.maxWidth}px` : undefined,
    aspectRatio: layout.aspectRatio === "auto" ? undefined : layout.aspectRatio,
    justifySelf: layout.alignment === "left" ? "start" : layout.alignment === "right" ? "end" : "center",
    textAlign: layout.alignment,
    borderRadius: radius[layout.borderRadius],
    gridColumn: `span ${layout.columnSpan} / span ${layout.columnSpan}`,
  };
}

function containerStyle(layout: LandingLayout): CSSProperties {
  const columns = layout.containerLayout === "two-column" || layout.containerLayout === "image-text" ? 2 : 12;
  return {
    ...layoutStyle(layout),
    display: layout.containerLayout === "horizontal" ? "flex" : "grid",
    flexWrap: "wrap",
    gridTemplateColumns: layout.containerLayout === "vertical" ? "minmax(0, 1fr)" : `repeat(${columns}, minmax(0, 1fr))`,
    alignItems: "stretch",
    gap: gap[layout.gap],
  };
}

function FlexibleItem({ item, path, parentPath }: { item: LandingItem; path: string; parentPath: string }) {
  const common = {
    draggable: true,
    "data-cms-path": path,
    "data-cms-parent-path": parentPath,
    "data-cms-component-kind": item.kind,
    "data-cms-label": item.title || (item.kind === "container" ? "Container linh hoạt" : "Thành phần"),
  };
  if (!item.enabled) return null;
  if (item.kind === "container") return <div {...common} className={`landing-flex-container is-${item.layout.containerLayout}`} style={containerStyle(item.layout)}>
    {item.items.map(child => <FlexibleItem key={child.id} item={child} path={`${path}.items.${child.id}`} parentPath={path} />)}
    {!item.items.length && <div className="landing-flex-empty">Vùng nội dung trống</div>}
  </div>;
  if (item.kind === "image") return <div {...common} className="landing-flex-image" style={{ ...layoutStyle(item.layout), position: "relative" }}>
    <ApiMediaImage fill sizes="(max-width: 768px) 100vw, 50vw" draggable={false} src={item.mediaPath} alt={item.altText || item.title || "Hình ảnh"} data-cms-path={`${path}.mediaPath`} data-cms-parent-path={path} data-cms-component-kind="image" data-cms-label="Hình ảnh" style={{ objectFit: item.layout.objectFit, objectPosition: item.layout.objectPosition, borderRadius: "inherit" }} />
  </div>;
  if (item.kind === "button") return <a {...common} href={item.href || "#"} className="landing-flex-button" style={layoutStyle(item.layout)}>{item.title || "Nút hành động"}</a>;
  if (item.kind === "card") return <article {...common} className="landing-flex-card" style={layoutStyle(item.layout)}>
    {item.mediaPath && <ApiMediaImage src={item.mediaPath} alt={item.altText || item.title} width={1200} height={800} sizes="(max-width: 768px) 100vw, 420px" data-cms-path={`${path}.mediaPath`} data-cms-parent-path={path} data-cms-component-kind="image" data-cms-label="Ảnh thẻ" />}
    <h3 data-cms-path={`${path}.title`} data-cms-label="Tiêu đề thẻ">{item.title}</h3>
    <p data-cms-path={`${path}.description`} data-cms-label="Mô tả thẻ">{item.description}</p>
  </article>;
  return <div {...common} className="landing-flex-text" style={layoutStyle(item.layout)}>
    <h3 data-cms-path={`${path}.title`} data-cms-label="Tiêu đề nội dung">{item.title}</h3>
    {item.description && <p data-cms-path={`${path}.description`} data-cms-label="Nội dung">{item.description}</p>}
  </div>;
}

export function LandingFlexibleContent({ section }: { section: LandingSection }) {
  if (!section.flexibleContent.length) return null;
  const sectionPath = section.id;
  return <section className="landing-flexible-content" data-cms-path={`${sectionPath}.flexibleContent`} data-cms-parent-path={sectionPath} data-cms-component-kind="container" data-cms-label="Nội dung linh hoạt">
    <div className="lp-container landing-flexible-content-inner">
      {section.flexibleContent.map(item => <FlexibleItem key={item.id} item={item} path={`${sectionPath}.flexibleContent.${item.id}`} parentPath={sectionPath} />)}
    </div>
    <style jsx global>{`
      .landing-flexible-content{padding:24px 0;background:#fefdf5}.landing-flexible-content-inner{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px}
      .landing-flex-container{min-width:0;padding:16px;border:1px solid #eadde1;background:rgba(255,255,255,.7)}
      .landing-flex-container.is-horizontal>*{flex:1 1 220px}.landing-flex-empty{grid-column:1/-1;padding:24px;border:1px dashed #d6c4c9;color:#826e74;text-align:center}
      .landing-flex-image{min-height:120px;overflow:hidden;background:#f3edef}.landing-flex-card{overflow:hidden;border:1px solid #eadde1;background:white;padding:18px}.landing-flex-card img{width:100%;max-height:260px;object-fit:cover;margin-bottom:14px;border-radius:10px}
      .landing-flex-card h3,.landing-flex-text h3{font-weight:800;font-size:1.125rem}.landing-flex-card p,.landing-flex-text p{margin-top:8px;color:#655d60;line-height:1.65}.landing-flex-button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;background:#93465b;color:white;font-weight:750;text-decoration:none}
      @media(max-width:767px){.landing-flexible-content-inner{grid-template-columns:1fr}.landing-flexible-content-inner>*,.landing-flex-container>*{grid-column:1/-1!important;width:100%!important;max-width:none!important}.landing-flex-container{grid-template-columns:1fr!important}.landing-flex-container.is-horizontal{display:grid}}
    `}</style>
  </section>;
}
