import type { ReactNode } from "react";
import Footer from "./footer";
import Navbar from "./navbar";
import FloatingWhatsAppButton from "@/components/common/whatsapp/FloatingWhatsAppButton";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";
import { brandActionStyles } from "@/lib/storefront-experience/brand";
import type { StorefrontSocialLinks } from "@/lib/storefront-experience/runtime";
import type { NextStorefrontDocument } from "@/lib/storefront-experience/document";

export default async function StorefrontShell({ children, document, brandColor, socialLinks }: {
  children: ReactNode;
  document?: NextStorefrontDocument | null;
  brandColor?: string;
  socialLinks?: StorefrontSocialLinks;
}) {
  const brandStyles = brandActionStyles(brandColor);
  const tenantWhatsApp = await getTenantWhatsAppConfig();
  return (
    <main data-sf-brand={brandStyles ? "" : undefined} style={brandStyles}>
      <Navbar allowsCheckout={tenantWhatsApp?.allowsCheckout !== false} editorial={document?.regions.header.settings} />
      <div className="mx-auto min-h-[calc(100vh-580px)] w-full">{children}</div>
      <Footer socialLinks={socialLinks} editorial={document?.regions.footer.settings} branding={document?.regions.header.settings} />
      <FloatingWhatsAppButton href={tenantWhatsApp?.enabled ? tenantWhatsApp.waBaseUrl : null} />
    </main>
  );
}
