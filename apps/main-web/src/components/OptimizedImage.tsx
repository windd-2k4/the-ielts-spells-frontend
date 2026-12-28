import Image from "next/image";
import type { CSSProperties, SyntheticEvent, ImgHTMLAttributes } from "react";

type OptimizedImageProps = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sizes?: string;
  fill?: boolean;
  decoding?: "async" | "auto" | "sync";
  fetchPriority?: "high" | "low" | "auto";
  priority?: boolean;
  loading?: "eager" | "lazy";
  className?: string;
  style?: CSSProperties;
  draggable?: ImgHTMLAttributes<HTMLImageElement>["draggable"];
  onError?: (event: SyntheticEvent<HTMLImageElement>) => void;
  [key: `data-${string}`]: string | undefined;
};

const allowedRemoteOrigins = [process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_SUPABASE_URL]
  .flatMap((value) => {
    if (!value) return [];
    try { return [new URL(value).origin]; } catch { return []; }
  });

/** Uses Next's responsive optimizer for local and configured API media. */
export default function OptimizedImage(props: OptimizedImageProps) {
  const { src } = props;
  const isLocal = src.startsWith("/") && !src.startsWith("//");
  let isAllowedRemote = false;
  try { isAllowedRemote = allowedRemoteOrigins.includes(new URL(src).origin); } catch { /* Keep arbitrary CMS URLs on the native image path. */ }

  if ((isLocal || isAllowedRemote) && (props.fill || (props.width && props.height))) return <Image {...props} />;

  const { fill, priority, ...nativeProps } = props;
  return <img
    {...nativeProps}
    src={src}
    style={fill ? { ...nativeProps.style, position: "absolute", inset: 0, width: "100%", height: "100%" } : nativeProps.style}
    loading={props.loading ?? "lazy"}
    decoding={props.decoding ?? "async"}
    fetchPriority={props.fetchPriority ?? (priority ? "high" : undefined)}
  />;
}
