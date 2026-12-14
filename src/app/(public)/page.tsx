import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
import { getStorefrontTheme } from "@/utils/server/storefront-theme";
import RenderThemeCustomization from "@components/home/RenderThemeCustomization";
import { ThemeCustomizationResponse } from "@/types/theme/theme-customization";
import { getStorefrontExperience } from "@/lib/storefront-experience/server";
import { isCentralExperienceHost } from "@/lib/storefront-experience/runtime";
import RenderStorefrontDocument from "@/components/home/RenderStorefrontDocument";
import StoreIntro from "@/components/home/StoreIntro";
import { STORE_INTRO_DEFAULTS } from "@/lib/storefront-experience/store-intro";
import StorefrontVisit from "@/components/common/StorefrontVisit";
import { getStorefrontSeoPayload, storefrontMetadataText, storefrontPageMetadata } from "@/utils/server/storefront-seo";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
import { pickTranslationByLocale } from "@/utils/theme-translation";
import { safeParse } from "@/utils/helper";

export const revalidate = 0;
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const baseUrl = await getRequestBaseUrl();
  if (baseUrl && isCentralExperienceHost(new URL(baseUrl).hostname)) return {};

  const [experience, seo] = await Promise.all([getStorefrontExperience(), getStorefrontSeoPayload()]);
  const document = experience?.document;
  const images = document?.sections.flatMap((section) => (
    section.visible && (section.type === "image_carousel" || section.type === "creative_banner_carousel")
      ? section.settings.images.map((image) => image.image || image.imageUrl)
      : []
  )) ?? [];

  if (!document) {
    const [locale, themes] = await Promise.all([
      getStorefrontLocaleCode(),
      getStorefrontTheme().catch((error: unknown) => {
        logStorefrontReadFailure("ThemeCustomization", error);
        return [];
      }),
    ]);
    for (const theme of [...themes].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))) {
      if (theme.type !== "image_carousel" || theme.status === false || theme.status === "0") continue;
      const options = safeParse(pickTranslationByLocale(theme.translations, locale)?.options);
      if (Array.isArray(options?.images)) images.push(...options.images.map((image) => image?.image || image?.imageUrl));
    }
  }

  const intro = document?.sections.find((section) => section.type === "store_intro" && section.visible);
  return storefrontPageMetadata("/", {
    title: seo?.title ?? document?.regions.header.settings.brand_name,
    description: storefrontMetadataText(seo?.description)
      ?? storefrontMetadataText(intro?.type === "store_intro" ? intro.settings.body : undefined),
    images: [...images, document?.regions.header.settings.logo_url, seo?.logo],
  });
}

export default async function Home() {
  const experience = await getStorefrontExperience();
  if (experience?.document) return <><StorefrontVisit pageType="home" /><RenderStorefrontDocument document={experience.document} currency={experience.currency} /></>;
  let themeCustomizations: ThemeCustomizationResponse["themeCustomization"] | undefined;

  try {
    themeCustomizations = await getStorefrontTheme();
  } catch (error) {
    logStorefrontReadFailure("ThemeCustomization", error);
  }

  if (!Array.isArray(themeCustomizations) || themeCustomizations.length === 0) {
    return <><StorefrontVisit pageType="home" /><StoreIntro settings={STORE_INTRO_DEFAULTS} /></>;
  }

  return (
    <><StorefrontVisit pageType="home" /><RenderThemeCustomization themeCustomizations={themeCustomizations} currency={experience?.currency} /></>
  );
}
