import "server-only";

import { canReviewClassicPayment, checkoutGatewayPath } from "@/utils/checkout-gateway";
import { requestHost } from "@/utils/request-host";

const entries = (value?: string) => (value ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);

/** The app also checks the provider, cart, tenant and sandbox credential mode. */
export function admitsClassicPayment(method: unknown, headers: Headers): method is string {
  if (canReviewClassicPayment(method)) return true;
  if (typeof method !== "string" || !checkoutGatewayPath(method)
    || !entries(process.env.STOREFRONT_CLASSIC_VERIFIED_GATEWAYS).includes(method)) return false;

  if (process.env.NEXT_PUBLIC_LANDLORD_HOST !== "staging.jectstore.com") return true;

  try {
    return entries(process.env.STOREFRONT_CLASSIC_SANDBOX_HOSTS).includes(requestHost(headers));
  } catch {
    return false;
  }
}
