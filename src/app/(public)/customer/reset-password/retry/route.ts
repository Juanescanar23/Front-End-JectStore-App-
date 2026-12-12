import { NextResponse, type NextRequest } from "next/server";
import { privateLinkHeaders, storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import { privateLinkFailure } from "@/utils/server/customer-link-response";
import { StorefrontRateLimited } from "@/utils/server/storefront-http-error";

export function GET(request: NextRequest) {
  if (!storefrontCustomerLinksEnabled()) return new NextResponse(null, { status: 404, headers: privateLinkHeaders });
  return privateLinkFailure(request.nextUrl.searchParams.get("status") === "429"
    ? new StorefrontRateLimited(request.nextUrl.searchParams.get("after")) : null);
}
