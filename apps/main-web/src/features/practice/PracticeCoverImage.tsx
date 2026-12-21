"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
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
  }, [fileUrl]);

  if (failed || !objectUrl) return null;
  if (framed) {
    return (
      <span className={className}>
        <img src={objectUrl} alt="" aria-hidden="true" />
        <img src={objectUrl} alt={alt} />
      </span>
    );
  }
  return <img src={objectUrl} alt={alt} className={className} />;
}
