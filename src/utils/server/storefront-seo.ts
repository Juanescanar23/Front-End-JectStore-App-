import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
import "server-only";

import type { Metadata } from "next";
import { cache } from "react";
import { getStorefrontDefaultChannel } from "./storefront-default-channel";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";

export type StorefrontSeoPayload = {
  title?: string;
  description?: string;
  image?: string;
  logo?: string;
  siteName?: string;
};

const normalizeText = (value?: string | null) => {
  const trimmed = typeof value === "string" ? value.trim() : undefined;
  return trimmed ? trimmed : undefined;
};

const toAbsoluteUrl = (value: string | undefined, baseUrl?: string | null) => {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;

  const normalizedPath = value.startsWith("/") ? value : `/${value}`;

  if (!baseUrl) {
    return normalizedPath;
  }

  return `${baseUrl}${normalizedPath}`;
};

export function storefrontMetadataText(value?: string | null) {
  return normalizeText(value?.replace(/<[^>]*>/g, " ").replace(/(?:&nbsp;|\s)+/gi, " "));
}

export async function storefrontPageMetadata(
  path: string,
  fields: Pick<StorefrontSeoPayload, "title" | "description"> & {
    images: Array<string | null | undefined>;
    useStorefrontLogo?: boolean;
  },
): Promise<Metadata> {
  const [baseUrl, storefront] = await Promise.all([getRequestBaseUrl(), getStorefrontSeoPayload()]);
  const title = fields.title ?? storefront?.title ?? null;
  const description = fields.description ?? null;
  const url = baseUrl ? new URL(path, baseUrl).href : path;
  const images: string[] = [];
  for (const candidate of [...fields.images, fields.useStorefrontLogo ? storefront?.logo : undefined]) {
    const value = normalizeText(candidate);
    if (!value || /[\\\u0000-\u001f]/.test(value)) continue;
    try {
      const parsed = new URL(value, baseUrl ?? "https://example.test");
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) continue;
      if (/^\/(?:image\/)?(?:logo\.webp|placeholder\.webp|default-og\.png)$/i.test(parsed.pathname)
        || /\/[^/]*product-placeholder[^/]*$/i.test(parsed.pathname)) continue;
      images.push(baseUrl ? parsed.href : value);
      break;
    } catch {
      continue;
    }
  }

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", title: title ?? undefined, description: description ?? undefined, siteName: storefront?.siteName, url, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title: title ?? undefined, description: description ?? undefined, images },
  };
}

export const getStorefrontSeoPayload = cache(async (): Promise<StorefrontSeoPayload | null> => {
  const baseUrl = await getRequestBaseUrl();

  try {
    const channel = await getStorefrontDefaultChannel();
    if (!channel) return null;

    const siteName = normalizeText(channel.name);
    const title = normalizeText(channel.homeSeo?.metaTitle) || siteName;
    const description =
      normalizeText(channel.homeSeo?.metaDescription) ||
      normalizeText(channel.description);
    const logo = toAbsoluteUrl(normalizeText(channel.logoUrl), baseUrl);
    const image = logo || toAbsoluteUrl(normalizeText(channel.faviconUrl), baseUrl);

    if (!title && !description && !image && !siteName) {
      return null;
    }

    return {
      title,
      description,
      image,
      logo,
      siteName,
    };
  } catch (error) {
    logStorefrontReadFailure("DefaultChannel", error);
    return null;
  }
});
