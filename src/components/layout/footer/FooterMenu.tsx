import Link from "@/components/common/StorefrontLink";
import { ThemeOptions } from "@/types/types";
import { FooterColumns, ThemeCustomizationNode } from "@/types/theme/theme-customization";
import { isArray } from "@/utils/type-guards";
import { safeParse } from "@/utils/helper";
import { pickTranslationByLocale } from "@/utils/theme-translation";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
import { getPage } from "@/utils/bagisto";
import type { NextFooterSettings } from "@/lib/storefront-experience/document";
import { canonicalFooterColumns, resolveFooterHref, storefrontPolicySlug } from "@/utils/cms-links";

const FooterMenuItem = ({ item, explicitUrl = false }: { item: ThemeOptions; explicitUrl?: boolean }) => {
  if (item.url?.trim() === "#") return null;
  const title = ({ "Acerca de Nosotros": "Acerca de nosotros", "Contáctenos": "Contacto", "Servicio al Cliente": "Servicio al cliente", Twitter: "X" } as Record<string, string>)[item.title ?? ""] ?? item.title;
  return (
    <li className="text-selected-black dark:text-neutral-300">
      <Link
        aria-label={title}
        title={title}
        className={`block px-0 py-1 md:p-2 ${explicitUrl ? "break-words whitespace-normal" : "text-nowrap"} text-sm underline-offset-4 text-selected-black dark:text-neutral-300 hover:text-black hover:underline md:inline-block dark:hover:text-neutral-300`}
        href={resolveFooterHref(item.url)}
      >
        {title}
      </Link>
    </li>
  );
};

export default async function FooterMenu({
  menu,
  editorial,
  legalRedirects,
}: {
  menu: ThemeCustomizationNode[];
  editorial?: NextFooterSettings["columns"];
  legalRedirects?: Record<string, unknown>;
}) {
  if (!editorial && (!menu || menu.length === 0)) return null;

  const [localeCode, storefrontUrl] = await Promise.all([getStorefrontLocaleCode(), getRequestBaseUrl()]);

  const firstMenu = menu[0];
  const translations = firstMenu?.translations || [];
  const firstTranslation = pickTranslationByLocale(translations, localeCode);
  const channels =
    typeof firstTranslation?.options === "string"
      ? safeParse(firstTranslation.options)
      : firstTranslation?.options;
  const configuredColumns = canonicalFooterColumns(editorial ?? (
    channels && typeof channels === "object" ? (channels as FooterColumns) : null
  ), legalRedirects);

  const policyReads = new Map<string, Promise<boolean>>();
  const visibleLinks = async (items?: ThemeOptions[]) => {
    if (!Array.isArray(items)) return [];
    const visibility = await Promise.all(items.map(({ url }) => {
      const slug = storefrontPolicySlug(url, storefrontUrl, legalRedirects);
      if (!slug) return true;

      let published = policyReads.get(slug);
      if (!published) {
        published = getPage({ urlKey: slug }).then((pages) => Array.isArray(pages) && pages.length > 0);
        policyReads.set(slug, published);
      }
      return published;
    }));
    return items.filter((_, index) => visibility[index]);
  };
  const [column_1, column_2, column_3] = await Promise.all([
    visibleLinks(configuredColumns?.column_1),
    visibleLinks(configuredColumns?.column_2),
    visibleLinks(configuredColumns?.column_3),
  ]);
  const columns = { column_1, column_2, column_3 };

  return (
    <div className="flex justify-between gap-x-8 lg:gap-x-[50px]">
      {/* Render columns 1 */}
      {isArray(columns?.column_1) ? (
        <nav className="w-full lg:min-w-[160px] xl:min-w-[200px]">
          <ul>
            {(columns?.column_1 || []).map((item: ThemeOptions, index: number) => {
              return <FooterMenuItem key={index} item={item} explicitUrl={Boolean(editorial)} />;
            })}
          </ul>
        </nav>
      ) : null}

      {/* Render columns 2 */}
      {isArray(columns?.column_2) ? (
        <nav className="w-full lg:min-w-[160px] xl:min-w-[200px]">
          <ul>
            {(columns?.column_2 || []).map((item: ThemeOptions, index: number) => {
              return <FooterMenuItem key={index} item={item} explicitUrl={Boolean(editorial)} />;
            })}
          </ul>
        </nav>
      ) : null}

      {/* Render columns 3 */}
      {isArray(columns?.column_3) ? (
        <nav className="w-full lg:min-w-[160px] xl:min-w-[200px]">
          <ul>
            {(columns?.column_3 || []).map((item: ThemeOptions, index: number) => {
              return <FooterMenuItem key={index} item={item} explicitUrl={Boolean(editorial)} />;
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
