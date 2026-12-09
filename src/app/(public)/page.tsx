import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
import { getStorefrontTheme } from "@/utils/server/storefront-theme";
import RenderThemeCustomization from "@components/home/RenderThemeCustomization";
import { ThemeCustomizationResponse } from "@/types/theme/theme-customization";
import { getStorefrontExperience } from "@/lib/storefront-experience/server";
import RenderStorefrontDocument from "@/components/home/RenderStorefrontDocument";
import StoreIntro from "@/components/home/StoreIntro";
import { STORE_INTRO_DEFAULTS } from "@/lib/storefront-experience/store-intro";
import StorefrontVisit from "@/components/common/StorefrontVisit";

export const revalidate = 0;
export const dynamic = "force-dynamic";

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
