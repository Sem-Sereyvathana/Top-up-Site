"use client";

import Image from "next/image";
import { useState } from "react";

const OPTIMIZED_HOSTS = new Set(["res.cloudinary.com", "cdn.sharustore.com"]);

function canOptimize(src: string) {
  if (src.startsWith("/")) return true;
  try {
    return OPTIMIZED_HOSTS.has(new URL(src).hostname);
  } catch {
    return false;
  }
}

function Fallback({ alt, className }: { alt: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${alt || "Product"} image unavailable`}
      className={`flex items-center justify-center bg-gradient-to-br from-fox-surface to-fox-bg text-fox-muted/60 ${className ?? ""}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-1/3 w-1/3 min-h-6 min-w-6">
        <path
          d="m4 16 4.5-5 3.5 3 2.5-2.5L20 16M6 19h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1Zm3-9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export default function ProductImage({
  src,
  alt,
  width,
  height,
  className,
  sizes = "(max-width: 640px) 160px, 240px",
  priority = false,
}: {
  src: string | null | undefined;
  alt: string;
  width: number;
  height: number;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  if (!src || failed) return <Fallback alt={alt} className={className} />;

  const handleError = () => {
    if (retry === 0) {
      setRetry(1);
      return;
    }
    setFailed(true);
  };

  // Older uploads may come from hosts not present in next.config.js. Keep
  // those URLs working with a native image while optimized hosts use Next's
  // responsive loader and browser cache.
  if (!canOptimize(src)) {
    // Legacy or unapproved hosts intentionally use the native loader.
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={retry ? `${src}${src.includes("?") ? "&" : "?"}img_retry=1` : src}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onError={handleError}
        className={className}
      />
    );
  }

  return (
    <Image
      key={retry}
      src={retry ? `${src}${src.includes("?") ? "&" : "?"}img_retry=1` : src}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      priority={priority}
      loading={priority ? undefined : "lazy"}
      onError={handleError}
      className={className}
    />
  );
}
