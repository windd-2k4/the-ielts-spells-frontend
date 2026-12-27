"use client";

import { useEffect, useRef, useState } from "react";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";

interface Props {
  fileUrl: string;
  alt: string;
  className?: string;
  framed?: boolean;
}

export function PracticeCoverImage({ fileUrl, alt, className = "", framed = false }: Props) {
  const [objectUrl, setObjectUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [nearViewport, setNearViewport] = useState(false);
  const hostRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNearViewport(true);
      observer.disconnect();
    }, { rootMargin: "220px 0px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!nearViewport) return;
    let active = true;
    let createdUrl = "";
    setObjectUrl("");
    setFailed(false);
    void apiMediaUrl(fileUrl)
      .then((url) => {
        if (!active) return;
        createdUrl = url;
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (createdUrl) revokeMediaUrl(createdUrl);
    };
  }, [fileUrl, nearViewport]);

  if (failed) return null;
  if (!objectUrl) return <span ref={hostRef} className={framed ? className : `block ${className}`} aria-hidden="true" />;
  if (framed) {
    return (
      <span className={className}>
        <img src={objectUrl} alt="" aria-hidden="true" />
        <img src={objectUrl} alt={alt} />
      </span>
    );
  }
  return <span ref={hostRef} className={`block ${className}`}><img src={objectUrl} alt={alt} className="h-full w-full object-cover" loading="lazy" /></span>;
}
