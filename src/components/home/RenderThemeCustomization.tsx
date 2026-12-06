import { Suspense } from "react";
import { safeParse } from "@utils/helper";
import { ThemeCustomizationResponse } from "@/types/theme/theme-customization";
import ImageCarousel from "./ImageCarousel";
import ProductCarousel, { seededCarousel, type CarouselOptions, type CarouselSource } from "./ProductCarousel";
import CategoryCarousel from "./CategoryCarousel";
import { MobileSearchBar } from "@components/layout/navbar/MobileSearch";
import { CategoryCarouselSkeleton } from "@components/common/skeleton/CategoryCarouselSkeleton";
import { pickTranslationByLocale } from "@/utils/theme-translation";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";

interface RenderThemeCustomizationProps {
    themeCustomizations: ThemeCustomizationResponse["themeCustomization"] | undefined;
    currency?: string;
}

const isEnabled = (status?: string | boolean | null) => {
    if (typeof status === "boolean") return status;
    if (typeof status === "string") return status !== "0";
    return true;
};

const RenderThemeCustomization = async ({
    themeCustomizations,
    currency,
}: RenderThemeCustomizationProps) => {
    if (!themeCustomizations?.length) return null;

    const localeCode = await getStorefrontLocaleCode();

    let productCarouselIndex = 0;

    const sortedThemes = [...themeCustomizations].sort((a, b) =>
        (a.sortOrder || 0) - (b.sortOrder || 0)
    );

    const priorSeeded: CarouselSource[] = [];

    return (
        <>
            <MobileSearchBar />
            <section className="w-full max-w-screen-2xl mx-auto pb-4 px-4 xss:px-7.5">
                {sortedThemes.map((node) => {
                    if (!isEnabled(node.status)) return null;

                    const translation = pickTranslationByLocale(
                        node.translations,
                        localeCode
                    );
                    if (!translation) return null;

                    const options = safeParse(translation.options as any) || {};
                    if (Object.keys(options).length === 0) {
                        console.error("Error parsing options for", node.type);
                    }

                    switch (node.type) {
                        case "image_carousel":
                            return <ImageCarousel key={node.id} options={options as any} />;
                        case "product_carousel": {
                            productCarouselIndex++;
                            const opts = { ...options, title: node.name } as CarouselOptions;
                            const limitSetting = !Array.isArray(opts.filters) ? opts.filters?.limit : undefined;
                            const limit = limitSetting ? parseInt(String(limitSetting), 10) : undefined;
                            const itemCount = limit || (productCarouselIndex === 1 ? 3 : 4);
                            const sortOrder = typeof node?.sortOrder === "number" ? node.sortOrder : undefined;
                            const source: CarouselSource = { options: opts, itemCount, sortOrder: productCarouselIndex === 1 ? 2 : sortOrder };
                            const seeded = seededCarousel(opts);
                            const excludeFrom = seeded ? [...priorSeeded] : undefined;
                            if (seeded) priorSeeded.push(source);
                            return <ProductCarousel key={node.id} {...source} excludeFrom={excludeFrom} currency={currency} />;
                        }
                        case "category_carousel":
                            return (
                                <Suspense key={node.id} fallback={<CategoryCarouselSkeleton />}>
                                    <CategoryCarousel options={options as any} />
                                </Suspense>
                            );
                        default:
                            return null;
                    }
                })}
            </section>
        </>
    );
};

export default RenderThemeCustomization;
