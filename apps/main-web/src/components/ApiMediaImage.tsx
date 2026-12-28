"use client";

import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import OptimizedImage from "./OptimizedImage";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "width" | "height"> & {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
  fallback?: ReactNode;
  [key: `data-${string}`]: string | undefined;
};

export function ApiMediaImage({ src, fallback = null, onError, ...props }: Props) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let generated = "";
    setUrl("");
    setFailed(false);
    if (!src) return;
    void apiMediaUrl(src)
      .then((value) => {
        generated = value;
        if (active) setUrl(value);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (generated) revokeMediaUrl(generated);
    };
  }, [src]);

  if (!url || failed) return <>{fallback}</>;
  return <OptimizedImage {...props} src={url} onError={(event) => { setFailed(true); onError?.(event); }} />;
}
