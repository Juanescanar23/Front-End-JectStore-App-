import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { legalPageAlias, legalPageDestination } from "@/utils/cms-links";
import { WHATSAPP_RECEIPT_PATH } from "@/utils/whatsapp-order";
import {
  CUSTOMER_LINK_CONTEXT_HEADER, CUSTOMER_PROFILE_PATH, ORDER_LINK_PATH, ORDER_LIST_PATH, PASSWORD_LINK_PATH, nativeCustomerFallback,
  accountLoginDestination, isCustomerAccountPage, privateLinkHeaders, storefrontCustomerLinksEnabled,
} from "@/utils/customer-links";
import { decodeTenantSession } from "@/utils/tenant-session";
import { EXPERIENCE_CONTEXT_HEADER, isAnonymousStorefrontRead, publicStorefrontRead, retainExperience } from "@/lib/storefront-experience/request-context";
import { closedStorefrontResponse } from "@/lib/storefront-experience/closed";
import { markRendererStart, readNavigationSample, ROUTE_HEADER, SAMPLE_HEADER, timeRead } from "@/lib/storefront-experience/request-timing";
import {
  canonicalExperienceHost, decodeExperiencePin, encodeExperiencePin, experienceRequestAuthority,
  EXPERIENCE_COOKIE, EXPERIENCE_REQUEST_HEADER, experiencesEnabledForHost,
  fetchStorefrontExperience, isExperiencePage, legacyGuestProof,
  nativeDestination, pinForExperience, requestPinForExperience, PIN_MAX_AGE, PREVIEW_PATH,
  PREVIEW_QUERY_HEADER, runtimeSigningKey, safeRequestHeaders,
  PUBLISHED_PREVIEW_PATHS, PANEL_PREVIEW_PROTOCOL_HEADER, PUBLISHED_PREVIEW_QUERY_HEADER, PUBLISHED_PREVIEW_SCOPE_HEADER,
  StorefrontClosedError, StorefrontExperienceError, usesNextCheckoutForStagingQa, validatePreviewQuery, validatePublishedPreviewQuery, type ExperiencePin,
} from "@/lib/storefront-experience/runtime";

function unavailable(error: unknown) {
  const status = error instanceof StorefrontExperienceError ? error.status : 503;
  console.error("Storefront experience unavailable:", error instanceof StorefrontExperienceError ? error.code : "runtime");
  return new NextResponse(
    "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Tienda no disponible</title><main><h1>No pudimos cargar esta versión de la tienda</h1><p>Vuelve a intentarlo en unos momentos. Tu carrito no se ha modificado.</p><a href=\"/\">Volver a intentar</a></main></html>",
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
  );
}

function isolatedPreviewPolicy(headers: Headers): string {
  const nonce = randomBytes(16).toString("base64");
  const policy = `frame-ancestors 'self'; sandbox allow-scripts; script-src 'nonce-${nonce}' 'strict-dynamic'; form-action 'none'; connect-src 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'`;
  headers.set("Content-Security-Policy", policy);
  headers.set("x-jectstore-preview-nonce", nonce);
  return policy;
}

function fromPanel(request: NextRequest): boolean {
  return request.headers.get("x-jectstore-panel-preview") === "1"
    && request.headers.get("sec-fetch-site") === "same-origin"
    && request.headers.get("sec-fetch-dest") === "empty";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sample = readNavigationSample(request.method, pathname, (name) => request.headers.get(name));
  try {
    const authority = experienceRequestAuthority(request.headers.get("host"));
    const host = canonicalExperienceHost(authority);
    const forwarded = safeRequestHeaders(request.headers, host, request.nextUrl.protocol);
    const customerLinksEnabled = storefrontCustomerLinksEnabled();
    // The account menu can open on any storefront page and its Server Action checks Origin.
    if (customerLinksEnabled && request.method === "POST" && request.headers.has("next-action")) {
      forwarded.set("x-forwarded-host", authority);
    }
    if (pathname === "/sitemap.xml") {
      forwarded.delete("cookie");
      forwarded.delete("authorization");
      forwarded.set("x-jectstore-native-host", authority);
      return NextResponse.rewrite(nativeDestination("/sitemap.xml", ""), { request: { headers: forwarded } });
    }
    if (/^\/(?:composer|package)\.json$/.test(pathname)) return new NextResponse(null, { status: 404 });

    const publishedScope =
      pathname === PUBLISHED_PREVIEW_PATHS.home ? "home" :
      pathname === PUBLISHED_PREVIEW_PATHS.product ? "product" : null;
    if (publishedScope) {
      const responseHeaders = {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      };
      if (!experiencesEnabledForHost(host) || !fromPanel(request)) return new NextResponse(null, { status: 404, headers: responseHeaders });
      try {
        const query = validatePublishedPreviewQuery(request.nextUrl.search, publishedScope, host);
        forwarded.set(PUBLISHED_PREVIEW_SCOPE_HEADER, publishedScope);
        forwarded.set(PUBLISHED_PREVIEW_QUERY_HEADER, query);
        if (request.headers.get(PANEL_PREVIEW_PROTOCOL_HEADER) === "2") {
          forwarded.set(PANEL_PREVIEW_PROTOCOL_HEADER, "2");
        }
      } catch {
        return new NextResponse(null, { status: 400, headers: responseHeaders });
      }
      // One nonce per uncached HTML response. Next applies it to its own
      // streaming scripts, leaving merchant HTML unable to execute scripts.
      const policy = isolatedPreviewPolicy(forwarded);
      if (sample) {
        forwarded.set(SAMPLE_HEADER, sample.nonce);
        forwarded.set(ROUTE_HEADER, sample.route);
      }
      const response = NextResponse.next({ request: { headers: forwarded } });
      for (const [header, value] of Object.entries(responseHeaders)) response.headers.set(header, value);
      response.headers.set("X-Frame-Options", "SAMEORIGIN");
      response.headers.set("Content-Security-Policy", policy);
      if (sample) markRendererStart(sample);
      return response;
    }
    if (pathname === PREVIEW_PATH || pathname === `${PREVIEW_PATH}/`) {
      if (!experiencesEnabledForHost(host)) return new NextResponse(null, { status: 404 });
      runtimeSigningKey();
      const query = validatePreviewQuery(request.nextUrl.search);
      forwarded.set(PREVIEW_QUERY_HEADER, query);
      const params = new URLSearchParams(query);
      const panel = params.get("panel") === "1";
      if (panel && !fromPanel(request)) {
        return new NextResponse(null, { status: 404 });
      }
      if (panel && request.headers.get(PANEL_PREVIEW_PROTOCOL_HEADER) === "2") {
        forwarded.set(PANEL_PREVIEW_PROTOCOL_HEADER, "2");
      }
      const policy = panel ? isolatedPreviewPolicy(forwarded) : null;
      if (panel && sample) {
        forwarded.set(SAMPLE_HEADER, sample.nonce);
        forwarded.set(ROUTE_HEADER, sample.route);
      }
      const locale = params.get("locale");
      if (locale && /^[A-Za-z]{2,8}(?:[_-][A-Za-z0-9]{2,8})*$/.test(locale)) forwarded.set("x-locale", locale);
      const response = NextResponse.next({ request: { headers: forwarded } });
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      response.headers.set("X-Frame-Options", "SAMEORIGIN");
      if (policy) {
        response.headers.set("Content-Security-Policy", policy);
        response.headers.set("Referrer-Policy", "no-referrer");
        if (sample) markRendererStart(sample);
      }
      return response;
    }

    let response: NextResponse | undefined;
    const contactPath = pathname === "/contact-us" || pathname === "/contact-us/send-mail";
    if (pathname === "/page/contact-us" && ["GET", "HEAD"].includes(request.method)) {
      return NextResponse.redirect(new URL(`/contact-us${request.nextUrl.search}`, request.url), 301);
    }
    if (experiencesEnabledForHost(host) && isExperiencePage(pathname)) {
      const signingKey = runtimeSigningKey();
      let previous = decodeExperiencePin(request.cookies.get(EXPERIENCE_COOKIE)?.value, host, signingKey);
      if (previous?.mode === "request") previous = null;
      let legacyGuestToken: string | undefined;
      if (!previous) {
        // A cookie's presence is never proof of identity: NextAuth verifies its JWT.
        const session = process.env.NEXTAUTH_SECRET ? await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET, decode: (params) => decodeTenantSession(params, host) }) : null;
        if (session) {
          const now = Math.floor(Date.now() / 1000);
          previous = { v: 1, mode: "session", host, base_key: "next-current", published_revision_id: null, issued_at: now, expires_at: now + PIN_MAX_AGE };
        } else {
          // Only Laravel can verify the encrypted/signed guest token against its tenant/cart.
          legacyGuestToken = legacyGuestProof(request.cookies.get("guest_cart_token")?.value);
        }
      }
      const selection = previous ? encodeExperiencePin(previous, signingKey) : undefined;
      const legalAlias = ["GET", "HEAD"].includes(request.method) ? legalPageAlias(pathname) : undefined;
      let backendCall = false;
      const lookup = () => {
        backendCall = true;
        return fetchStorefrontExperience({ host, incoming: forwarded, pin: selection, legacyGuestToken, legalAlias, sample });
      };
      const publicPage = request.method === "GET" && !request.nextUrl.search && !legalAlias
        && (pathname === "/" || /^\/product\/[a-zA-Z0-9-]+$/.test(pathname))
        && !selection && !legacyGuestToken && isAnonymousStorefrontRead(forwarded);
      const select = () => publicPage
        ? publicStorefrontRead(host, `published:${forwarded.get("accept-language")?.slice(0, 256) ?? ""}`, 5_000, lookup)
        : lookup();
      const experience = await (sample ? timeRead(sample, "experience", select, () => backendCall) : select());
      const destination = legalPageDestination(legalAlias, experience.legal_redirect);
      if (destination) {
        const result = NextResponse.redirect(new URL(`${destination}${request.nextUrl.search}`, request.url), 301);
        result.headers.set("Cache-Control", "private, no-store");
        return result;
      }
      const pin: ExperiencePin = pinForExperience(experience, host, previous);
      const signed = encodeExperiencePin(pin, signingKey);
      forwarded.set("x-locale", experience.locale);
      forwarded.set("x-jectstore-experience-channel", String(experience.channel.id));
      forwarded.set("x-jectstore-experience-revision", String(experience.published_revision_id ?? 0));
      // The receipt for orders handed off by Next is always rendered here.
      const stagedCheckout = experience.engine === "visual" && usesNextCheckoutForStagingQa(host);
      const classicLinkPath = isCustomerAccountPage(pathname)
        || [PASSWORD_LINK_PATH, ORDER_LINK_PATH].some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
      const classicCustomerFallback = experience.engine === "next" && nativeCustomerFallback(pathname, request.method, customerLinksEnabled);
      const useNative = contactPath || classicCustomerFallback || (experience.engine === "visual" && (!stagedCheckout || classicLinkPath) && !pathname.startsWith(WHATSAPP_RECEIPT_PATH + "/"));
      if (useNative) {
        // Native published previews keep the authenticated panel's fetch
        // marker after removing all incoming internal headers.
        if (request.nextUrl.searchParams.get("_panelVisualPreview") === "published" && fromPanel(request)) {
          forwarded.set("x-jectstore-panel-preview", "1");
        }
        // The dedicated native ingress is loopback-only and restores this scoped Host.
        forwarded.set("x-jectstore-native-host", authority);
        // Laravel's published-theme resolver validates this exact request release.
        forwarded.set("x-jectstore-experience-pin", encodeExperiencePin(requestPinForExperience(experience, host), signingKey));
        response = NextResponse.rewrite(nativeDestination(pathname, request.nextUrl.search), {
          request: { headers: forwarded },
          ...(classicCustomerFallback ? { headers: privateLinkHeaders } : {}),
        });
      } else if (stagedCheckout) {
        response = NextResponse.next({ request: { headers: forwarded } });
      } else {
        const requestPin = encodeExperiencePin(requestPinForExperience(experience, host), signingKey);
        forwarded.set(EXPERIENCE_REQUEST_HEADER, requestPin);
        forwarded.set(EXPERIENCE_CONTEXT_HEADER, retainExperience(host, requestPin, experience));
        if (sample) {
          forwarded.set(SAMPLE_HEADER, sample.nonce);
          forwarded.set(ROUTE_HEADER, sample.route);
        }
        response = NextResponse.next({ request: { headers: forwarded } });
      }
      response.cookies.set(EXPERIENCE_COOKIE, signed, {
        httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/",
        maxAge: Math.max(0, pin.expires_at - Math.floor(Date.now() / 1000)),
      });
      response.headers.set("Cache-Control", "private, no-store");
      if (useNative) return response;
      if (sample && !stagedCheckout) markRendererStart(sample);
    }

    const privateCustomerPath = pathname === PASSWORD_LINK_PATH || pathname.startsWith(ORDER_LINK_PATH + "/");
    const customerResponse = customerLinksEnabled && privateCustomerPath
      ? await (await import("@/utils/server/customer-link-proxy")).prepareCustomerLink(request, host, forwarded)
      : undefined;
    if (customerResponse) {
      for (const cookie of response?.cookies.getAll() || []) customerResponse.cookies.set(cookie);
      return customerResponse;
    }
    // NextResponse snapshots request overrides at construction.
    if (response && forwarded.has(CUSTOMER_LINK_CONTEXT_HEADER)) {
      const next = NextResponse.next({ request: { headers: forwarded } });
      for (const cookie of response.cookies.getAll()) next.cookies.set(cookie);
      next.headers.set("Cache-Control", "private, no-store");
      return next;
    }

    if (["/customer/login", "/customer/register"].includes(pathname)) {
      const token = process.env.NEXTAUTH_SECRET ? await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET, decode: (params) => decodeTenantSession(params, host) }) : null;
      const destination = pathname === "/customer/login" && customerLinksEnabled
        ? accountLoginDestination(request.nextUrl.searchParams.get("returnTo"))
        : "/";
      // Render the sign-in form even when NextAuth still holds Laravel's expired token.
      const reauthenticating = request.nextUrl.searchParams.get("sessionExpired") === "1"
        && (destination === CUSTOMER_PROFILE_PATH || destination === ORDER_LIST_PATH || destination.startsWith(`${ORDER_LIST_PATH}?page=`));
      if (token && !reauthenticating) {
        const redirect = NextResponse.redirect(new URL(destination, request.url));
        for (const cookie of response?.cookies.getAll() || []) redirect.cookies.set(cookie);
        return redirect;
      }
    }
    return response || NextResponse.next({ request: { headers: forwarded } });
  } catch (error) {
    if (error instanceof StorefrontClosedError) {
      return closedStorefrontResponse(error.details, request.method === "HEAD");
    }
    return unavailable(error);
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api(?:/|$)|admin(?:/|$)|graphql(?:/|$)|storage(?:/|$)|themes(?:/|$)|vendor(?:/|$)|assets(?:/|$)|css(?:/|$)|js(?:/|$)|cache(?:/|$)|portal(?:/|$)|favicon.ico|robots.txt|manifest.webmanifest).*)"],
};
