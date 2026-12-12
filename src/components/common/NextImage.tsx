"use client";

import { useState } from "react";
import Image from "next/image";
import { NOT_IMAGE } from "@/utils/constants";
import { NextImageProps } from "./type";

export function NextImage({
  src,
  alt,
  className = "",
  width,
  height,
  sizes = "100vw",
  priority = false,
}: NextImageProps) {
  const [failedSrc, setFailedSrc] = useState<typeof src>();

  const finalSrc = !src || failedSrc === src ? NOT_IMAGE : src;

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ width: "100%", height: "100%" }}
    >
      <Image
        src={finalSrc}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        loading={priority ? "eager" : "lazy"}
        onError={() => setFailedSrc(src)}
        className="object-cover w-full h-full"
      />
    </div>
  );
}
