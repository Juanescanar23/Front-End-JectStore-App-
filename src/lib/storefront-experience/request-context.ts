import { randomUUID } from "node:crypto";
import { EXPERIENCE_COOKIE, type StorefrontExperience } from "./runtime";

export const EXPERIENCE_CONTEXT_HEADER = "x-jectstore-experience-context";

const scope = globalThis as typeof globalThis & {
  storefrontRequestContexts?: Map<string, { host: string; selection: string; experience: StorefrontExperience; expires: number }>;
};
const contexts = scope.storefrontRequestContexts ??= new Map();

export function isAnonymousStorefrontRead(headers: Pick<Headers, "get">): boolean {
  if (headers.get("authorization") || headers.get("x-jectstore-next-preview-query")
    || headers.get("x-jectstore-next-published-preview-query")) return false;
  const cookies = (headers.get("cookie") ?? "").split(";").map(cookie => cookie.trim()).filter(Boolean);
  return cookies.every(cookie => cookie.startsWith(`${EXPERIENCE_COOKIE}=`));
}

// The proxy and render run separately. Pass an opaque ID to coalesce their
// reads without putting the document, an identity or cookies in a header.
export function retainExperience(host: string, selection: string, experience: StorefrontExperience): string {
  const now = Date.now();
  for (const [id, context] of contexts) {
    if (context.expires > now && contexts.size < 512) break;
    contexts.delete(id);
  }
  const id = randomUUID();
  contexts.set(id, { host, selection, experience, expires: now + 10_000 });
  return id;
}

export function takeExperience(id: string | null, host: string, selection: string): StorefrontExperience | undefined {
  if (!id) return;
  const context = contexts.get(id);
  if (!context || context.host !== host || context.selection !== selection) return;
  contexts.delete(id);
  if (context.expires > Date.now()) return context.experience;
}

type PublicRead = { until: number; result: Promise<unknown> };
const readsScope = globalThis as typeof globalThis & { storefrontAnonymousReads?: Map<string, PublicRead> };
const publicReads = readsScope.storefrontAnonymousReads ??= new Map<string, PublicRead>();

export function publicStorefrontRead<T>(host: string, key: string, keepMs: number, load: () => Promise<T>): Promise<T> {
  const id = `${host}\n${key}`;
  const now = Date.now();
  const existing = publicReads.get(id);
  if (existing && existing.until > now) return existing.result as Promise<T>;
  for (const [entry, value] of publicReads) {
    if (value.until > now && publicReads.size < 256) break;
    publicReads.delete(entry);
  }
  const read: PublicRead = { until: now + 10_000, result: Promise.resolve().then(load) };
  publicReads.set(id, read);
  read.result.then(() => {
    if (keepMs > 0) read.until = Date.now() + keepMs;
    else if (publicReads.get(id) === read) publicReads.delete(id);
  }, () => { if (publicReads.get(id) === read) publicReads.delete(id); });
  return read.result as Promise<T>;
}

export function discardStorefrontPublicReads(host: string) {
  for (const id of publicReads.keys()) {
    if (id.startsWith(`${host}\n`)) publicReads.delete(id);
  }
}
