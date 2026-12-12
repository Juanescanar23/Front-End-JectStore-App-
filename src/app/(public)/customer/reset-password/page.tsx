import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import ChoosePassword from "@/components/customer/ChoosePassword";
import ForgetPasswordForm from "@/components/customer/ForgetPassword";
import { CUSTOMER_LINK_CONTEXT_HEADER, decodePasswordProof, PASSWORD_LINK_PATH, PASSWORD_PROOF_COOKIE, storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import { takeCustomerLink } from "@/utils/server/customer-link-context";
import { inspectPasswordLink, passwordLinkBinding } from "@/utils/server/customer-links";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";
import { requestHost } from "@/utils/request-host";

export const dynamic = "force-dynamic";
export const metadata = { title: "Elige tu contraseña", robots: { index: false, follow: false } };

export default async function PasswordLinkPage() {
  if (!storefrontCustomerLinksEnabled()) notFound();
  const incoming = await headers();
  const host = requestHost(incoming);
  const context = takeCustomerLink(incoming.get(CUSTOMER_LINK_CONTEXT_HEADER), host, PASSWORD_LINK_PATH);
  const proof = decodePasswordProof((await cookies()).get(PASSWORD_PROOF_COOKIE)?.value);
  const link = context && "password" in context ? context.password : proof ? await inspectPasswordLink(proof) : null;
  if (!link || !proof) return <ForgetPasswordForm expired />;
  const branding = await getStorefrontSeoPayload();
  return <ChoosePassword email={link.email} activation={link.purpose === "ACTIVATION"} storeName={branding?.siteName ?? null} binding={passwordLinkBinding(proof)} />;
}
