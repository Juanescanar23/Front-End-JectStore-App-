import "server-only";
import { randomUUID } from "node:crypto";
import type { PasswordLink, StorefrontOrder } from "./customer-links";

type LinkData = { password: PasswordLink | null } | { order: StorefrontOrder | null; signedLink: boolean };
type LinkContext = { host: string; pathname: string; expires: number; data: LinkData };
const scope = globalThis as typeof globalThis & { storefrontCustomerLinkContexts?: Map<string, LinkContext> };
const contexts = scope.storefrontCustomerLinkContexts ??= new Map();

// Headers carry an opaque, single-use handle between proxy and renderer.
export function retainCustomerLink(host: string, pathname: string, data: LinkData) {
  const now = Date.now();
  for (const [id, context] of contexts) {
    if (context.expires > now && contexts.size < 256) break;
    contexts.delete(id);
  }
  const id = randomUUID();
  contexts.set(id, { host, pathname, expires: now + 10_000, data });
  return id;
}

export function takeCustomerLink(id: string | null, host: string, pathname: string) {
  if (!id) return;
  const context = contexts.get(id);
  if (!context || context.host !== host || context.pathname !== pathname) return;
  contexts.delete(id);
  if (context.expires > Date.now()) return context.data;
}
