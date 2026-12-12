export const PASSWORD_LINK_PATH = "/customer/reset-password";
export const ORDER_LINK_PATH = "/customer/account/orders/view";
export const PASSWORD_PROOF_COOKIE = "storefront_password_link";
export const ORDER_PROOF_COOKIE = "storefront_order_link";
export const CUSTOMER_LINK_CONTEXT_HEADER = "x-jectstore-customer-link-context";

export const privateLinkHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export function storefrontCustomerLinksEnabled() {
  return process.env.STOREFRONT_CUSTOMER_LINKS_ENABLED === "true";
}

export function orderLinkId(value: string) {
  const id = /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  return id !== null && id <= 2147483647 ? id : null;
}

export function orderLoginDestination(value?: string | null) {
  if (!value?.startsWith(`${ORDER_LINK_PATH}/`)) return "/";
  return orderLinkId(value.slice(ORDER_LINK_PATH.length + 1)) ? value : "/";
}

export function scopedLinkCookie(path: string, secure: boolean) {
  return { path, httpOnly: true, secure, sameSite: "lax" as const };
}

export type PasswordProof = { token: string; email: string };

export function passwordProof(token: unknown, email: unknown): PasswordProof | null {
  return typeof token === "string" && /^[a-fA-F0-9]{64}$/.test(token)
    && typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email)
    ? { token, email } : null;
}

export function decodePasswordProof(cookie?: string): PasswordProof | null {
  if (!cookie) return null;
  try {
    const data = JSON.parse(cookie);
    return passwordProof(data?.token, data?.email);
  } catch {
    return null;
  }
}

export function guestOrderProof(token?: string | null) {
  if (!token || token.length > 1024 || /[^\x21-\x7e]/.test(token)) return null;
  return token;
}
