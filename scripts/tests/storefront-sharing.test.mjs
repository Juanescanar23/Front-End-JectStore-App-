import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const base = "https://qa.example.test";
const load = (path, dependencies) => {
  const source = readFileSync(new URL("../../src/" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (name) => dependencies[name] ?? {});
  return exports;
};

const channel = { name: "QA Café", logoUrl: "/storage/channel/qa-logo.webp", homeSeo: { metaTitle: "QA Café Especial", metaDescription: "Café de Colombia." } };
const headers = { getRequestBaseUrl: async () => base };
const metadata = load("utils/server/storefront-seo.ts", {
  react: { cache: (callback) => callback },
  "./storefront-default-channel": { getStorefrontDefaultChannel: async () => channel },
  "@/utils/server/request-base-url": headers,
});

function assertCard(result, { title, description, path, image }) {
  assert.equal(result.title, title);
  assert.equal(result.description, description);
  assert.equal(result.alternates.canonical, base + path);
  for (const social of [result.openGraph, result.twitter]) {
    assert.equal(social.title, title);
    assert.equal(social.description, description ?? undefined);
    assert.deepEqual(social.images, image ? [base + image] : []);
  }
}

test("home shares the first visible published banner and the channel's actual SEO copy", async () => {
  const { generateMetadata } = load("app/(public)/page.tsx", {
    "@/lib/storefront-experience/runtime": { isCentralExperienceHost: () => false },
    "@/utils/server/request-base-url": headers,
    "@/lib/storefront-experience/server": {
      getStorefrontExperience: async () => ({
        document: {
          regions: { header: { settings: { logo_url: "/storage/editorial-logo.webp" } } },
          sections: [
            { type: "image_carousel", visible: false, settings: { images: [{ image: "/storage/hidden.webp" }] } },
            { type: "creative_banner_carousel", visible: true, settings: { images: [{ image: "storage/home.webp" }] } },
          ],
        },
      }),
    },
    "@/utils/server/storefront-seo": metadata,
  });
  assertCard(await generateMetadata(), { title: "QA Café Especial", description: "Café de Colombia.", path: "/", image: "/storage/home.webp" });
});

test("a product shares its title, plain product description and own photograph", async () => {
  const { generateMetadata } = load("app/(public)/product/[...urlProduct]/page.tsx", {
    "@/components/catalog/product/StorefrontProductDetail": {
      getSingleProduct: async (key, preview) => {
        assert.equal(key, "qa-prensa");
        assert.equal(preview, false);
        return { name: "QA Prensa", urlKey: key, shortDescription: "<p>Prensa&nbsp;de vidrio.</p>", mainImages: ["/image/placeholder.webp", "/storage/product/qa.webp"] };
      },
      collectProductImageUrls: (product) => product.mainImages,
    },
    "@/utils/server/storefront-seo": metadata,
  });
  assertCard(await generateMetadata({ params: Promise.resolve({ urlProduct: ["qa-prensa"] }) }),
    { title: "QA Prensa", description: "Prensa de vidrio.", path: "/product/qa-prensa", image: "/storage/product/qa.webp" });
});

test("category metadata uses its SEO description and banner rather than the channel logo", async () => {
  const metadataQuery = Symbol("StorefrontCategoryMetadata");
  const { generateMetadata } = load("app/(public)/search/[collection]/page.tsx", {
    react: { cache: (callback) => callback },
    "@/graphql/catelog/queries/Category": { GET_STOREFRONT_CATEGORY_METADATA: metadataQuery },
    "@/graphql": { graphqlRequest: async (query, variables) => {
      assert.equal(query, metadataQuery);
      assert.deepEqual(variables, { getCategoryTree: true });
      return { homeCategories: [{
        slug: "qa-accesorios", name: "Accesorios", metaTitle: "QA Accesorios", metaDescription: "Accesorios para café.",
        description: "Texto alternativo.", bannerUrl: "/storage/category/qa.webp", logoUrl: "/storage/category/icon.webp",
      }] };
    } },
    "@utils/helper": { findCategoryBySlug: (categories, key) => categories.find((category) => category.slug === key) },
    "@/utils/server/storefront-seo": metadata,
  });
  assertCard(await generateMetadata({ params: Promise.resolve({ collection: "qa-accesorios" }) }),
    { title: "QA Accesorios", description: "Accesorios para café.", path: "/search/qa-accesorios", image: "/storage/category/qa.webp" });
});

test("a backend without category metadata still uses the actual category description and logo", async () => {
  const metadataQuery = Symbol("metadata query");
  const legacyQuery = Symbol("legacy query");
  const { generateMetadata } = load("app/(public)/search/[collection]/page.tsx", {
    react: { cache: (callback) => callback },
    "@/graphql/catelog/queries/Category": { GET_STOREFRONT_CATEGORY_METADATA: metadataQuery },
    "@/graphql": {
      GET_TREE_CATEGORIES: legacyQuery,
      graphqlRequest: async (query) => {
        if (query === metadataQuery) throw new Error("QA operation unavailable");
        assert.equal(query, legacyQuery);
        return { homeCategories: [{ slug: "qa-cafe", name: "QA Café", description: "Café tostado.", logoUrl: "/storage/category/cafe.webp" }] };
      },
    },
    "@utils/helper": { findCategoryBySlug: (categories, key) => categories.find((category) => category.slug === key) },
    "@/utils/server/storefront-seo": metadata,
  });
  assertCard(await generateMetadata({ params: Promise.resolve({ collection: "qa-cafe" }) }),
    { title: "QA Café", description: "Café tostado.", path: "/search/qa-cafe", image: "/storage/category/cafe.webp" });
});

test("unavailable media and description do not inherit the generic JS logo or the homepage description", async () => {
  assertCard(await metadata.storefrontPageMetadata("/product/qa-sin-foto", {
    title: "QA sin foto", images: ["/Logo.webp", "/image/Logo.webp", "/cache/large-product-placeholder-ab.webp", "javascript:alert(1)"],
  }), { title: "QA sin foto", description: null, path: "/product/qa-sin-foto" });
});
