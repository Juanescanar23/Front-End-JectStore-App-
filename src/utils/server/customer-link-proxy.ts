import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import {
  CUSTOMER_LINK_CONTEXT_HEADER, decodePasswordProof, guestOrderProof, orderLinkId, ORDER_LINK_PATH, ORDER_PROOF_COOKIE,
  PASSWORD_LINK_PATH, PASSWORD_PROOF_COOKIE, privateLinkHeaders, scopedLinkCookie, storefrontCustomerLinksEnabled,
} from "@/utils/customer-links";
import { decodeTenantSession } from "@/utils/tenant-session";
import { inspectPasswordLink, readCustomerOrder, readGuestOrder } from "./customer-links";
import { retainCustomerLink } from "./customer-link-context";
import { privateLinkFailure } from "./customer-link-response";

export async function prepareCustomerLink(request: NextRequest, host: string, forwarded: Headers) {
  if (!storefrontCustomerLinksEnabled() || !["GET", "HEAD"].includes(request.method)) return;
  const { pathname, searchParams, protocol } = request.nextUrl;
  const orderPath = pathname.startsWith(`${ORDER_LINK_PATH}/`);
  if (pathname !== PASSWORD_LINK_PATH && !orderPath) return;

  try {
    if (pathname === PASSWORD_LINK_PATH) {
      if (searchParams.has("email") || searchParams.has("token")) {
        return NextResponse.redirect(new URL(PASSWORD_LINK_PATH, request.url), { headers: privateLinkHeaders });
      }
      const proof = decodePasswordProof(request.cookies.get(PASSWORD_PROOF_COOKIE)?.value);
      const password = proof ? await inspectPasswordLink(proof, forwarded) : null;
      forwarded.set(CUSTOMER_LINK_CONTEXT_HEADER, retainCustomerLink(host, pathname, { password }));
      return;
    }

    const id = orderLinkId(pathname.slice(ORDER_LINK_PATH.length + 1));
    if (searchParams.has("token")) {
      const response = NextResponse.redirect(new URL(pathname, request.url), { headers: privateLinkHeaders });
      if (id !== null) {
        const parameters = searchParams.getAll("token");
        const token = parameters.length === 1 ? guestOrderProof(parameters[0]) : null;
        response.cookies.set(ORDER_PROOF_COOKIE, token ?? "", scopedLinkCookie(pathname, protocol === "https:"));
      }
      return response;
    }

    if (id === null) return;
    const guest = request.cookies.get(ORDER_PROOF_COOKIE);
    const session = guest || !process.env.NEXTAUTH_SECRET ? null : await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
      decode: (parameters) => decodeTenantSession(parameters, host),
    });

    if (!guest && !session) {
      const login = new URL("/customer/login", request.url);
      login.searchParams.set("returnTo", pathname);
      return NextResponse.redirect(login, { headers: privateLinkHeaders });
    }
    const token = guestOrderProof(guest?.value);
    // A signed URL never falls through to the account's authority.
    const order = guest
      ? token ? await readGuestOrder(id, token, forwarded) : null
      : session?.accessToken ? await readCustomerOrder(id, session.accessToken, forwarded) : null;
    forwarded.set(CUSTOMER_LINK_CONTEXT_HEADER, retainCustomerLink(host, pathname, { order, signedLink: Boolean(guest) }));
  } catch (error) {
    return privateLinkFailure(error);
  }
}
