"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { BrandMark } from "./Icons";

export default function ProductImage({
  src,
  alt,
  className = "",
  hideIfEmpty = false,
}: {
  src: string;
  alt: string;
  className?: string;
  hideIfEmpty?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    if (hideIfEmpty) return null;
    return (
      <div
        className={`flex items-center justify-center bg-neutral-100 text-neutral-400 ${className}`}
      >
        <BrandMark className="h-5 w-5 opacity-70" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={`bg-neutral-100 object-cover ${className}`}
    />
  );
}
