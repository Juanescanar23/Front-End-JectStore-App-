import { ReactNode } from "react";
import StorefrontShell from "@/components/layout/StorefrontShell";
import { getStorefrontExperience } from "@/lib/storefront-experience/server";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";
import { StorefrontErrorNameProvider } from "./error-context";

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [experience, branding] = await Promise.all([getStorefrontExperience(), getStorefrontSeoPayload()]);
  return (
    <StorefrontShell
      document={experience?.document}
      brandColor={experience?.brand_color}
      socialLinks={experience?.social_links}
      legalRedirects={experience?.legal_redirects}
      publishedPolicies={experience?.published_policies}
    >
      <StorefrontErrorNameProvider name={branding?.siteName ?? null}>
        {children}
      </StorefrontErrorNameProvider>
    </StorefrontShell>
  );
}
