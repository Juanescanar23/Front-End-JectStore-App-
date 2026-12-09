import type { CSSProperties } from "react";

export function readBrandColor(value: unknown): string | null {
  return typeof value === "string" && value.length === 7 && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toUpperCase() : null;
}

/** Preserve the storefront palette until a merchant has chosen a valid primary. */
export function brandActionStyles(color: string | null | undefined): CSSProperties | undefined {
  const primary = readBrandColor(color);
  if (!primary) return undefined;

  const linear = (offset: number) => {
    const channel = Number.parseInt(primary.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
  const darkText = luminance >= Math.sqrt(0.0525) - 0.05;
  const content = darkText ? "#000000" : "#FFFFFF";
  const shade = darkText ? "#FFFFFF" : "#000000";

  return {
    "--sf-action": primary,
    "--sf-action-content": content,
    "--sf-action-hover": `color-mix(in srgb, ${primary} 90%, ${shade})`,
    "--sf-action-active": `color-mix(in srgb, ${primary} 83%, ${shade})`,
  } as CSSProperties;
}
