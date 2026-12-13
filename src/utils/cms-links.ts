export type CmsPageSearchParams = Record<string, string | string[] | undefined>;

/** Preserve an explicit footer destination; never infer it from its final segment. */
export function resolveFooterHref(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "/";
  const href = value.trim();
  let decoded = href;
  for (let index = 0; index < 8; index++) {
    const next = decoded.replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
    if (next === decoded) break;
    decoded = next;
  }
  if (/[\\<>\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith("//")) return "/";

  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)?.[1]?.toLowerCase();
  if (scheme === "http" || scheme === "https") {
    try {
      const url = new URL(href);
      return url.hostname && !url.username && !url.password ? href : "/";
    } catch {
      return "/";
    }
  }
  if (scheme === "mailto" || scheme === "tel") {
    return href.slice(href.indexOf(":") + 1).trim() ? href : "/";
  }
  if (scheme) return "/";
  if (href.startsWith("?") || href.startsWith("#")) return href;

  const decodedPath = decoded.split(/[?#]/, 1)[0];
  if (decodedPath.split("/").some((segment) => segment === "." || segment === "..")) return "/";
  if (href.startsWith("/")) return href;
  if (decodedPath.includes(":")) return "/";
  return `/${href}`;
}

/** Match the existing public CMS resolver's exact slug boundary. */
export function cmsPageAliasHref(
  slug: unknown,
  searchParams: CmsPageSearchParams = {},
): string | null {
  if (typeof slug !== "string" || slug.length < 1 || slug.length > 255
    || !/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/.test(slug)) return null;

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") query.append(key, value);
    else if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === "string") query.append(key, entry);
      }
    }
  }
  const suffix = query.toString();
  return `/${slug}${suffix ? `?${suffix}` : ""}`;
}

const canonicalLegalPages = new Map([
  ["terms-of-use", "terms-conditions"],
  ["return-policy", "refund-policy"],
]);

// Policy slugs served by Laravel's public CMS resolver.
const policySlugs = new Set([
  "payment-policy", "privacy-policy", "refund-policy", "return-policy",
  "shipping-policy", "terms-conditions", "terms-of-use",
]);

export function storefrontPolicySlug(
  value: unknown,
  storefrontUrl: string | null,
  redirects?: Record<string, unknown>,
): string | undefined {
  const href = resolveFooterHref(value);
  try {
    let pathname = href.split(/[?#]/, 1)[0];
    if (!href.startsWith("/")) {
      if (!storefrontUrl || !/^https?:\/\//i.test(href)) return;
      const url = new URL(href);
      if (url.hostname !== new URL(storefrontUrl).hostname) return;
      pathname = url.pathname;
    }

    const match = /^\/(?:page\/)?([^/]+)\/?$/.exec(pathname);
    const slug = match && decodeURIComponent(match[1]);
    if (!slug || !policySlugs.has(slug.toLowerCase())) return;

    const canonical = canonicalLegalPages.get(slug);
    return canonical && redirects?.[slug] === canonical ? canonical : slug;
  } catch {
    return;
  }
}

export function legalPageAlias(pathname: string): string | undefined {
  const slug = pathname.replace(/^\/(?:page\/)?/, "");
  return canonicalLegalPages.has(slug) ? slug : undefined;
}

export function legalPageDestination(alias: string | undefined, redirect: unknown): string | undefined {
  const canonical = alias && canonicalLegalPages.get(alias);
  if (canonical && redirect === `/page/${canonical}`) return `/${canonical}`;
}

/** Collapse only aliases confirmed as 301s by the current store. */
export function canonicalFooterColumns<Item extends { url?: string; title?: string }>(
  columns?: Partial<Record<"column_1" | "column_2" | "column_3", Item[]>> | null,
  redirects?: Record<string, unknown>,
) {
  if (!columns || !redirects) return columns;

  const active = new Map([...canonicalLegalPages].filter(([alias, target]) => redirects[alias] === target));
  const activeTargets = new Set(active.values());
  const lists = [columns.column_1 ?? [], columns.column_2 ?? [], columns.column_3 ?? []];
  const pathSlug = (item: Item) => {
    const match = /^\/(?:page\/)?([a-z-]+)$/.exec(resolveFooterHref(item.url));
    return match?.[1] ?? "";
  };
  const available = new Set(lists.flat().map(pathSlug));
  const seen = new Set<string>();
  const items = lists.map((list) => list.flatMap((item) => {
    const slug = pathSlug(item);
    const canonical = active.get(slug);
    if (!canonical && !activeTargets.has(slug)) return [item];
    if (canonical && available.has(canonical)) return [];
    const target = canonical ?? slug;
    if (seen.has(target)) return [];
    seen.add(target);

    if (!canonical) return [item];
    const title = target === "terms-conditions" ? "Términos y condiciones" : "Cambios y devoluciones";
    return [{ ...item, url: `/page/${target}`, title }];
  }));

  return { column_1: items[0], column_2: items[1], column_3: items[2] };
}
