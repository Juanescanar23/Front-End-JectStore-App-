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
function readPublicLocations(host: string, path: LocationPath): Promise<unknown> {
  const url = new URL(path, configuredOrigin("backend"));
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? httpsRequest : httpRequest;
    const networkFailure = () => reject(new RetryableLocationError());
    const request = transport(url, {
      method: "GET",
      headers: { Host: host, Accept: "application/json" },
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

async function readLocationsWithRetry(host: string, path: LocationPath): Promise<unknown> {
  try {
    return await readPublicLocations(host, path);
  } catch (error) {
    if (!(error instanceof RetryableLocationError)) throw error;
    return readPublicLocations(host, path);
  }
}

async function loadLocationCatalog(host: string): Promise<CheckoutLocations> {
  const [countries, states] = await Promise.all([
    readLocationsWithRetry(host, "/api/locations/countries"),
    readLocationsWithRetry(host, "/api/locations/states"),
  ]);
  if (!isCanonicalCheckoutStatesPayload(states)) throw new Error("checkout-locations-unavailable");
  const result = parseCheckoutLocations(countries, states);
  if (result.countries.length === 0) throw new Error("checkout-locations-unavailable");
  return result;
}

export async function getCheckoutLocations(host: string): Promise<CheckoutLocations> {
  if (!host || canonicalExperienceHost(host) !== host) throw new Error("checkout-locations-unavailable");
  const cached = locationCatalogs.get(host);
  if (cached && cached.expiresAt > Date.now()) return cached.catalog;

  const pending = pendingCatalogs.get(host);
  if (pending) return pending;

  const loading = loadLocationCatalog(host).then(
    (catalog) => {
      if (!locationCatalogs.has(host) && locationCatalogs.size >= MAX_CACHED_LOCATION_CATALOGS) {
        const oldest = locationCatalogs.keys().next().value;
        if (oldest !== undefined) locationCatalogs.delete(oldest);
      }
      locationCatalogs.set(host, { catalog, expiresAt: Date.now() + LOCATION_CACHE_TTL_MS });
      return catalog;
    },
    (error: unknown) => {
      if (cached) return cached.catalog;
      throw error;
    },
  ).finally(() => { pendingCatalogs.delete(host); });
  pendingCatalogs.set(host, loading);
  return loading;
}
