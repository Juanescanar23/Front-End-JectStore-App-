import { Suspense } from "react";
import ImageCarousel from "./ImageCarousel";
import CreativeBannerCarousel from "./CreativeBannerCarousel";
import ProductCarousel, { seededCarousel, type CarouselSource } from "./ProductCarousel";
import CategoryCarousel from "./CategoryCarousel";
import { MobileSearchBar } from "@/components/layout/navbar/MobileSearch";
import { CategoryCarouselSkeleton } from "@/components/common/skeleton/CategoryCarouselSkeleton";
import type { NextStorefrontDocument } from "@/lib/storefront-experience/document";
import StoreIntro from "./StoreIntro";

/** Preview and publication share the same renderer, with no preset substitution. */
export default function RenderStorefrontDocument({ document, currency, emptyBannerLabel }: {
  document: NextStorefrontDocument;
  currency: string;
  emptyBannerLabel?: string;
}) {
  const sections = document.sections.filter(section => section.visible);
  // Keep the incumbent container for catalogue-only documents. Intro sections
  // already own their spacing; grouping preserves order without double padding.
  const groups: Array<NextStorefrontDocument["sections"]> = [];
  for (const section of sections) {
    const last = groups.at(-1);
    if (section.type === "store_intro" || !last || last[0]?.type === "store_intro") groups.push([section]);
    else last.push(section);
  }
  const priorSeeded: CarouselSource[] = [];
  const hasCatalogue = sections.some(section => section.type !== "store_intro");
  return (
    <>
      {(hasCatalogue || !sections.length) && <MobileSearchBar />}
      {groups.map(group => group[0].type === "store_intro" ? (
        <div key={group[0].id} className="contents" data-storefront-section-id={group[0].id}><StoreIntro settings={group[0].settings} /></div>
      ) : (
      <section key={group[0].id} className="w-full max-w-screen-2xl mx-auto pb-4 px-4 xss:px-7.5">
        {group.map((section) => {
          if (emptyBannerLabel && (section.type === "image_carousel" || section.type === "creative_banner_carousel")
            && section.settings.images.length === 0) {
            return <div key={section.id} data-storefront-section-id={section.id} className="my-4 rounded-lg border border-dashed p-8 text-center">
              {emptyBannerLabel}
            </div>;
          }
          let content;
          switch (section.type) {
            case "image_carousel":
              content = <ImageCarousel options={section.settings} editorial />;
              break;
            case "creative_banner_carousel":
              content = <CreativeBannerCarousel options={section.settings} />;
              break;
            case "product_carousel": {
              const source: CarouselSource = {
                options: section.settings,
                layout: section.settings.layout,
                itemCount: section.settings.layout === "three-item" ? 3 : 4,
              };
              const seeded = seededCarousel(section.settings);
              content = <ProductCarousel {...source} excludeFrom={seeded ? [...priorSeeded] : undefined} currency={currency} />;
              if (seeded) priorSeeded.push(source);
              break;
            }
            case "category_carousel":
              content = (
                <Suspense fallback={<CategoryCarouselSkeleton />}>
                  <CategoryCarousel options={{}} editorial={section.settings} />
                </Suspense>
              );
              break;
          }
          return <div key={section.id} className="contents" data-storefront-section-id={section.id}>{content}</div>;
        })}
      </section>
      ))}
      {!sections.length && <section className="w-full max-w-screen-2xl mx-auto pb-4 px-4 xss:px-7.5" />}
    </>
  );
}
