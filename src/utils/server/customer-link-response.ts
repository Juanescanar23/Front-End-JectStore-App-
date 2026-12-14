import { NextResponse } from "next/server";
import { privateLinkHeaders } from "@/utils/customer-links";
import { StorefrontRateLimited } from "@/utils/server/storefront-http-error";

export function privateLinkFailure(error: unknown) {
  if (error instanceof StorefrontRateLimited) {
    return new NextResponse(error.message, {
      status: error.status,
      headers: { ...privateLinkHeaders, "Retry-After": String(error.retryAfter) },
    });
  }
  return new NextResponse("Algo salió mal. Intenta más tarde.", { status: 503, headers: privateLinkHeaders });
}
