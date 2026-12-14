import { NextResponse, type NextRequest } from "next/server";
import {
  PASSWORD_LINK_PATH, PASSWORD_PROOF_COOKIE, passwordProof, privateLinkHeaders, scopedLinkCookie, storefrontCustomerLinksEnabled,
} from "@/utils/customer-links";
import { inspectPasswordLink } from "@/utils/server/customer-links";
import { privateLinkFailure } from "@/utils/server/customer-link-response";

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!storefrontCustomerLinksEnabled()) return new NextResponse(null, { status: 404, headers: privateLinkHeaders });
  const { token } = await params;
  const emails = request.nextUrl.searchParams.getAll("email");
  const proof = emails.length === 1 ? passwordProof(token, emails[0]) : null;
  const response = new NextResponse(null, { status: 303, headers: { ...privateLinkHeaders, Location: PASSWORD_LINK_PATH } });
  const cookie = scopedLinkCookie(PASSWORD_LINK_PATH, request.nextUrl.protocol === "https:");
  try {
    if (proof && await inspectPasswordLink(proof)) {
      response.cookies.set(PASSWORD_PROOF_COOKIE, JSON.stringify(proof), cookie);
    } else {
      response.cookies.set(PASSWORD_PROOF_COOKIE, "", { ...cookie, maxAge: 0 });
    }
  } catch (error) {
    // Preserve the transport status after redirecting away from the secret URL.
    const failure = privateLinkFailure(error);
    const parameters = new URLSearchParams({ status: String(failure.status) });
    const retryAfter = failure.headers.get("Retry-After");
    if (retryAfter) parameters.set("after", retryAfter);
    return new NextResponse(null, {
      status: 303,
      headers: { ...privateLinkHeaders, Location: `${PASSWORD_LINK_PATH}/retry?${parameters}` },
    });
  }
  return response;
}
