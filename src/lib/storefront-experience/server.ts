import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { EXPERIENCE_CONTEXT_HEADER, takeExperience } from "./request-context";
import { readSample, SAMPLE_HEADER, timeBackend, type PreviewVariant, type RequestSample } from "./request-timing";
import {
  canonicalExperienceHost, decodeExperiencePin, EXPERIENCE_REQUEST_HEADER,
  experiencesEnabled, experiencesEnabledForHost, fetchPublishedPreview, fetchStorefrontExperience, fixedBackendRequest,
  PANEL_PREVIEW_PROTOCOL_HEADER, PREVIEW_QUERY_HEADER, PUBLISHED_PREVIEW_QUERY_HEADER, PUBLISHED_PREVIEW_SCOPE_HEADER,
  StorefrontExperienceError, usesNextCheckoutForStagingQa,
} from "./runtime";

/** React memoizes one immutable release for the entire RSC request/shell. */
export const getStorefrontExperience = cache(async () => {
  if (!experiencesEnabled()) return null;
  const incoming = await headers();
  const host = canonicalExperienceHost(incoming.get("host"));
  if (!experiencesEnabledForHost(host)) return null;
  const selection = incoming.get(EXPERIENCE_REQUEST_HEADER);
  if (!selection && usesNextCheckoutForStagingQa(host)) return null;
  const pin = decodeExperiencePin(selection, host);
  if (!pin || pin.mode !== "request" || !selection) throw new StorefrontExperienceError("missing-request-selection");
  const experience = takeExperience(incoming.get(EXPERIENCE_CONTEXT_HEADER), host, selection)
    ?? await fetchStorefrontExperience({ host, incoming, pin: selection });
  if (experience.engine !== "next" || experience.base_key !== pin.base_key
    || pin.published_revision_id !== experience.published_revision_id) {
    throw new StorefrontExperienceError("request-release-changed");
  }
  return experience;
});

/** Verified release identity for catalog-cache scope; never trust plaintext hints. */
export const getVerifiedExperienceContext = cache(async () => {
  if (!experiencesEnabled()) return null;
  const incoming = await headers();
  if (!experiencesEnabledForHost(canonicalExperienceHost(incoming.get("host")))) return null;
  if (incoming.has(PUBLISHED_PREVIEW_QUERY_HEADER)) return (await getNextPublishedPreview()).experience;
  if (incoming.has(PREVIEW_QUERY_HEADER)) return getNextPreviewExperience();
  if (incoming.has(EXPERIENCE_REQUEST_HEADER)) return getStorefrontExperience();
  // Reserved APIs keep their existing authentication/ownership and cache behavior.
  return null;
});

export const getNextPreviewExperience = cache(async () => {
  if (!experiencesEnabled()) throw new StorefrontExperienceError("preview-disabled", 404);
  const incoming = await headers();
  const host = canonicalExperienceHost(incoming.get("host"));
  if (!experiencesEnabledForHost(host)) throw new StorefrontExperienceError("preview-disabled", 404);
  const query = incoming.get(PREVIEW_QUERY_HEADER);
  if (!query) throw new StorefrontExperienceError("preview-query", 400);
  const sample = readSample(host, incoming.get(SAMPLE_HEADER), "preview_home");
  return fetchStorefrontExperience({
    host, incoming, previewQuery: query, fetcher: sample ? measuredPreviewFetch(sample, "draft") : undefined,
  });
});

export const getNextPublishedPreview = cache(async () => {
  const incoming = await headers();
  const host = canonicalExperienceHost(incoming.get("host"));
  if (!experiencesEnabledForHost(host)) throw new StorefrontExperienceError("published-preview-disabled", 404);
  const scope = incoming.get(PUBLISHED_PREVIEW_SCOPE_HEADER);
  const query = incoming.get(PUBLISHED_PREVIEW_QUERY_HEADER);
  if ((scope !== "home" && scope !== "product") || !query) {
    throw new StorefrontExperienceError("published-preview-query", 400);
  }
  const cookie = incoming.get("cookie");
  const sample = readSample(host, incoming.get(SAMPLE_HEADER), scope === "home" ? "preview_home" : "preview_product");
  if (!sample) return fetchPublishedPreview(host, scope, query, cookie);

  const variant = scope === "product" && new URLSearchParams(query).has("draft") ? "draft" : "published";
  return fetchPublishedPreview(host, scope, query, cookie, measuredPreviewFetch(sample, variant));
});

export function panelPreviewProblem(error: unknown, incoming: Headers): "timeout" | "unavailable" | null {
  if (incoming.get(PANEL_PREVIEW_PROTOCOL_HEADER) !== "2") return null;

  if (error instanceof StorefrontExperienceError) {
    if (error.status === 404) return null;
    if (error.code === "panel-preview-timeout") return "timeout";
  }

  return "unavailable";
}

function measuredPreviewFetch(sample: RequestSample, variant: PreviewVariant): typeof fixedBackendRequest {
  return (url, options) => {
    const outgoing = new Headers(options.headers);
    return timeBackend(sample, "preview_http", outgoing, () => fixedBackendRequest(url, { ...options, headers: outgoing }), {
      variant, signal: options.signal,
    });
  };
}
