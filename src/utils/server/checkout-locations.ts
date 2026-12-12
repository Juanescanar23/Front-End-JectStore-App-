import "server-only";

import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { canonicalExperienceHost, configuredOrigin } from "@/lib/storefront-experience/runtime";
import { isCanonicalCheckoutStatesPayload, parseCheckoutLocations, type CheckoutLocations } from "@/utils/checkout-address-location";

type LocationPath = "/api/locations/countries" | "/api/locations/states";
const MAX_BYTES = 2 * 1024 * 1024;
const LOCATION_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHED_LOCATION_CATALOGS = 128;
const locationCatalogs = new Map<string, { catalog: CheckoutLocations; expiresAt: number }>();
const pendingCatalogs = new Map<string, Promise<CheckoutLocations>>();

class RetryableLocationError extends Error {
  constructor() {
    super("checkout-locations-unavailable");
  }
}

/** Fixed backend destination and paths, bounded GET, canonical ingress Host; never a public host query/URL. */
function readPublicLocations(host: string, locale: string, path: LocationPath): Promise<unknown> {
  const url = new URL(path, configuredOrigin("backend"));
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? httpsRequest : httpRequest;
    const networkFailure = () => reject(new RetryableLocationError());
    const request = transport(url, {
      method: "GET",
      headers: { Host: host, Accept: "application/json", ...(locale && { "X-Locale": locale }) },
      signal: AbortSignal.timeout(5000),
    }, (response) => {
      if (response.statusCode && response.statusCode >= 500 && response.statusCode <= 599) {
        response.destroy();
        networkFailure();
        return;
      }
      if (response.statusCode !== 200 || !response.headers["content-type"]?.includes("application/json")
        || Number(response.headers["content-length"]) > MAX_BYTES) {
        response.destroy();
        reject(new Error("checkout-locations-unavailable"));
        return;
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) {
          response.destroy();
          reject(new Error("checkout-locations-unavailable"));
        } else chunks.push(chunk);
      });
      response.on("error", networkFailure);
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { reject(new Error("checkout-locations-unavailable")); }
      });
    });
    request.on("upgrade", (_response, socket) => {
      socket.destroy();
      reject(new Error("checkout-locations-unavailable"));
    });
    request.on("error", networkFailure);
    request.end();
  });
}

async function readLocationsWithRetry(host: string, locale: string, path: LocationPath): Promise<unknown> {
  try {
    return await readPublicLocations(host, locale, path);
  } catch (error) {
    if (!(error instanceof RetryableLocationError)) throw error;
    return readPublicLocations(host, locale, path);
  }
}

async function loadLocationCatalog(host: string, locale: string): Promise<CheckoutLocations> {
  const [countries, states] = await Promise.all([
    readLocationsWithRetry(host, locale, "/api/locations/countries"),
    readLocationsWithRetry(host, locale, "/api/locations/states"),
  ]);
  if (!isCanonicalCheckoutStatesPayload(states)) throw new Error("checkout-locations-unavailable");
  const result = parseCheckoutLocations(countries, states);
  if (result.countries.length === 0) throw new Error("checkout-locations-unavailable");
  return result;
}

export async function getCheckoutLocations(host: string, requestedLocale?: string): Promise<CheckoutLocations> {
  if (!host || canonicalExperienceHost(host) !== host) throw new Error("checkout-locations-unavailable");
  const locale = requestedLocale?.trim().toLowerCase().replaceAll("_", "-") ?? "";
  const language = /^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/.test(locale) ? locale : "";
  const cacheKey = `${host}|${language}`;
  const cached = locationCatalogs.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.catalog;
  locationCatalogs.delete(cacheKey);

  const pending = pendingCatalogs.get(cacheKey);
  if (pending) return pending;

  const loading = loadLocationCatalog(host, language);
  pendingCatalogs.set(cacheKey, loading);
  try {
    const catalog = await loading;
    if (locationCatalogs.size >= MAX_CACHED_LOCATION_CATALOGS) {
      const oldest = locationCatalogs.keys().next().value;
      if (oldest !== undefined) locationCatalogs.delete(oldest);
    }
    locationCatalogs.set(cacheKey, { catalog, expiresAt: Date.now() + LOCATION_CACHE_TTL_MS });
    return catalog;
  } finally {
    pendingCatalogs.delete(cacheKey);
  }
}
