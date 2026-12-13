import type { ReactNode } from "react";
import { headers } from "next/headers";
import Footer from "./footer";
import Navbar from "./navbar";
import FloatingWhatsAppButton from "@/components/common/whatsapp/FloatingWhatsAppButton";
import { storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";
import { brandActionStyles } from "@/lib/storefront-experience/brand";
import { PANEL_PREVIEW_PROTOCOL_HEADER, type StorefrontSocialLinks } from "@/lib/storefront-experience/runtime";
import type { NextStorefrontDocument } from "@/lib/storefront-experience/document";

export default async function StorefrontShell({ children, document, brandColor, socialLinks, legalRedirects, publishedPolicies }: {
  children: ReactNode;
  document?: NextStorefrontDocument | null;
  brandColor?: string;
  socialLinks?: StorefrontSocialLinks;
  legalRedirects?: Record<string, unknown>;
  publishedPolicies?: readonly string[];
}) {
  const brandStyles = brandActionStyles(brandColor);
  const tenantWhatsApp = await getTenantWhatsAppConfig();
  const panelPreview = (await headers()).get(PANEL_PREVIEW_PROTOCOL_HEADER) === "2";
  return (
    <main data-sf-brand={brandStyles ? "" : undefined} style={brandStyles}>
      <Navbar panelPreview={panelPreview} allowsCheckout={tenantWhatsApp?.allowsCheckout !== false} editorial={document?.regions.header.settings} />
      <div className="mx-auto min-h-[calc(100vh-580px)] w-full">{children}</div>
      <Footer
        legalRedirects={legalRedirects}
        publishedPolicies={publishedPolicies}
        socialLinks={socialLinks}
        editorial={document?.regions.footer.settings}
        branding={document?.regions.header.settings}
      />
      <FloatingWhatsAppButton
        href={tenantWhatsApp?.enabled ? tenantWhatsApp.waBaseUrl : null}
        hideOnCustomerEmailLinks={storefrontCustomerLinksEnabled()}
      />
    </main>
  );
}
