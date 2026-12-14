"use client";

import clsx from "clsx";
import Image from "next/image";
import { useState } from "react";

import Label from "../Label";
import { NOT_IMAGE } from "@/utils/constants";

export function GridTileImage({
  active,
  label,
  src,
  alt,
  className,
  ...props
}: {
  isInteractive?: boolean;
  active?: boolean;
  label?: {
    title: string;
    page?: string;
    amount: string;
    currencyCode?: string | null;
    previousAmount?: string | null;
    position?: "bottom" | "center" | "left";
  };
} & React.ComponentProps<typeof Image>) {
  const [failedSrc, setFailedSrc] = useState<typeof src>();
  const hasError = src === failedSrc;

  return (
    <div
      className={clsx(
        "group relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg dark:bg-black",
        active ? "border-2 border-blue-600" : "border-2 border-transparent",
        {
          relative: label,
        }
      )}
    >
      {src ? (
        <Image
          src={hasError ? NOT_IMAGE : src}
          alt={alt ?? ""}
          onError={() => setFailedSrc(src)}
          {...props}
          className={clsx(
            "duration-700 truncate h-full transition group-hover:scale-105 w-full object-cover ease-in-out",
            hasError ? "bg-contain!" : "",
            className
          )}
        />
      ) : (
        <div className="h-full w-full" />
      )}

      {label ? (
        <Label
          amount={label.amount}
          currencyCode={label.currencyCode}
          previousAmount={label.previousAmount}
          page={label.page}
          position={label.position}
          title={label.title}
        />
      ) : null}
    </div>
  );
}
