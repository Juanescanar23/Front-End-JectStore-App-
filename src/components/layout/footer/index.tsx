import Link from "@/components/common/StorefrontLink";
import { Suspense } from "react";
import { isObject } from "@/utils/type-guards";
import { getThemeCustomization } from "@/utils/bagisto";
import LogoIcon from "@components/common/icons/LogoIcon";
import FaceBookIcon from "@components/common/icons/social-icon/FaceBookIcon";
import InstaGramIcon from "@components/common/icons/social-icon/InstaGramIcon";
import TwitterIcon from "@components/common/icons/social-icon/TwitterIcon";
import Subscribe from "./Subscribe";
import FooterMenu from "./FooterMenu";
import ServiceContent from "./ServiceContent";
import { ThemeCustomizationTranslationNode } from "@/types/theme/theme-customization";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";
import type { NextFooterSettings, NextHeaderSettings } from "@/lib/storefront-experience/document";

export default async function Footer({ editorial, branding: editorialBranding }: { editorial?: NextFooterSettings; branding?: NextHeaderSettings } = {}) {
  const skeleton =
    "w-full h-6 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700";
  const menu = editorial ? null : await getThemeCustomization();
  const services = menu?.services_content?.[0];
  const serviceTranslations = services?.translations || [];
  const branding = await getStorefrontSeoPayload();
  const logoSrc = editorialBranding?.logo_url || branding?.image;
  const logoAlt = editorialBranding?.brand_name || branding?.siteName || branding?.title || "JectStore";

  return (
    <>
      {(editorial ? editorial.services.length > 0 : isObject(services) && serviceTranslations.length > 0) && (
        <div className="mx-auto my-16 mt-16 sm:mt-0 w-full lg:my-12 md:my-20 md:max-w-4xl px-4 py-8" data-storefront-section-id={editorial ? "region-footer" : undefined}>
          {editorial ? <ServiceContent serviceData={[]} editorial={editorial.services} /> : (
            <ServiceContent
              name={services?.name || undefined}
              serviceData={serviceTranslations as ThemeCustomizationTranslationNode[]}
            />
          )}
        </div>
      )}
      <footer className="hidden lg:block border-t border-neutral-200 text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400" data-storefront-section-id={editorial ? "region-footer" : undefined}>
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col justify-between gap-6 gap-y-6 px-6 py-12 text-sm dark:border-neutral-700 min-[880px]:flex-row min-[880px]:gap-12 min-[880px]:gap-y-20 min-[880px]:px-4">
          <div className="flex flex-col gap-[14px]">
            <Link
              className="flex items-center gap-2 md:pt-1 cursor-pointer"
              href="/"
              aria-label="Ir al inicio"
              title="Ir al inicio"
            >
              <LogoIcon src={logoSrc} alt={logoAlt} />
              <span className="sr-only">Ir al inicio</span>
            </Link>
            <div className="flex gap-[14px]">
              <Link
                href={"#"}
                aria-label="Visitar la tienda JectStore en Facebook"
                title="Facebook"
                target="_blank"
                className="cursor-pointer">
                <FaceBookIcon />
                <span className="sr-only">Facebook</span>
              </Link>
              <Link
                href={"#"}
                aria-label="Visitar la tienda JectStore en Instagram"
                title="Instagram"
                target="_blank"
                className="cursor-pointer">
                <InstaGramIcon />
                <span className="sr-only">Instagram</span>
              </Link>
              <Link
                href={"#"}
                aria-label="Visitar la tienda JectStore en Twitter"
                title="Twitter"
                target="_blank"
                className="cursor-pointer">
                <TwitterIcon />
                <span className="sr-only">Twitter</span>
              </Link>
            </div>
          </div>
          <div className="flex flex-col gap-x-8 md:flex-row lg:gap-x-[50px]">
            <Suspense
              fallback={
                <div className="flex h-[188px] w-[200px] flex-col gap-2">
                  {Array(6)
                    .fill(0)
                    .map((_, index) => (
                      <div key={index} className={skeleton} />
                    ))}
                </div>
              }
            >
              <FooterMenu menu={menu?.footer_links || []} editorial={editorial?.columns} />
            </Suspense>
            <Subscribe editorial={editorial?.newsletter} />
          </div>
        </div>
        <div className="border-t border-neutral-200 py-6 text-sm dark:border-neutral-700">
          <div className="mx-auto flex w-full max-w-screen-2xl flex-col justify-center gap-1 px-4 md:flex-row">
            <p className="text-center">
              {editorial?.copyright_text || "Hecho con ♥ en Latinoamérica - © 2026 Todos los derechos reservados - Impulsado por "}
              {" "}
              <Link
                href="https://jectstore.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                JectStore
              </Link>
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
