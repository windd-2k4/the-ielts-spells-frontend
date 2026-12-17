"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Raw HTML is never enabled; images and executable/relative URL schemes are not rendered. */
export function TutorMarkdown({ text, allowLinks = true }: { text: string; allowLinks?: boolean }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={value => allowLinks && /^(https?:\/\/|mailto:)/i.test(value) ? value : ""}
    components={{ img: () => null, a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>, table: ({ children }) => <div className="tutor-table-scroll"><table>{children}</table></div> }}>{text}</ReactMarkdown>;
}
