import "server-only";
import { cache } from "react";
import { GET_THEME_CUSTOMIZATION } from "@/graphql/theme/queries/ThemeCustomization";
import { graphqlRequest } from "@/lib/graphql-fetch";
import type { ThemeCustomizationResponse } from "@/types/theme/theme-customization";

export const getStorefrontTheme = cache(async () => {
  const data = await graphqlRequest<ThemeCustomizationResponse>(GET_THEME_CUSTOMIZATION, undefined, {
    publicCatalog: true,
    tags: ["theme", "theme-customization"],
    life: "minutes",
  });
  return data?.themeCustomization ?? [];
});
