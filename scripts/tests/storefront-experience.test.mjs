import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { createHmac, randomBytes } from "node:crypto";
import { startHttpFixture } from "./fixtures/http-loopback.mjs";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { experience, nextDocument } from "./fixtures/storefront-experience.mjs";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "../..");
function loadSource(relative, mocks = {}) {
  const source = resolve(root, relative);
  const file = [source, `${source}.ts`, `${source}.tsx`].find(candidate => existsSync(candidate));
  assert.ok(file, `Missing source: ${relative}`);
  const output = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const loaded = { exports: {} };
  const localRequire = (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === "server-only") return {};
    if (name.startsWith(".")) return loadSource(resolve(dirname(file), name), mocks);
    if (name.startsWith("@/")) return loadSource(`src/${name.slice(2)}`, mocks);
    return require(name);
  };
  new Function("require", "module", "exports", output)(localRequire, loaded, loaded.exports);
  return loaded.exports;
}
const documentApi = loadSource("src/lib/storefront-experience/document.ts");
const runtime = loadSource("src/lib/storefront-experience/runtime.ts");
const KEY = "local-fixture-runtime-signing-key-not-a-secret";
const NOW = 1793059200;
const HOST = "a.jectstore.test";
const pin = (overrides = {}) => ({ v: 1, host: HOST, base_key: "next-current", published_revision_id: 11, issued_at: NOW, expires_at: NOW + 3600, ...overrides });
function env(t, values) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

test("Next document accepts the actual component contract, Unicode and omitted filters", () => {
  const doc = nextDocument();
  doc.sections[1].settings.filters = { featured: "", new: "", category_id: null, sort: "", order: "", limit: 4 };
  assert.deepEqual(documentApi.parseNextStorefrontDocument(doc), doc);
  assert.equal(documentApi.nextBannerHref("category/nested"), "/search/category/nested");
  assert.equal(documentApi.nextBannerHref("/search/nested?q=one"), "/search/nested?q=one");
});

test("Clásica distinguishes hidden reviews from a visible empty review section", async () => {
  const GraphQL = loadSource("src/graphql/catelog/queries/Product.ts", {
    "../fragments": loadSource("src/graphql/catelog/fragments/index.ts"),
  });
  const { print } = require("graphql");
  assert.match(print(GraphQL.GET_PRODUCT_BY_URL_KEY), /reviews: storefrontReviews/);
  assert.doesNotMatch(print(GraphQL.GET_PUBLIC_PRODUCT_DETAIL), /reviews|customerId/);
  assert.match(print(GraphQL.GET_PRODUCT_REVIEWS), /reviews: storefrontReviews/);
  const product = { id: "1", name: "Café de prueba", urlKey: "cafe", reviews: [{ name: "QA", rating: 5 }] };
  const graphCalls = [];
  let result = { ...product, reviews: null };
  const productInfo = () => null;
  const noop = () => null;
  const incoming = new Headers();
  const { default: renderProduct } = loadSource("src/components/catalog/product/StorefrontProductDetail.tsx", {
    "next/navigation": { notFound: () => assert.fail("product should exist"), redirect: () => assert.fail("unexpected redirect") },
    "next/headers": { headers: async () => incoming },
    "@/components/common/skeleton/ProductSkeleton": { ProductGallerySkeleton: "ProductGallerySkeleton", ProductInfoSkeleton: "ProductInfoSkeleton", RelatedProductSkeleton: noop },
    "@/utils/constants": { getProductImageUrl: () => null },
    "@/components/common/slider/HeroCarousel": { default: noop, __esModule: true },
    "@/graphql/catelog/queries/Product": GraphQL,
    "@/lib/graphql-fetch": {
      graphqlRequest: async (document, _variables, options) => {
        graphCalls.push(document);
        if (document === GraphQL.GET_PUBLIC_PRODUCT_DETAIL) {
          assert.equal(options.publicCatalog, true);
          assert.equal(options.life, "seconds");
          const detail = { id: result.id, name: result.name, urlKey: result.urlKey };
          return { products: { data: [detail] } };
        }
        assert.equal(options.noCache, true, "Preview and reviews must bypass a shared cache");
        return { products: { data: [result] } };
      },
    },
    "@/lib/storefront-experience/runtime": runtime,
    "@components/catalog/product/RelatedProductsSection": { RelatedProductsSection: noop },
    "@components/catalog/product/ProductInfo": { default: productInfo, __esModule: true },
    "@components/layout/navbar/MobileSearch": { MobileSearchBar: noop },
    "@/utils/storefront-filters": { buildStorefrontFilterInput: () => ({}) },
    "@/components/common/StorefrontVisit": { default: noop, __esModule: true },
    "@/utils/helper": { extractNumericId: (value) => value },
  });
  function findProductProps(element) {
    if (Array.isArray(element)) return element.map(findProductProps).find(Boolean);
    if (element?.type === productInfo) return element.props;
    if (element?.props) return findProductProps(element.props.children);
  }

  const firstRender = await renderProduct({ fullPath: "cafe" });
  const fallbacks = nodes(firstRender, require("react").Suspense)
    .map(node => node.props.fallback?.type);
  assert.deepEqual(fallbacks.slice(0, 2), ["ProductGallerySkeleton", "ProductInfoSkeleton"]);
  const hidden = findProductProps(firstRender);
  assert.equal(await hidden.liveReviews, null);
  assert.equal(hidden.totalReview, 0);
  assert.deepEqual(hidden.reviews, []);
  assert.equal(Object.hasOwn(hidden.product, "reviews"), false);

  result = { ...product, reviews: [] };
  const empty = findProductProps(await renderProduct({ fullPath: "cafe" }));
  assert.deepEqual(await empty.liveReviews, []);
  assert.equal(empty.totalReview, 0);

  result = product;
  const shown = findProductProps(await renderProduct({ fullPath: "cafe", previewProductId: 1 }));
  assert.equal(shown.showReviews, true);
  assert.equal(shown.totalReview, 1);
  assert.deepEqual(shown.reviews, product.reviews);
  assert.equal(shown.liveReviews, undefined);
  assert.equal(shown.panelPreview, false);
  incoming.set(runtime.PANEL_PREVIEW_PROTOCOL_HEADER, "2");
  const optedIn = findProductProps(await renderProduct({ fullPath: "cafe", previewProductId: 1 }));
  assert.equal(optedIn.panelPreview, true);
  assert.deepEqual(graphCalls, [GraphQL.GET_PUBLIC_PRODUCT_DETAIL, GraphQL.GET_PRODUCT_REVIEWS,
    GraphQL.GET_PUBLIC_PRODUCT_DETAIL, GraphQL.GET_PRODUCT_REVIEWS, GraphQL.GET_PRODUCT_BY_URL_KEY, GraphQL.GET_PRODUCT_BY_URL_KEY]);
});

test("Clásica keeps the product gallery when a video URL is null", async (t) => {
  env(t, { STOREFRONT_PRODUCT_VIDEOS_ENABLED: "true" });
  const mediaQuery = Symbol("public product detail with videos");
  const reviewsQuery = Symbol("product reviews");
  const gallery = () => null;
  const product = {
    id: "1", name: "QA Café", urlKey: "qa-cafe", images: [{ url: "/storage/qa-cafe.webp" }],
    storefrontVideos: [
      { id: "1", url: null, mimeType: "video/mp4", posterUrl: "/storage/qa-poster.webp" },
      { id: "2", url: " /storage/qa-cafe.mp4 ", mimeType: "video/mp4", posterUrl: null },
    ],
  };
  const { default: renderProduct } = loadSource("src/components/catalog/product/StorefrontProductDetail.tsx", {
    "next/navigation": { notFound: () => assert.fail("product should exist"), redirect: () => assert.fail("unexpected redirect") },
    "@/components/common/skeleton/ProductSkeleton": {},
    "@/utils/constants": { getProductImageUrl: () => null },
    "@/components/common/slider/HeroCarousel": gallery,
    "@/graphql/catelog/queries/Product": { GET_PUBLIC_PRODUCT_DETAIL_WITH_VIDEOS: mediaQuery, GET_PRODUCT_REVIEWS: reviewsQuery },
    "@/lib/graphql-fetch": { graphqlRequest: async (query) => {
      if (query === reviewsQuery) return { products: { data: [] } };
      assert.equal(query, mediaQuery);
      return { products: { data: [product] } };
    } },
    "@components/catalog/product/RelatedProductsSection": {},
    "@components/catalog/product/ProductInfo": () => null,
    "@components/layout/navbar/MobileSearch": {},
    "@/components/common/StorefrontVisit": () => null,
    "@/utils/helper": {},
  });

  const [renderedGallery] = nodes(await renderProduct({ fullPath: "qa-cafe" }), gallery);
  assert.deepEqual(renderedGallery.props.images, [{ src: "/storage/qa-cafe.webp", altText: "QA Café" }]);
  assert.deepEqual(renderedGallery.props.videos, [
    { id: "2", src: "/storage/qa-cafe.mp4", mimeType: "video/mp4", poster: "/storage/qa-cafe.webp" },
  ]);
});

test("public cache reads stay tenant-local and private cookies bypass them", async () => {
  const context = loadSource("src/lib/storefront-experience/request-context.ts");
  for (const cookie of ["guest_cart_token=fixture", "session=fixture", `${runtime.EXPERIENCE_COOKIE}=pin; private=fixture`]) {
    assert.equal(context.isAnonymousStorefrontRead(new Headers({ cookie })), false);
  }
  assert.equal(context.isAnonymousStorefrontRead(new Headers({ authorization: "Bearer fixture" })), false);
  assert.equal(context.isAnonymousStorefrontRead(new Headers({ [runtime.PREVIEW_QUERY_HEADER]: "fixture" })), false);
  assert.equal(context.isAnonymousStorefrontRead(new Headers({ cookie: `${runtime.EXPERIENCE_COOKIE}=pin` })), true);
  const first = "one.jectstore.test";
  const second = "two.jectstore.test";
  const get = (host, title) => context.publicStorefrontRead(host, "example-product", 10_000, async () => title);
  assert.deepEqual(await Promise.all([get(first, "First"), get(first, "Duplicate"), get(second, "Second")]), ["First", "First", "Second"]);
  context.discardStorefrontPublicReads(first);
  assert.equal(await get(first, "Updated"), "Updated");
  assert.equal(await get(second, "Unchanged"), "Second");
  const ref = context.retainExperience(first, "signed-fixture", { engine: "next" });
  assert.equal(context.takeExperience(ref, second, "signed-fixture"), undefined);
  assert.equal(context.takeExperience(ref, first, "different-fixture"), undefined);
  assert.deepEqual(context.takeExperience(ref, first, "signed-fixture"), { engine: "next" });
  assert.equal(context.takeExperience(ref, first, "signed-fixture"), undefined);
});

test("legacy legal redirects require the exact locale-scoped backend record", () => {
  const cms = loadSource("src/utils/cms-links.ts");
  for (const path of ["/terms-of-use", "/page/terms-of-use"]) {
    const alias = cms.legalPageAlias(path);
    assert.equal(cms.legalPageDestination(alias, "/page/terms-conditions"), "/terms-conditions");
    assert.equal(cms.legalPageDestination(alias, null), undefined);
    assert.equal(cms.legalPageDestination(alias, "//other.test/page/terms-conditions"), undefined);
  }
  assert.equal(cms.legalPageAlias("/proposals/return-policy"), undefined);
  assert.equal(cms.legalPageDestination(cms.legalPageAlias("/return-policy"), "/page/refund-policy"), "/refund-policy");
});

test("only configured HTTPS social links are exposed by the experience", () => {
  const fixture = experience({ social_links: { x: "https://x.com/fixture", facebook: "#", linkedin: "javascript:void(0)", unsupported: "https://example.test" } });
  assert.deepEqual(runtime.parseStorefrontExperience(fixture).social_links, { x: "https://x.com/fixture" });
});

test("editorial limits count Unicode code points exactly like PHP mb_strlen", () => {
  const doc = nextDocument();
  doc.regions.header.settings.brand_name = "🛍️".repeat(40);
  assert.equal(doc.regions.header.settings.brand_name.length, 120, "UTF-16 units are not the contract limit");
  assert.equal(Array.from(doc.regions.header.settings.brand_name).length, 80);
  assert.deepEqual(documentApi.parseNextStorefrontDocument(doc), doc);
  doc.regions.header.settings.brand_name += "a";
  assert.throws(() => documentApi.parseNextStorefrontDocument(doc), /brand_name/);
});

test("opaque preview can load only public static resources without relaxing private document/API policies", () => {
  const { configHeader } = loadSource("src/utils/constants.ts");
  const publicPaths = ["/_next/static/:path*", "/image/:path*", "/brand/jectstore-logo.svg", "/fonts/panel-preview/v1/:path*"];
  for (const rule of configHeader) {
    const headers = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
    if (publicPaths.includes(rule.source)) {
      assert.equal(headers["Cross-Origin-Resource-Policy"], "cross-origin");
      assert.equal(headers["Access-Control-Allow-Origin"], "*");
    } else assert.equal(headers["Access-Control-Allow-Origin"], undefined, rule.source);
    assert.equal(headers["Access-Control-Allow-Credentials"], undefined);
  }
  assert.equal(configHeader[0].headers.find(({ key }) => key === "Cross-Origin-Resource-Policy").value, "same-site");
  const footer = readFileSync(resolve(root, "src/components/layout/footer/index.tsx"), "utf8");
  assert.doesNotMatch(footer, /aria-label=["'][^"']*Bagisto/);
});

test("actual cart cookie readers tolerate an opaque sandbox without reading or creating a session", (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  t.after(() => { if (previous) Object.defineProperty(globalThis, "document", previous); else delete globalThis.document; });
  const cookies = loadSource("src/utils/getCartToken.ts", {
    "@/utils/constants": { GUEST_CART_TOKEN: "guest_cart_token", IS_GUEST: "isGuest" },
    "@/utils/jwt-cookie": { decodeJWT: () => null },
  });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "fixture=hello%20world; untouched=1" } });
  assert.equal(cookies.getNativeCookie("fixture"), "hello world");
  assert.equal(cookies.getCookie("fixture"), "hello world");
  Object.defineProperty(globalThis, "document", { configurable: true, value: {
    get cookie() { throw new DOMException("Sandbox denies cookie access", "SecurityError"); },
    set cookie(_value) { assert.fail("Rendering a sandboxed preview must not write cookies"); },
  } });
  assert.equal(cookies.getNativeCookie("fixture"), null);
  assert.equal(cookies.getCookie("fixture"), null);
  assert.equal(cookies.getCartToken(), null);
});

test("Next document rejects unsupported capabilities rather than silently dropping them", () => {
  const mutations = [
    (doc) => { doc.template = "visual-debut"; },
    (doc) => { doc.schema_version = 2; },
    (doc) => { doc.css = "body{}"; },
    (doc) => { doc.sections[0].id = doc.sections[1].id; },
    (doc) => { doc.sections[0].type = "custom_html"; },
    (doc) => { doc.regions.header.visible = false; },
    (doc) => { doc.sections[1].settings.filters.channel_id = "2"; },
    (doc) => { doc.sections[1].settings.filters.limit = 12; },
    (doc) => { doc.sections[1].settings.filters.sort = "random_sql"; },
    (doc) => { doc.sections[2].settings.category_ids = [2, 3, 4, 5]; },
  ];
  for (const mutate of mutations) { const doc = nextDocument(); mutate(doc); assert.throws(() => documentApi.parseNextStorefrontDocument(doc)); }
});

test("editorial URLs reject scripts, protocol-relative links, controls and foreign navigation", () => {
  for (const value of ["javascript:alert(1)", "//outside.test", "/\\outside.test", "/x%0d%0aSet-Cookie:x", "https://outside.test"]) {
    const doc = nextDocument(); doc.regions.header.settings.menu_links[0].url = value;
    assert.throws(() => documentApi.parseNextStorefrontDocument(doc), value);
  }
  for (const image of ["javascript:alert(1)", "data:image/svg+xml,test", "https://user:password@outside.test/x", "http://outside.test/x"]) {
    const doc = nextDocument(); doc.sections[0].settings.images[0].image = image;
    assert.throws(() => documentApi.parseNextStorefrontDocument(doc), image);
  }
});

test("experience envelope distinguishes explicit legacy Next, published Next and native Visual", () => {
  assert.equal(runtime.parseStorefrontExperience(experience()).document.template, "next-current");
  assert.equal(runtime.parseStorefrontExperience(experience({ version: 0, published_revision_id: null, document: null })).document, null);
  assert.equal(runtime.parseStorefrontExperience(experience({ engine: "visual", base_key: "visual-debut", document: null })).engine, "visual");
  for (const overrides of [{ document: null }, { engine: "visual" }, { schema_version: 2 }, { published_revision_id: null }, { preview: true }, { currency: "" }, { currency: null }]) {
    assert.throws(() => runtime.parseStorefrontExperience(experience(overrides)));
  }
  assert.equal(runtime.parseStorefrontExperience(experience({ preview: true, published_revision_id: null }), true).preview, true);
});

test("empty cover gets an editable placeholder only in the authorized draft renderer", () => {
  const privateDraft = { preview: true, published_revision_id: null, editor_preview: true };
  assert.equal(runtime.parseStorefrontExperience(experience(privateDraft), true).editor_preview, true);
  assert.throws(() => runtime.parseStorefrontExperience(experience({ editor_preview: true })), { code: "editor-preview-contract" });
  assert.throws(() => runtime.parseStorefrontExperience(experience({ ...privateDraft, published_revision_id: 12 }), true), { code: "editor-preview-contract" });

  const { renderToStaticMarkup } = require("react-dom/server");
  const { createElement } = require("react");
  const blank = () => null;
  const { default: View } = loadSource("src/components/home/RenderStorefrontDocument.tsx", {
    "./ImageCarousel": ({ options }) => options.images.length ? createElement("img", { src: options.images[0].image }) : null,
    "./CreativeBannerCarousel": blank,
    "./ProductCarousel": { __esModule: true, default: blank, seededCarousel: () => false },
    "./CategoryCarousel": blank,
    "./StoreIntro": blank,
    "@/components/layout/navbar/MobileSearch": { MobileSearchBar: blank },
    "@/components/common/skeleton/CategoryCarouselSkeleton": { CategoryCarouselSkeleton: blank },
  });
  const document = { ...nextDocument(), sections: [{ id: "cover", type: "image_carousel", visible: true, settings: { images: [] } }] };
  const props = { document, currency: "USD" };
  assert.doesNotMatch(renderToStaticMarkup(createElement(View, props)), /Sube la imagen/);
  assert.match(renderToStaticMarkup(createElement(View, { ...props, emptyBannerLabel: "Sube la imagen de tu portada" })), /data-storefront-section-id="cover"[^>]*>Sube la imagen de tu portada/);
  document.sections[0].settings.images.push({ image: "/storage/cover.webp" });
  const custom = renderToStaticMarkup(createElement(View, { ...props, emptyBannerLabel: "Sube la imagen de tu portada" }));
  assert.match(custom, /img[^>]*src="\/storage\/cover.webp"/);
  assert.doesNotMatch(custom, /Sube la imagen/);
});

test("signed engine pin binds host, base, release, timestamp and maximum lifetime", () => {
  const signed = runtime.encodeExperiencePin(pin(), KEY);
  assert.deepEqual(runtime.decodeExperiencePin(signed, HOST, KEY, NOW), pin());
  assert.equal(runtime.decodeExperiencePin(signed, "b.jectstore.test", KEY, NOW), null);
  assert.equal(runtime.decodeExperiencePin(`${signed.slice(0, -1)}${signed.endsWith("a") ? "b" : "a"}`, HOST, KEY, NOW), null);
  assert.equal(runtime.decodeExperiencePin(signed, HOST, `${KEY}other`, NOW), null);
  for (const override of [{ issued_at: NOW + 60 }, { expires_at: NOW }, { expires_at: NOW + 86401 }, { mode: "request", expires_at: NOW + 61 }, { mode: "administrator" }, { published_revision_id: 0 }, { base_key: "visual-debut", published_revision_id: null }, { administrator: true }]) {
    assert.equal(runtime.decodeExperiencePin(runtime.encodeExperiencePin(pin(override), KEY), HOST, KEY, NOW), null);
  }
  const [payload, signature] = signed.split(".");
  assert.equal(signature, createHmac("sha256", KEY).update(`jectstore.experience.pin.v1\n${payload}`).digest("hex"), "Shared PHP/Node wire format");
});

test("session pins advance only with backend authorization while request pins freeze the exact revision", () => {
  const snapshot = runtime.parseStorefrontExperience(experience());
  const previous = pin({ published_revision_id: null });
  assert.throws(() => runtime.pinForExperience(snapshot, HOST, previous, NOW + 40));
  assert.deepEqual(runtime.pinForExperience({ ...snapshot, continuity_advanced_from: null }, HOST, previous, NOW + 40), pin({ mode: "session" }));
  assert.throws(() => runtime.pinForExperience({ ...snapshot, published_revision_id: 12 }, HOST, pin()));
  const advanced = runtime.pinForExperience({ ...snapshot, published_revision_id: 12, continuity_advanced_from: 11 }, HOST, pin());
  assert.equal(advanced.published_revision_id, 12); assert.equal(advanced.expires_at, pin().expires_at);
  assert.throws(() => runtime.pinForExperience({ ...snapshot, published_revision_id: 12, continuity_advanced_from: 11 }, HOST, pin({ mode: "request" })));
  const request = runtime.requestPinForExperience(snapshot, HOST, NOW);
  assert.equal(request.mode, "request"); assert.equal(request.expires_at - request.issued_at, 60);
  assert.throws(() => runtime.pinForExperience({ ...snapshot, base_key: "visual-debut" }, HOST, pin()));
});

test("legacy guest transport unwraps only the server token and never trusts browser cart identity", () => {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64");
  const wrap = (fields) => encodeURIComponent(`${header}.${Buffer.from(encodeURIComponent(JSON.stringify(fields))).toString("base64")}.guest`);
  for (const cartId of [1, 999999]) {
    assert.equal(runtime.legacyGuestProof(wrap({ sessionToken: "server-signed.token", cartId, isGuest: false })), "server-signed.token");
  }
  assert.equal(runtime.legacyGuestProof("server-signed.token"), "server-signed.token");
  assert.throws(() => runtime.legacyGuestProof(wrap({ cartId: 1, isGuest: true })), /guest-cookie/);
  assert.throws(() => runtime.legacyGuestProof(wrap({ sessionToken: "token\r\nheader" })), /guest-cookie/);
});

test("network origins come only from configuration and reject credentials/insecure remote origins", (t) => {
  env(t, { STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123", STOREFRONT_NATIVE_ORIGIN: "http://127.0.0.1:9124" });
  assert.equal(runtime.configuredOrigin("backend").origin, "http://127.0.0.1:9123");
  for (const origin of ["http://outside.test", "https://user:secret@outside.test", "https://outside.test/path", "https://outside.test?target=foo", "file:///tmp/fixture"]) {
    process.env.STOREFRONT_BACKEND_ORIGIN = origin;
    assert.throws(() => runtime.configuredOrigin("backend"));
  }
  const destination = runtime.nativeDestination("/category/example", "?q=hello%20world");
  assert.equal(destination.href, "http://127.0.0.1:9124/category/example?q=hello%20world");
  assert.throws(() => runtime.nativeDestination("//outside.test", ""));
});

test("pilot routing requires both the feature flag and an exact canonical host opt-in", (t) => {
  env(t, { STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_EXPERIENCE_HOST_POLICY: "", STOREFRONT_EXPERIENCE_HOSTS: "" });
  assert.equal(runtime.experiencesEnabledForHost(HOST), false);
  process.env.STOREFRONT_EXPERIENCE_HOSTS = `*.jectstore.test,https://${HOST},${HOST}:443`;
  assert.equal(runtime.experiencesEnabledForHost(HOST), false);
  process.env.STOREFRONT_EXPERIENCE_HOSTS = `${HOST}, b.jectstore.test`;
  assert.equal(runtime.experiencesEnabledForHost(HOST), true);
  assert.equal(runtime.experiencesEnabledForHost("not-a.jectstore.test"), false);
  process.env.STOREFRONT_EXPERIENCES_ENABLED = "false";
  assert.equal(runtime.experiencesEnabledForHost(HOST), false);
});

test("backend-registered policy accepts canonical domain candidates without a static tenant list", (t) => {
  env(t, { STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered", STOREFRONT_EXPERIENCE_HOSTS: "", NEXT_PUBLIC_LANDLORD_HOST: "app.jectstore.test" });
  for (const host of [HOST, "custom-shop.example", "future-tenant.jectstore.test", "xn--bcher-kva.example"]) {
    assert.equal(runtime.experiencesEnabledForHost(host), true, host);
  }
  assert.equal(runtime.experiencesEnabledForHost("app.jectstore.test"), false);
  for (const host of ["https://custom-shop.example", "custom-shop.example:443", "CUSTOM-SHOP.example", "custom-shop.example.", "127.0.0.1", "169.254.169.254", "[::1]", "user@custom-shop.example", "custom-shop.example/path", "*.example", "bad,host", ""]) {
    assert.equal(runtime.experiencesEnabledForHost(host), false, host);
  }
  process.env.STOREFRONT_EXPERIENCES_ENABLED = "false";
  assert.equal(runtime.experiencesEnabledForHost(HOST), false, "the global runtime switch still disables registered mode");
});

test("unknown host policies fail closed even when the exact pilot list contains the host", (t) => {
  env(t, { STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_EXPERIENCE_HOST_POLICY: "invalid", STOREFRONT_EXPERIENCE_HOSTS: HOST });
  for (const policy of ["invalid", "*", "all", "Backend-Registered", "backend-registered,pilot"]) {
    process.env.STOREFRONT_EXPERIENCE_HOST_POLICY = policy;
    assert.equal(runtime.experiencesEnabledForHost(HOST), false, policy);
  }
});

test("registered domain resolution keeps its fixed upstream and rejects an unknown backend tenant without fallback", async (t) => {
  env(t, { STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered", STOREFRONT_EXPERIENCE_HOSTS: "", STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123" });
  let calls = 0;
  const unknown = "unknown-customer.example";
  await assert.rejects(runtime.fetchStorefrontExperience({ host: unknown, fetcher: async (url, options) => {
    calls++;
    assert.equal(url.href, "http://127.0.0.1:9123/api/storefront/experience");
    assert.equal(new Headers(options.headers).get("host"), unknown);
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    return new Response(JSON.stringify({ error: "unregistered tenant" }), { status: 404, headers: { "Content-Type": "application/json" } });
  } }), /backend-404/);
  assert.equal(calls, 1);
});

test("untrusted forwarded and internal selector headers cannot choose a tenant/engine", () => {
  const headers = runtime.safeRequestHeaders(new Headers({
    host: HOST, "x-tenant-host": "b.test", "x-forwarded-host": "b.test", "forwarded": "host=b.test",
    "x-jectstore-experience-pin": "forged", "x-jectstore-native-host": "b.test", "x-jectstore-request-selection": "forged",
    cookie: "fixture=value", rsc: "1", "next-action": "fixture-action",
  }), HOST, "https:");
  assert.equal(headers.get("x-forwarded-host"), HOST);
  assert.equal(headers.get("x-tenant-host"), HOST);
  assert.equal(headers.get("x-jectstore-native-host"), null);
  assert.equal(headers.get("x-jectstore-request-selection"), null);
  assert.equal(headers.get("forwarded"), null);
  assert.equal(headers.get("rsc"), "1");
  assert.equal(headers.get("cookie"), "fixture=value");
});

test("native request authority preserves the validated ingress port without changing tenant identity", () => {
  for (const [incoming, expected] of [["Fashion.Localhost:8089", "fashion.localhost:8089"], ["shop.test:443", "shop.test:443"], ["shop.test:80", "shop.test:80"], ["shop.test", "shop.test"], ["shop.test.:8089", "shop.test:8089"]]) {
    assert.equal(runtime.experienceRequestAuthority(incoming), expected);
    assert.equal(runtime.canonicalExperienceHost(incoming), expected.split(":")[0]);
  }
  for (const invalid of [null, "", "shop.test:", "shop.test:0", "shop.test:65536", "shop.test:abc", "shop.test:8089,evil.test", "https://shop.test:8089", "user@shop.test:8089", "shop.test:8089/evil", "shop.test:8089\r\nx-tenant-host:evil.test"]) {
    assert.throws(() => runtime.experienceRequestAuthority(invalid), /host/);
  }
});

const query = () => "tenant=fixture&host=a.jectstore.test&channel=1&locale=es&page=7&version=2&actor=1&session=fixture-session-hmac&expires=1793062800&signature=fixture-signature&_editor_preview=fixture-nonce";
test("preview accepts only the signed fixed-endpoint query, preserving signature byte order", () => {
  assert.equal(runtime.validatePreviewQuery(`?${query()}`), query());
  assert.equal(runtime.validatePreviewQuery(`${query()}&panel=1`), `${query()}&panel=1`);
  for (const bad of [`${query()}&url=https://outside.test`, `${query()}&version=3`, "signature=x", `${query()}&x-tenant-host=b.test`, `${query()}&panel=0`, `${query()}&panel=1&proposal=fake`]) {
    assert.throws(() => runtime.validatePreviewQuery(bad));
  }
});

test("a panel draft is not a directly navigable or credentialed iframe URL", async (t) => {
  env(t, {
    STOREFRONT_EXPERIENCES_ENABLED: "true",
    STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
    STOREFRONT_RUNTIME_SIGNING_KEY: KEY,
  });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", { "@/lib/storefront-experience/runtime": runtime });
  const url = `http://${HOST}${runtime.PREVIEW_PATH}?${query()}&panel=1`;
  const panel = { "x-jectstore-panel-preview": "1", "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty", [runtime.PANEL_PREVIEW_PROTOCOL_HEADER]: "2" };
  for (const headers of [{}, { ...panel, "sec-fetch-dest": "iframe" }, { ...panel, "sec-fetch-site": "cross-site" }]) {
    const rejected = await proxy(new NextRequest(url, { headers: { host: HOST, ...headers } }));
    assert.equal(rejected.status, 404);
  }
  const allowed = await proxy(new NextRequest(url, { headers: { host: HOST, ...panel } }));
  assert.equal(allowed.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(allowed.headers.get("content-security-policy"), /frame-ancestors 'self'; sandbox allow-scripts; script-src 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  assert.match(allowed.headers.get("cache-control"), /no-store/);
  assert.equal(allowed.headers.get("referrer-policy"), "no-referrer");
  assert.equal(allowed.headers.get(`x-middleware-request-${runtime.PREVIEW_QUERY_HEADER}`), `${query()}&panel=1`);
  assert.equal(allowed.headers.get(`x-middleware-request-${runtime.PANEL_PREVIEW_PROTOCOL_HEADER}`), "2");
  const outsidePanel = await proxy(new NextRequest(`http://${HOST}${runtime.PREVIEW_PATH}?${query()}`, { headers: { host: HOST, ...panel } }));
  assert.equal(outsidePanel.headers.get(`x-middleware-request-${runtime.PANEL_PREVIEW_PROTOCOL_HEADER}`), null);
});

test("public fetch is no-store, fixed-target, redirect-denying and does not forward browser credentials", async (t) => {
  env(t, { STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123" });
  let called;
  const result = await runtime.fetchStorefrontExperience({ host: HOST, pin: "fixture-pin", incoming: new Headers({ cookie: "private-cookie", "x-tenant-host": "b.test" }), fetcher: async (url, options) => {
    called = { url: String(url), options };
    return Response.json(experience());
  } });
  assert.equal(result.base_key, "next-current");
  assert.equal(called.url, "http://127.0.0.1:9123/api/storefront/experience");
  assert.equal(called.options.cache, "no-store");
  assert.equal(called.options.redirect, "error");
  assert.equal(called.options.headers.get("host"), HOST);
  assert.equal(called.options.headers.get("cookie"), null);
  assert.equal(called.options.headers.get("x-jectstore-experience-pin"), "fixture-pin");
});

test("preview forwards the admin cookie only to the fixed backend and binds the signed host", async (t) => {
  env(t, { STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123" });
  await runtime.fetchStorefrontExperience({ host: HOST, previewQuery: query(), incoming: new Headers({ cookie: "fixture-admin-session" }), fetcher: async (url, options) => {
    assert.equal(new URL(url).pathname, "/api/storefront/next-preview");
    assert.equal(options.headers.get("cookie"), "fixture-admin-session");
    return Response.json(experience({ published_revision_id: null, preview: true }));
  } });
  await assert.rejects(() => runtime.fetchStorefrontExperience({ host: "b.jectstore.test", previewQuery: query(), fetcher: async () => { throw new Error("Must not fetch"); } }), /preview-host/);
});

test("backend errors, malformed documents and oversized bodies fail closed without legacy fallback", async (t) => {
  env(t, { STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123" });
  for (const response of [new Response("no", { status: 403 }), Response.json({ data: {} }), new Response("<html>error</html>"), new Response(" ".repeat(262145), { headers: { "content-type": "application/json" } })]) {
    await assert.rejects(() => runtime.fetchStorefrontExperience({ host: HOST, fetcher: async () => response }), /unavailable/);
  }
});

test("only a valid non-preview 503 JSON closure becomes a typed storefront state", async (t) => {
  env(t, { STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123" });
  const payload = {
    code: "STOREFRONT_CLOSED",
    store_name: "Café Las Nubes",
    whatsapp_url: "https://wa.me/573001234567?text=Hola%20Caf%C3%A9",
    reason: "Private detail",
  };
  const fetchResponse = (response, previewQuery) =>
    runtime.fetchStorefrontExperience({ host: HOST, previewQuery, fetcher: async () => response });

  await assert.rejects(() => fetchResponse(Response.json(payload, { status: 503 })), (error) => {
    assert.equal(error.code, "storefront-closed");
    assert.equal(error.status, 503);
    assert.deepEqual(error.details, { storeName: payload.store_name, whatsappUrl: payload.whatsapp_url });
    assert.doesNotMatch(error.message, /Private detail/);
    return true;
  });
  await assert.rejects(() => fetchResponse(Response.json({ code: payload.code }, { status: 503 })), (error) => {
    assert.equal(error.code, "storefront-closed");
    assert.deepEqual(error.details, {});
    return true;
  });

  for (const [response, previewQuery] of [
    [Response.json(payload, { status: 403 })],
    [Response.json(payload, { status: 404 })],
    [Response.json(payload)],
    [Response.json(payload, { status: 503 }), query()],
    [Response.json({ code: "STOREFRONT_CLOSED_TEMPORARILY" }, { status: 503 })],
    [new Response(JSON.stringify(payload), { status: 503, headers: { "Content-Type": "text/html" } })],
    [new Response("{", { status: 503, headers: { "Content-Type": "application/json" } })],
    [Response.json({ ...payload, store_name: "🚲".repeat(161) }, { status: 503 })],
    [Response.json({ ...payload, store_name: "name\u0000control" }, { status: 503 })],
    [Response.json({ ...payload, whatsapp_url: "https://wa.me/573001234567?text=" + "x".repeat(2048) }, { status: 503 })],
    [Response.json({ ...payload, reason: "x".repeat(262_145) }, { status: 503 })],
  ]) {
    await assert.rejects(() => fetchResponse(response, previewQuery), (error) => error.code !== "storefront-closed");
  }
  for (const whatsapp_url of [
    "javascript:alert(1)",
    "https://wa.me.attacker.invalid/573001234567",
    "https://wa.me@attacker.invalid/573001234567",
    "https://wa.me/573001234567?redirect=https://other.invalid",
    "https://wa.me/573001234567?text=a&text=b",
    "https://wa.me/573001234567\u0000",
  ]) {
    await assert.rejects(
      () => fetchResponse(Response.json({ ...payload, whatsapp_url }, { status: 503 })),
      (error) => error.code !== "storefront-closed",
      whatsapp_url,
    );
  }
});

test("a verified merchant pause has its own 503 and safely renders a public message", async (t) => {
  env(t, {
    STOREFRONT_BACKEND_ORIGIN: "http://127.0.0.1:9123",
    STOREFRONT_EXPERIENCES_ENABLED: "true",
  });
  const message = 'Volvemos el lunes <tienda> & equipo.';
  const payload = { code: "STOREFRONT_CLOSED", state: "paused", pause_message: message };
  const { closedStorefrontResponse } = loadSource("src/lib/storefront-experience/closed.ts");

  for (const pauseMessage of [message, undefined, "x".repeat(501)]) {
    let details;
    await assert.rejects(() => runtime.fetchStorefrontExperience({
      host: HOST,
      fetcher: async () => Response.json({ ...payload, pause_message: pauseMessage }, { status: 503 }),
    }), (error) => {
      assert.equal(error.details.paused, true);
      details = error.details;
      return true;
    });
    const response = closedStorefrontResponse(details, false);
    assert.equal(response.status, 503);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    const html = await response.text();
    assert.match(html, /Esta tienda está en pausa/);
    assert.doesNotMatch(html, /<tienda>/);
    assert.match(html, pauseMessage === message
      ? /Volvemos el lunes &lt;tienda&gt; &amp; equipo\./
      : /La tienda volverá a abrir/);
    assert.equal(await closedStorefrontResponse(details, true).text(), "");
  }

  for (const [status, state] of [[404, "paused"], [503, "other"]]) {
    await assert.rejects(() => runtime.fetchStorefrontExperience({
      host: HOST,
      fetcher: async () => Response.json({ ...payload, state }, { status }),
    }), (error) => error.code !== "storefront-closed");
  }
});

test("[HTTP] public proxy serves a closed shop without changing the buyer's experience cookie", async (t) => {
  const testHost = "closed.jectstore.test";
  const storeName = 'Café <a> & "Lima"';
  let receivedHost;
  let receivedCookie;
  const origin = await startHttpFixture(t, (req, res) => {
    receivedHost = req.headers.host;
    receivedCookie = req.headers.cookie;
    const isClosed = receivedHost === testHost;
    res.writeHead(503, { "Content-Type": "application/json" }).end(JSON.stringify(isClosed ? {
      code: "STOREFRONT_CLOSED",
      store_name: storeName,
      whatsapp_url: "https://wa.me/573001234567?text=Hola%20Lima",
      reason: "billing reason",
    } : { code: "BACKEND_UNAVAILABLE" }));
  });
  env(t, {
    STOREFRONT_BACKEND_ORIGIN: origin,
    STOREFRONT_EXPERIENCES_ENABLED: "true",
    STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
    STOREFRONT_RUNTIME_SIGNING_KEY: randomBytes(32).toString("base64url"),
    NEXTAUTH_SECRET: "",
  });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", { "@/lib/storefront-experience/runtime": runtime });
  const requestFor = (host, method = "GET") => new NextRequest(`http://${host}/product/taza`, {
    method,
    headers: {
      host,
      cookie: `${runtime.EXPERIENCE_COOKIE}=previous-pin; guest_cart_token=guest-fixture`,
      "x-tenant-host": testHost,
      "x-jectstore-storefront-closed": "STOREFRONT_CLOSED",
    },
  });

  const closed = await proxy(requestFor(testHost));
  assert.equal(receivedHost, testHost);
  assert.equal(receivedCookie, undefined);
  assert.equal(closed.status, 503);
  assert.match(closed.headers.get("content-type"), /^text\/html/);
  assert.match(closed.headers.get("cache-control"), /no-store/);
  assert.match(closed.headers.get("x-robots-tag"), /noindex/);
  assert.equal(closed.headers.get("referrer-policy"), "no-referrer");
  assert.equal(closed.headers.get("set-cookie"), null);
  const html = await closed.text();
  assert.match(html, /Esta tienda no está disponible por ahora/);
  assert.match(html, /Café &lt;a&gt; &amp; &quot;Lima&quot;/);
  assert.match(html, /href="https:\/\/wa\.me\/573001234567\?text=Hola%20Lima"/);
  assert.doesNotMatch(html, /billing reason|STOREFRONT_CLOSED|<a> &/);
  assert.equal(await (await proxy(requestFor(testHost, "HEAD"))).text(), "");

  const generic = await proxy(requestFor("other.jectstore.test"));
  assert.equal(receivedHost, "other.jectstore.test");
  assert.equal(generic.status, 503);
  assert.equal(generic.headers.get("set-cookie"), null);
  assert.match(await generic.text(), /No pudimos cargar esta versión de la tienda/);
});

test("[HTTP] the native storefront keeps the panel marker only on an authenticated fetch-shaped preview request", async (t) => {
  const origin = await startHttpFixture(t, (req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify(experience({ engine: "visual", base_key: "visual-debut", document: null })),
    );
  });
  env(t, {
    STOREFRONT_RUNTIME_SIGNING_KEY: KEY,
    STOREFRONT_BACKEND_ORIGIN: origin,
    STOREFRONT_NATIVE_ORIGIN: origin,
    STOREFRONT_EXPERIENCES_ENABLED: "true",
    STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
  });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", { "@/lib/storefront-experience/runtime": runtime });
  const incoming = { host: HOST, "x-jectstore-panel-preview": "1", "sec-fetch-site": "same-origin" };
  const query = "?_panelVisualPreview=published&_previewMode=visual-debut";
  for (const [target, dest, expected] of [[query, "empty", "1"], [query, "iframe", null], ["", "empty", null]]) {
    const request = new NextRequest(`http://${HOST}/${target}`, { headers: { ...incoming, "sec-fetch-dest": dest } });
    const response = await proxy(request);
    assert.ok(response.headers.has("x-middleware-rewrite"));
    assert.equal(response.headers.get("x-middleware-request-x-jectstore-panel-preview"), expected);
  }
});

test("[HTTP] the two published phone previews use the fixed backend and only permit their own panel to frame them", async (t) => {
  const signature = "1".repeat(64);
  const query = `tenant=a&host=${HOST}&actor=1&session=${"2".repeat(64)}&revision=11&expires=${NOW + 60}`;
  const homeQuery = `${query}&signature=${signature}`;
  const productQuery = `${query}&product=12&signature=${signature}`;
  const draftQuery = `${query}&draft=1&product=12&signature=${signature}`;
  const sessionCookie = "fixture_panel_session=authorized";
  let observed;
  let productId = 12;
  let availability;
  const origin = await startHttpFixture(t, (req, res) => {
    observed = { host: req.headers.host, path: req.url, cookie: req.headers.cookie };
    const isProduct = req.url.startsWith("/api/storefront/next-published-preview/product?");
    const isDraft = new URL(req.url, "http://example.test").searchParams.has("draft");
    const expected = isDraft ? draftQuery : isProduct ? productQuery : homeQuery;
    if (req.url.split("?")[1] !== expected || req.headers.cookie !== sessionCookie) {
      res.writeHead(403).end();
      return;
    }
    const draft = {
      id: productId, type: "simple", name: "Café sin publicar", short_description: "Tueste claro",
      description_html: "", price: { amount: "42.50", currency: "MXN" }, media: [{ src: "/storage/product/12/coffee.webp" }],
      category: { name: "Café", slug: "cafe" },
      ...(availability ? { availability: { state: availability } } : {}),
    };
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(experience({
      preview: true, brand_color: "#126ABC", brand_color_configured: true, product: isDraft ? { id: productId, draft } : isProduct ? { id: productId, slug: "cafe-fixture" } : null,
    })));
  });
  env(t, {
    STOREFRONT_BACKEND_ORIGIN: origin,
    STOREFRONT_EXPERIENCES_ENABLED: "true",
    STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
  });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", { "@/lib/storefront-experience/runtime": runtime });

  for (const [scope, signed] of [["home", homeQuery], ["product", productQuery]]) {
    const request = new NextRequest(`http://${HOST}${runtime.PUBLISHED_PREVIEW_PATHS[scope]}?${signed}`, {
      headers: {
        host: HOST, cookie: sessionCookie, "x-jectstore-next-published-preview-scope": "forged",
        "x-jectstore-panel-preview": "1", "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty",
        [runtime.PANEL_PREVIEW_PROTOCOL_HEADER]: "2",
      },
    });
    const response = await proxy(request);
    const csp = response.headers.get("content-security-policy");
    assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.match(csp, /frame-ancestors 'self'; sandbox allow-scripts; script-src 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    assert.match(csp, /form-action 'none'; connect-src 'none'/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(response.headers.get(`x-middleware-request-${runtime.PUBLISHED_PREVIEW_SCOPE_HEADER}`), scope);
    assert.equal(response.headers.get(`x-middleware-request-${runtime.PANEL_PREVIEW_PROTOCOL_HEADER}`), "2");
    const result = await runtime.fetchPublishedPreview(HOST, scope, signed, sessionCookie);
    assert.equal(result.experience.document.template, "next-current");
    assert.equal(result.experience.brand_color, "#126ABC");
    assert.deepEqual(result.product, scope === "home" ? null : { id: 12, slug: "cafe-fixture" });
    assert.deepEqual(observed, { host: HOST, path: `/api/storefront/next-published-preview/${scope}?${signed}`, cookie: sessionCookie });
  }

  await assert.rejects(() => runtime.fetchPublishedPreview(HOST, "home", homeQuery, null), /published-preview-forbidden/);
  await assert.rejects(() => runtime.fetchPublishedPreview(HOST, "home", homeQuery, "fixture_panel_session=other"), /published-preview-backend/);
  await assert.rejects(() => runtime.fetchPublishedPreview("other.jectstore.test", "home", homeQuery, sessionCookie), /published-preview-query/);
  await assert.rejects(() => runtime.fetchPublishedPreview(HOST, "product", homeQuery, sessionCookie), /published-preview-query/);
  await assert.rejects(() => runtime.fetchPublishedPreview(HOST, "home", `${homeQuery}&revision=11`, sessionCookie), /published-preview-query/);
  const privateDraft = new NextRequest(`http://${HOST}${runtime.PUBLISHED_PREVIEW_PATHS.product}?${draftQuery}`, {
    headers: { host: HOST, cookie: sessionCookie, "sec-fetch-site": "same-origin", "sec-fetch-dest": "iframe" },
  });
  assert.equal((await proxy(privateDraft)).status, 404);
  const draftResult = await runtime.fetchPublishedPreview(HOST, "product", draftQuery, sessionCookie);
  assert.equal(draftResult.product.draft.name, "Café sin publicar");
  assert.equal(draftResult.product.draft.storefrontPrice.final, "42.50");
  assert.equal(draftResult.product.draft.isSaleable, null);
  assert.deepEqual(draftResult.product.draft.categories, [{ name: "Café", slug: "cafe" }]);
  for (const [state, expected] of [["available", true], ["out_of_stock", false]]) {
    availability = state;
    const read = await runtime.fetchPublishedPreview(HOST, "product", draftQuery, sessionCookie);
    assert.equal(read.product.draft.isSaleable, expected);
  }
  productId = 13;
  await assert.rejects(() => runtime.fetchPublishedPreview(HOST, "product", productQuery, sessionCookie), /published-preview-product/);
});

test("[HTTP] private product and draft storefront previews distinguish their deadline from an upstream 404", async (t) => {
  const productQuery = new URLSearchParams({ tenant: "a", host: HOST, actor: "1", session: "2".repeat(64), revision: "11", expires: String(NOW + 60), product: "12", signature: "1".repeat(64) });
  const origin = await startHttpFixture(t, (request, response) => {
    const parameters = new URL(request.url, "http://fixture.test").searchParams;
    if (parameters.has("draft") || parameters.get("version") === "3") return;
    response.writeHead(404).end();
  });
  env(t, { STOREFRONT_BACKEND_ORIGIN: origin });

  const readProduct = () => runtime.fetchPublishedPreview(HOST, "product", productQuery.toString(), "fixture_panel_session=authorized");
  const readDraft = (previewQuery) => runtime.fetchStorefrontExperience({ host: HOST, previewQuery });
  await assert.rejects(readProduct, { code: "published-preview-backend", status: 404 });
  await assert.rejects(() => readDraft(query()), { code: "backend-404", status: 404 });
  productQuery.set("draft", "1");
  await Promise.all([
    assert.rejects(readProduct, { code: "panel-preview-timeout", status: 504 }),
    assert.rejects(() => readDraft(query().replace("version=2", "version=3")), { code: "panel-preview-timeout", status: 504 }),
  ]);
});

test("the product preview only reports a recoverable problem to the opted-in panel", async () => {
  const incoming = new Headers();
  const loader = loadSource("src/lib/storefront-experience/server.ts", {
    "next/headers": { headers: async () => incoming },
    "./runtime": runtime,
  });
  let failure = new runtime.StorefrontExperienceError("panel-preview-timeout", 504);
  const { default: preview } = loadSource("src/app/layout.tsx", {
    "next/font/google": { Outfit: () => ({ variable: "preview-font" }) },
    "./globals.css": {},
    "@/providers": {},
    "@utils/helper": {},
    "@utils/metadata": {},
    "@/providers/ReactQueryProvider": {},
    "@/app/portal/PortalShell": {},
    "@/utils/server/request-base-url": {},
    "@/utils/server/storefront-seo": {},
    "@/utils/server/storefront-locale": { getStorefrontLocaleCode: () => assert.fail("failed preview must not read the storefront locale") },
    "@/lib/storefront-experience/runtime": runtime,
    "next/headers": { headers: async () => incoming },
    "@/lib/storefront-experience/server": {
      getNextPublishedPreview: async () => { throw failure; },
      getNextPreviewExperience: async () => { throw failure; },
      panelPreviewProblem: loader.panelPreviewProblem,
    },
    "next/navigation": { notFound: () => { throw new Error("not found fixture"); } },
  });

  incoming.set(runtime.PUBLISHED_PREVIEW_QUERY_HEADER, "signed-preview-fixture");
  const render = () => preview({ children: null });
  const marker = async () => (await render()).props.children[0].props.children;
  await assert.rejects(render, /not found fixture/);
  incoming.set(runtime.PANEL_PREVIEW_PROTOCOL_HEADER, "2");
  const timeout = await marker();
  assert.equal(timeout.type, "meta");
  assert.deepEqual(timeout.props, { name: "jectstore-panel-preview-error", content: "timeout" });
  failure = new runtime.StorefrontExperienceError("published-preview-backend", 404);
  await assert.rejects(render, /not found fixture/);
  failure = new runtime.StorefrontExperienceError("published-preview-backend", 503);
  assert.equal((await marker()).props.content, "unavailable");

  incoming.delete(runtime.PUBLISHED_PREVIEW_QUERY_HEADER);
  incoming.set(runtime.PREVIEW_QUERY_HEADER, "signed-draft-fixture");
  failure = new runtime.StorefrontExperienceError("panel-preview-timeout", 504);
  assert.equal((await marker()).props.content, "timeout");
  failure = new runtime.StorefrontExperienceError("backend-404", 404);
  await assert.rejects(render, /not found fixture/);
});

test("[HTTP] actual fixed-origin HTTP transport preserves tenant Host and refuses redirects and empty responses", async (t) => {
  let destination = "valid";
  let observedHost;
  const origin = await startHttpFixture(t, (req, res) => {
    observedHost = req.headers.host;
    if (destination === "redirect") { res.writeHead(302, { Location: "https://outside.invalid/never-follow" }).end(); return; }
    if (destination === "empty") { res.writeHead(204).end(); return; }
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(experience()));
  });
  env(t, { STOREFRONT_BACKEND_ORIGIN: origin });
  assert.equal((await runtime.fetchStorefrontExperience({ host: HOST })).currency, "MXN");
  assert.equal(observedHost, HOST, "Unlike Node fetch, the explicit Host must survive transport");
  destination = "redirect"; await assert.rejects(() => runtime.fetchStorefrontExperience({ host: HOST }), /backend-302/);
  destination = "empty"; await assert.rejects(() => runtime.fetchStorefrontExperience({ host: HOST }), /backend-204/);
});

test("[HTTP] a slow published experience still resolves through the same tenant host", async (t) => {
  const origin = await startHttpFixture(t, async (req, res) => {
    assert.equal(req.method, "GET");
    assert.equal(req.url, "/api/storefront/experience");
    assert.equal(req.headers.host, HOST);
    await new Promise(resolve => setTimeout(resolve, 5_150));
    if (!res.destroyed) res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(experience()));
  });
  env(t, { STOREFRONT_BACKEND_ORIGIN: origin });
  const resolved = await runtime.fetchStorefrontExperience({ host: HOST });
  assert.equal(resolved.base_key, "next-current");
  assert.equal(resolved.currency, "MXN");
});

test("reserved API, admin, auth callbacks and assets never route as storefront HTML", () => {
  for (const path of ["/api/auth/callback/credentials", "/api/cart/addToCart", "/%61pi/cart/addToCart", "/graphql", "/admin/login", "/_next/static/x.js", "/themes/visual/app.css", "/storage/x.jpg", "/brand/logo.svg", "/portal", "/checkout/recover/1", "/__jectstore-native/admin"]) {
    assert.equal(runtime.isExperiencePage(path), false, path);
  }
  for (const path of ["/", "/product/item", "/cart", "/checkout", "/customer/login", "/search?q=one"]) assert.equal(runtime.isExperiencePage(path), true, path);
});

const element = (type, props) => ({ type, props: props || {} });
const componentMocks = {
  react: { Suspense: "Suspense" }, "react/jsx-runtime": { jsx: element, jsxs: element, Fragment: "Fragment" },
  "@/components/common/StorefrontLink": { default: "a", __esModule: true },
  "./ImageCarousel": { default: "ImageCarousel", __esModule: true }, "./ProductCarousel": { default: "ProductCarousel", __esModule: true, seededCarousel: () => false },
  "./CreativeBannerCarousel": { default: "CreativeBannerCarousel", __esModule: true },
  "./CategoryCarousel": { default: "CategoryCarousel", __esModule: true }, "@/components/layout/navbar/MobileSearch": { MobileSearchBar: "MobileSearchBar" },
  "@/components/common/skeleton/CategoryCarouselSkeleton": { CategoryCarouselSkeleton: "CategorySkeleton" },
  "./StoreIntro": { default: "StoreIntro", __esModule: true },
};
function nodes(tree, type) {
  if (Array.isArray(tree)) return tree.flatMap((node) => nodes(node, type));
  if (!tree || typeof tree !== "object") return [];
  return [...(tree.type === type ? [tree] : []), ...nodes(tree.props?.children, type)];
}

test("product loading placeholders fit their own gallery and information columns", () => {
  const { ProductGallerySkeleton, ProductInfoSkeleton } = loadSource("src/components/common/skeleton/ProductSkeleton.tsx", {
    "@/utils/hooks/useScrollTo": { useScrollToTop: () => {} },
  });
  const gallery = ProductGallerySkeleton();
  const information = ProductInfoSkeleton();
  assert.equal(gallery.props.style.aspectRatio, "380/316");
  assert.match(gallery.props.className, /(?:^| )w-full(?: |$)/);
  assert.match(information.props.className, /(?:^| )min-w-0(?: |$)/);
  const groups = nodes(information, "div").map(node => node.props.className || "");
  assert.ok(groups.some(classes => classes.includes("flex-wrap")));
  assert.ok(groups.some(classes => classes.includes("flex-col") && classes.includes("sm:flex-row")));
});

test("actual shared renderer preserves section order, explicit layout, visibility and editorial props", () => {
  const render = loadSource("src/components/home/RenderStorefrontDocument.tsx", componentMocks).default;
  const doc = nextDocument();
  const first = render({ document: doc, currency: "MXN" });
  assert.equal(nodes(first, "ProductCarousel")[0].props.layout, "three-item");
  assert.equal(nodes(first, "ProductCarousel")[0].props.currency, "MXN");
  assert.equal(nodes(first, "CategoryCarousel")[0].props.editorial.title, "Categorías editoriales");
  doc.sections.reverse();
  doc.sections[2].visible = false;
  const moved = render({ document: doc, currency: "MXN" });
  assert.equal(nodes(moved, "ImageCarousel").length, 0);
  assert.equal(nodes(moved, "ProductCarousel")[0].props.layout, "three-item", "Moving a section cannot change its layout");
  assert.deepEqual(nodes(moved, "div").map((node) => node.props["data-storefront-section-id"]), ["categories-1", "products-1"]);
});

test("typed store intro preserves legacy content and owns its spacing without extra mobile search", () => {
  const { STORE_INTRO_DEFAULTS } = loadSource("src/lib/storefront-experience/store-intro.ts");
  const doc = nextDocument();
  doc.sections = [{ id: "store-intro", type: "store_intro", visible: true, settings: { ...STORE_INTRO_DEFAULTS } }];
  assert.deepEqual(documentApi.parseNextStorefrontDocument(doc), doc);
  const render = loadSource("src/components/home/RenderStorefrontDocument.tsx", componentMocks).default;
  const tree = render({ document: doc, currency: "COP" });
  assert.equal(nodes(tree, "MobileSearchBar").length, 0);
  assert.equal(nodes(tree, "section").length, 0, "The intro owns its original section container");
  assert.deepEqual(nodes(tree, "StoreIntro")[0].props.settings, STORE_INTRO_DEFAULTS);
  const intro = loadSource("src/components/home/StoreIntro.tsx", { ...componentMocks, "@/components/common/StorefrontLink": { __esModule: true, default: "a" } }).default({ settings: STORE_INTRO_DEFAULTS });
  assert.equal(nodes(intro, "h1")[0].props.children, STORE_INTRO_DEFAULTS.heading);
  assert.deepEqual(nodes(intro, "a").map(link => [link.props.href, link.props.children]), [["/search", "Ver catálogo"], ["/customer/login", "Ingresar"]]);
  assert.equal(nodes(intro, "section")[0].props.className, "mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16");
  doc.sections.push(nextDocument().sections[1], { ...doc.sections[0], id: "second-intro" }, nextDocument().sections[2]);
  const mixed = render({ document: doc, currency: "COP" });
  assert.deepEqual(nodes(mixed, "div").map(node => node.props["data-storefront-section-id"]), ["store-intro", "products-1", "second-intro", "categories-1"]);
  assert.equal(nodes(mixed, "MobileSearchBar").length, 1);
  assert.equal(nodes(mixed, "section").length, 2);
});

test("intro cannot become empty, executable markup, foreign navigation or arbitrary styles", () => {
  const { STORE_INTRO_DEFAULTS } = loadSource("src/lib/storefront-experience/store-intro.ts");
  const doc = nextDocument();
  doc.sections = [{ id: "store-intro", type: "store_intro", visible: true, settings: { ...STORE_INTRO_DEFAULTS } }];
  for (const [key, value] of [["heading", ""], ["primary_label", "  "], ["secondary_label", ""], ["body", "<script>unsafe</script>"], ["primary_url", "/%2foutside.test"], ["secondary_url", "https://outside.test"], ["css", "body{}"], ["html", "<b>override</b>"]]) {
    const invalid = structuredClone(doc); invalid.sections[0].settings[key] = value;
    assert.throws(() => documentApi.parseNextStorefrontDocument(invalid), key);
  }
  for (const url of ["/search?q=50%25", "/search?q=50%", "/search?q=hola%20mundo", "/search?q=%FF"]) {
    doc.sections[0].settings.primary_url = url;
    assert.equal(documentApi.parseNextStorefrontDocument(doc).sections[0].settings.primary_url, url);
  }
  for (const heading of ["\u00a0", "\ufeff", "\u0085"]) {
    doc.sections[0].settings.heading = heading;
    assert.throws(() => documentApi.parseNextStorefrontDocument(doc));
  }
});

test("Clásica loads only an explicitly configured six-digit color from a real Next document", () => {
  const parsed = (data, preview = false) => runtime.parseStorefrontExperience(experience(data), preview);
  assert.equal(parsed({ brand_color: "#C6F432", brand_color_configured: false }).brand_color, undefined);
  assert.equal(parsed({ brand_color: "#C6F432" }).brand_color, undefined);
  assert.equal(parsed({ brand_color: "#C6F432", brand_color_configured: true }).brand_color, "#C6F432");
  assert.equal(parsed({ brand_color: "#8c2f39", brand_color_configured: true, preview: true, published_revision_id: null }, true).brand_color, "#8C2F39");
  for (const brand_color of ["#fff", "#123456\n", "red", "#123456;--fake:red", "url(/private)", "", null, 123456]) {
    assert.equal(parsed({ brand_color, brand_color_configured: true }).brand_color, undefined);
  }
  assert.equal(parsed({ brand_color: "#C6F432", brand_color_configured: "true" }).brand_color, undefined);
  assert.equal(parsed({ brand_color: "#C6F432", brand_color_configured: true, document: null, published_revision_id: null, version: 0 }).brand_color, undefined);
  assert.equal(parsed({ brand_color: "#C6F432", brand_color_configured: true, document: null, engine: "visual", base_key: "visual-debut" }).brand_color, undefined);
});

test("Clásica forwards an optional published policy list from the experience to the footer", async () => {
  let current;
  const layout = loadSource("src/app/(public)/layout.tsx", {
    "@/components/layout/StorefrontShell": { default: "StorefrontShell", __esModule: true },
    "@/lib/storefront-experience/server": { getStorefrontExperience: async () => current },
    "@/utils/server/storefront-seo": { getStorefrontSeoPayload: async () => null },
    "./error-context": { StorefrontErrorNameProvider: "StorefrontErrorNameProvider" },
  }).default;
  const shell = loadSource("src/components/layout/StorefrontShell.tsx", {
    "next/headers": { headers: async () => new Headers() },
    "./footer": { default: "footer", __esModule: true },
    "./navbar": { default: "nav", __esModule: true },
    "@/components/common/whatsapp/FloatingWhatsAppButton": { default: "button", __esModule: true },
    "@/utils/server/tenant-whatsapp": { getTenantWhatsAppConfig: async () => null },
  }).default;
  for (const [input, expected] of [
    [undefined, undefined],
    [[1, 2], undefined],
    [[1, "privacy-policy"], undefined],
    [[], []],
    [["REFUND-POLICY", "return-policy"], ["refund-policy", "return-policy"]],
  ]) {
    const payload = experience(input === undefined ? {} : { published_policies: input });
    current = runtime.parseStorefrontExperience(payload);
    assert.equal(Object.hasOwn(current, "published_policies"), expected !== undefined, JSON.stringify(input));
    const view = await layout({ children: null });
    const result = await shell(nodes(view, "StorefrontShell")[0].props);
    assert.deepEqual(nodes(result, "footer")[0].props.publishedPolicies, expected);
  }
});

test("the same storefront shell applies a readable action color in the public page and signed previews", async () => {
  const requestHeaders = new Headers();
  const shellMocks = {
    "next/headers": { headers: async () => requestHeaders },
    "./footer": { default: "footer", __esModule: true },
    "./navbar": { default: "nav", __esModule: true },
    "@/components/common/whatsapp/FloatingWhatsAppButton": { default: "button", __esModule: true },
    "@/utils/server/tenant-whatsapp": { getTenantWhatsAppConfig: async () => null },
  };
  const shell = loadSource("src/components/layout/StorefrontShell.tsx", shellMocks).default;
  const document = nextDocument();
  const unbranded = await shell({ document });
  assert.equal(unbranded.props["data-sf-brand"], undefined);
  assert.equal(unbranded.props.style, undefined);
  assert.equal(nodes(unbranded, "nav")[0].props.panelPreview, false);
  requestHeaders.set(runtime.PANEL_PREVIEW_PROTOCOL_HEADER, "2");
  assert.equal(nodes(await shell({ document }), "nav")[0].props.panelPreview, true);
  requestHeaders.delete(runtime.PANEL_PREVIEW_PROTOCOL_HEADER);
  assert.equal((await shell({ document, brandColor: "#AAAAAA;}body{color:red" })).props.style, undefined);
  const lime = await shell({ document, brandColor: "#C6F432" });
  assert.equal(lime.props["data-sf-brand"], "");
  assert.equal(lime.props.style["--sf-action"], "#C6F432");
  assert.equal(lime.props.style["--sf-action-content"], "#000000");
  assert.match(lime.props.style["--sf-action-hover"], /#FFFFFF/);
  const wine = await shell({ document, brandColor: "#8C2F39" });
  assert.equal(wine.props.style["--sf-action-content"], "#FFFFFF");
  assert.match(wine.props.style["--sf-action-active"], /#000000/);

  const previewRoutes = [
    ["src/app/(public)/layout.tsx", null, "#1F5F4A"],
    ["src/app/%5F%5Fstorefront-next-preview/page.tsx", null, "#8C2F39"],
    ["src/app/%5F%5Fstorefront-next-published-preview/page.tsx", null, "#C6F432"],
    ["src/app/%5F%5Fstorefront-next-product-preview/page.tsx", { id: 12, slug: "fixture" }, "#7A4B2A"],
  ];
  for (const [path, product, brand_color] of previewRoutes) {
    const initialExperience = runtime.parseStorefrontExperience(experience({ brand_color, brand_color_configured: true }));
    const mocks = {
      "@/lib/storefront-experience/server": {
        getStorefrontExperience: async () => initialExperience,
        getNextPreviewExperience: async () => initialExperience,
        getNextPublishedPreview: async () => ({ experience: initialExperience, product }),
      },
      "@/components/layout/StorefrontShell": { default: "StorefrontShell", __esModule: true },
      "@/components/home/RenderStorefrontDocument": { default: "RenderStorefrontDocument", __esModule: true },
      "@/components/home/NextPreviewBridge": { default: "NextPreviewBridge", __esModule: true },
      "@/components/catalog/product/StorefrontProductDetail": { default: "StorefrontProductDetail", __esModule: true },
      "@/utils/server/storefront-seo": { getStorefrontSeoPayload: async () => null },
      "./error-context": { StorefrontErrorNameProvider: "StorefrontErrorNameProvider" },
      "next/navigation": { notFound: () => assert.fail("fixture should render") },
    };
    const view = await loadSource(path, mocks).default({ children: null });
    const props = nodes(view, "StorefrontShell")[0].props;
    assert.equal(props.brandColor, brand_color, path);
    assert.equal(props.document, initialExperience.document, path);
  }
});

test("request loader memoizes one backend revision for home and shell", async (t) => {
  env(t, { STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_EXPERIENCE_HOST_POLICY: "pilot", STOREFRONT_EXPERIENCE_HOSTS: HOST, STOREFRONT_RUNTIME_SIGNING_KEY: KEY });
  const current = Math.floor(Date.now() / 1000);
  const selection = runtime.encodeExperiencePin(pin({ mode: "request", issued_at: current, expires_at: current + 60 }), KEY);
  let count = 0;
  const loader = loadSource("src/lib/storefront-experience/server.ts", {
    "server-only": {}, react: { cache: (fn) => { let promise; return () => promise ??= fn(); } },
    "next/headers": { headers: async () => new Headers({ host: HOST, [runtime.EXPERIENCE_REQUEST_HEADER]: selection }) },
    "./runtime": { ...runtime, fetchStorefrontExperience: async () => { count++; return runtime.parseStorefrontExperience(experience()); } },
  });
  const [home, shell, footer] = await Promise.all([loader.getStorefrontExperience(), loader.getStorefrontExperience(), loader.getStorefrontExperience()]);
  assert.equal(count, 1); assert.equal(home, shell); assert.equal(shell, footer);
});

test("actual GraphQL cache scope uses verified channel/locale/engine/revision, not spoofed hint headers", async (t) => {
  env(t, { NODE_ENV: "production", STOREFRONT_REALTIME_MODE: "false", STOREFRONT_EXPERIENCES_ENABLED: "true", STOREFRONT_RUNTIME_SIGNING_KEY: KEY });
  let verified = runtime.parseStorefrontExperience(experience());
  const keys = []; const clients = [];
  const incoming = new Headers({ host: HOST, "x-jectstore-client-ip": "203.0.113.10", "x-tenant-host": "forged.test", "x-locale": "xx", "x-jectstore-experience-channel": "999", "x-jectstore-experience-revision": "999" });
  const graphql = loadSource("src/lib/graphql-fetch.ts", {
    "server-only": {},
    "next/cache": { unstable_cache: (fn, key) => { keys.push(key[0]); return fn; } },
    "next/headers": { headers: async () => incoming }, graphql: { print: () => "fixture-query" },
    "./apollo-client": { __esModule: true, default: (options) => { clients.push(options); return { query: async () => ({ data: { ok: true } }) }; } },
    "@/utils/constants": { GRAPHQL_URL: "http://127.0.0.1:9/graphql" },
    "@/utils/storefront-cache-scope": { canonicalCacheHostname: (host) => host, storefrontCacheTags: async (host) => [host] },
    "@/utils/graphql-endpoint": { buildTenantForwardHeaders: (host) => ({ "x-tenant-host": host }), resolveServerGraphqlUrl: (url) => url, resolveTenantHostForRequest: (host) => host },
    "./storefront-experience/server": { getVerifiedExperienceContext: async () => verified },
  });
  const query = {};
  await graphql.graphqlRequest(query, {});
  const key = JSON.parse(keys[0].slice("graphql:sf-v1:".length));
  assert.equal(key.scope, `https://${HOST}`);
  assert.deepEqual(key.experience, { base: "next-current", channel: 1, currency: "MXN", engine: "next", locale: "es", revision: 11 });
  assert.equal(clients[0].extraHeaders["x-tenant-host"], HOST); assert.equal(clients[0].extraHeaders["x-locale"], "es");
  verified = { ...verified, channel: { id: 2, code: "second" } }; await graphql.graphqlRequest(query, {});
  verified = { ...verified, locale: "en" }; await graphql.graphqlRequest(query, {});
  verified = { ...verified, published_revision_id: 12 }; await graphql.graphqlRequest(query, {});
  assert.equal(new Set(keys).size, 4);
  const beforePreview = keys.length;
  incoming.set("x-jectstore-next-preview-query", "fixture-only"); await graphql.graphqlRequest(query, {});
  assert.equal(keys.length, beforePreview, "Draft preview catalog never enters the public data cache");
  incoming.delete("x-jectstore-next-preview-query");
  process.env.STOREFRONT_EXPERIENCES_ENABLED = "false"; await graphql.graphqlRequest(query, {});
  assert.equal(JSON.parse(keys.at(-1).slice("graphql:sf-v1:".length)).experience, undefined, "Feature-off cache identity is unchanged");
});

test("actual product layouts pass authoritative currency unchanged on desktop and mobile", async () => {
  const products = [1, 2, 3].map((id) => ({ id: String(id), sku: `sku${id}`, name: `Product ${id}`, urlKey: `product-${id}`, price: "123.45", type: "simple" }));
  const storefrontPrice = { regular: "123.45", final: "118.25", currencyCode: "COP" };
  products[0].storefrontPrice = storefrontPrice;
  products[2].storefrontPrice = storefrontPrice;
  products[2].type = "configurable";
  const jsx = { jsx: element, jsxs: element, Fragment: "Fragment" };
  const carousel = loadSource("src/components/home/ProductCarousel.tsx", {
    "react/jsx-runtime": jsx, "../../lib/graphql-fetch": { graphqlRequest: async () => ({ products: { data: products } }) },
    "@/graphql/catelog/queries/Product": { GET_PRODUCTS: {} }, "./ThreeItemGrid": { ThreeItemGrid: "ThreeItemGrid" },
    "./ProductCarouselTheme": { __esModule: true, default: "ProductGrid" },
    "@/utils/server/storefront-currency": { getStorefrontCurrencyCode: async () => "COP" },
  }).default;
  for (const layout of ["three-item", "grid"]) {
    const tree = await carousel({ options: { title: "Products", description: "Copy", filters: {} }, currency: "MXN", layout });
    assert.equal(tree.props.currency, "MXN"); assert.equal(tree.props.products[0].price, "123.45");
    assert.deepEqual(tree.props.products[0].storefrontPrice, storefrontPrice);
  }
  assert.equal((await carousel({ options: { filters: {} } })).props.currency, "COP", "Legacy reads the channel instead of assuming USD");
  for (const desktop of [true, false]) {
    const grid = loadSource("src/components/home/ThreeItemGrid.tsx", {
      "react/jsx-runtime": jsx, "@/components/common/StorefrontLink": { __esModule: true, default: "Link" },
      "@/components/theme/ui/grid/Tile": { GridTileImage: "Tile" },
      "@utils/hooks/useMediaQueryHook": { useMediaQuery: () => desktop },
      "@/utils/constants": { getProductImageUrl: () => "/image.svg", NOT_IMAGE: "/fallback.svg" },
    }).ThreeItemGrid;
    const expand = (node) => {
      if (Array.isArray(node)) return node.map(expand);
      if (!node || typeof node !== "object") return node;
      if (typeof node.type === "function") return expand(node.type(node.props));
      return { ...node, props: { ...node.props, children: expand(node.props?.children) } };
    };
    const tiles = nodes(expand(grid({ title: "Products", description: "Copy", products, currency: "MXN" })), "Tile");
    assert.equal(tiles.length, 3);
    assert.deepEqual(tiles.map(({ props: { label } }) => [label.currencyCode, label.amount, label.previousAmount]), [
      ["COP", "118.25", "123.45"],
      ["MXN", "123.45", null],
      ["COP", "118.25", null],
    ]);
  }
});

test("seeded carousels repeat only the products that were actually shown in a preceding section", async () => {
  const products = [1, 2, 3, 4].map(id => ({ id: String(id), sku: `sku-${id}`, urlKey: `p-${id}` }));
  const { default: Carousel, seededCarousel } = loadSource("src/components/home/ProductCarousel.tsx", {
    "@/graphql/catelog/queries/Product": { GET_PRODUCTS: "fixture-products" },
    "@/utils/server/storefront-currency": { getStorefrontCurrencyCode: async () => "USD" },
    "./ThreeItemGrid": { ThreeItemGrid: "three" },
    "./ProductCarouselTheme": { default: "grid", __esModule: true },
    "../../lib/graphql-fetch": { graphqlRequest: async (_query, { input }) => ({
      products: { data: input.some(item => item.key === "featured") ? [products[3]] : products },
    }) },
  });
  const recent = { options: { title: "Nuevos productos", description: "", filters: { new: 1 } }, layout: "three-item" };
  const featured = { options: { title: "Colecciones destacadas", description: "", filters: { featured: 1 } }, layout: "grid" };
  const all = { options: { title: "Todos los Productos", description: "", filters: {} }, layout: "grid" };
  assert.ok([recent, featured, all].every(source => seededCarousel(source.options)));
  assert.equal(seededCarousel({ ...featured.options, description: "Selección de la tienda" }), false);
  assert.deepEqual((await Carousel({ ...featured, excludeFrom: [recent], currency: "USD" })).props.products.map(({ id }) => id), ["4"]);
  assert.equal(await Carousel({ ...all, excludeFrom: [recent, featured], currency: "USD" }), null);
});

test("the product-card title and image link to the same catalogue detail", () => {
  const jsx = { jsx: element, jsxs: element, Fragment: "Fragment" };
  const { ProductCard } = loadSource("src/components/catalog/product/ProductCard.tsx", {
    "react/jsx-runtime": jsx,
    "@/components/common/StorefrontLink": { __esModule: true, default: "Link" },
    "@/components/theme/ui/grid/Grid": { __esModule: true, default: { Item: "GridItem" } },
    "@/components/theme/ui/AddToCartButton": { __esModule: true, default: "AddToCartButton" },
    "@/components/common/NextImage": { NextImage: "Image" },
    "@/components/theme/ui/Price": { Price: "Price" },
  });
  const product = { id: "1", name: "Producto", type: "simple", urlKey: "producto", isSaleable: true };
  const markup = ProductCard({ product, imageUrl: "/image.webp", price: "90", currency: "COP" });
  const [heading] = nodes(markup, "h3");
  const [titleLink] = nodes(heading, "Link");
  const imageLink = nodes(markup, "Link").find(({ props }) => nodes(props.children, "Image").length === 1);
  assert.ok(titleLink);
  assert.ok(imageLink);
  assert.equal(titleLink.props.children, product.name);
  assert.equal(titleLink.props.href, "/product/producto");
  assert.equal(imageLink.props.href, titleLink.props.href);
});

test("carousel preserves catalog salability through both actual product-card CTAs", async () => {
  const products = [true, false, "0", "false", null, undefined].map((isSaleable, index) => ({
    id: String(index + 1), sku: `sku${index}`, name: `Product ${index}`, urlKey: `product-${index}`,
    price: "123.45", type: "simple", isSaleable,
  }));
  const jsx = { jsx: element, jsxs: element, Fragment: "Fragment" };
  const added = []; const warnings = [];
  const addToCart = loadSource("src/components/theme/ui/AddToCartButton.tsx", {
    "react/jsx-runtime": jsx,
    "@components/common/icons/ShoppingCartIcon": { __esModule: true, default: "CartIcon" },
    "@components/common/icons/LoadingDots": { __esModule: true, default: "LoadingDots" },
    "@/components/common/StorefrontLink": { __esModule: true, default: "Link" },
    "@utils/hooks/useAddToCart": { useAddProduct: () => ({ isCartLoading: false, onAddToCart: (value) => added.push(value) }) },
    "@/store/hooks": { useAppSelector: (selector) => selector({ user: { user: null } }) },
    "@utils/hooks/useToast": { useCustomToast: () => ({ showToast: (...args) => warnings.push(args) }) },
  }).default;
  const card = loadSource("src/components/catalog/product/ProductCard.tsx", {
    "react/jsx-runtime": jsx, "@/components/common/StorefrontLink": { __esModule: true, default: "Link" },
    "@/components/theme/ui/grid/Grid": { __esModule: true, default: { Item: "GridItem" } },
    "@/components/theme/ui/AddToCartButton": { __esModule: true, default: addToCart },
    "@/components/common/NextImage": { NextImage: "Image" }, "@/components/theme/ui/Price": { Price: "Price" },
  }).ProductCard;
  const theme = loadSource("src/components/home/ProductCarouselTheme.tsx", {
    "react/jsx-runtime": jsx, "@components/catalog/product/ProductCard": { ProductCard: card },
    "@utils/constants": { getProductImageUrl: () => "/image.svg" },
  }).default;
  const carousel = loadSource("src/components/home/ProductCarousel.tsx", {
    "react/jsx-runtime": jsx, "../../lib/graphql-fetch": { graphqlRequest: async () => ({ products: { data: products } }) },
    "@/graphql/catelog/queries/Product": { GET_PRODUCTS: {} }, "./ThreeItemGrid": { ThreeItemGrid: "ThreeItemGrid" },
    "./ProductCarouselTheme": { __esModule: true, default: theme },
    "@/utils/server/storefront-currency": { getStorefrontCurrencyCode: async () => "COP" },
  }).default;
  const expand = (node) => {
    if (Array.isArray(node)) return node.map(expand);
    if (!node || typeof node !== "object") return node;
    if (typeof node.type === "function") return expand(node.type(node.props));
    return { ...node, props: { ...node.props, children: expand(node.props?.children) } };
  };
  const rendered = await carousel({ options: { title: "Products", filters: {} }, layout: "grid", currency: "COP" });
  assert.deepEqual(rendered.props.products.map((product) => product.isSaleable), [true, false, "0", "false", null, undefined]);
  const cards = nodes(expand(rendered), "GridItem");
  assert.equal(cards.length, products.length);
  for (const [index, product] of products.entries()) {
    const card = cards[index];
    const buttons = nodes(card, "button");
    const explicitlyOutOfStock = [false, "0", "false"].includes(product.isSaleable);
    assert.equal(buttons.length, explicitlyOutOfStock ? 0 : 2);
    assert.equal(nodes(card, "Link")[0].props.href, `/product/${product.urlKey}`);
    for (const button of buttons) {
      assert.equal(button.props["aria-label"], `Agregar ${product.name} al carrito`);
      assert.equal(button.props["aria-disabled"], product.isSaleable !== true);
      button.props.onClick();
    }
  }
  assert.deepEqual(added, [{ productId: "1", quantity: 1, token: undefined }, { productId: "1", quantity: 1, token: undefined }]);
  assert.equal(warnings.length, 4, "Unknown catalog state never dispatches an add-to-cart action");
});

function frameClock() {
  const pending = new Map(); let id = 0;
  return {
    requestAnimationFrame(callback) { pending.set(++id, callback); return id; },
    cancelAnimationFrame(id) { pending.delete(id); },
    flush() { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(callback => callback(0)); },
    get pending() { return pending.size; },
  };
}

test("preview bridge is nonce/source-scoped, blocks mutations only inside the iframe and cleans up", () => {
  const { installNextPreviewBridge } = loadSource("src/lib/storefront-experience/preview-bridge.ts");
  const listeners = new Map(); const notifications = [];
  const frames = frameClock();
  const section = { dataset: { storefrontSectionId: "products-1" }, closest() { return this; } };
  const rootNode = { contains: (node) => node === section };
  const fakeDocument = { getElementById: () => rootNode, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name) };
  const target = { ...frames, document: fakeDocument, location: { href: "https://a.jectstore.test/__storefront-next-preview?_editor_preview=nonce", search: "?_editor_preview=nonce" }, parent: { postMessage: (...args) => notifications.push(args) }, addEventListener() {}, removeEventListener() {} };
  const dispose = installNextPreviewBridge(target, ["products-1"]);
  assert.equal(notifications[0][1], "https://a.jectstore.test");
  assert.equal(notifications[0][0].previewToken, "nonce");
  const stopped = [];
  listeners.get("click")({ target: { closest: () => section }, preventDefault: () => stopped.push("default"), stopPropagation() {}, stopImmediatePropagation() {} });
  frames.flush();
  assert.equal(notifications[1][0].sectionId, "products-1"); assert.equal(stopped.length, 1);
  section.dataset.storefrontSectionId = "unknown";
  listeners.get("click")({ target: { closest: () => section }, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  assert.equal(notifications.length, 2);
  dispose(); assert.equal(listeners.size, 0);
  target.parent = target; installNextPreviewBridge(target, ["products-1"]); assert.equal(listeners.size, 0);
});

test("the preview waits for document fonts before announcing readiness", async () => {
  const { installNextPreviewBridge } = loadSource("src/lib/storefront-experience/preview-bridge.ts");
  let fontReady;
  const notifications = [];
  const listeners = new Map();
  const target = {
    location: { href: "https://store.example.test/__storefront-next-preview?_editor_preview=nonce", search: "?_editor_preview=nonce" },
    parent: { postMessage: (...args) => notifications.push(args) },
    document: {
      fonts: { ready: new Promise(resolve => { fontReady = resolve; }) },
      getElementById: () => ({}),
      addEventListener() {}, removeEventListener() {},
    },
    addEventListener: (event, callback) => listeners.set(event, callback),
    removeEventListener: event => listeners.delete(event),
  };

  const dispose = installNextPreviewBridge(target, []);
  const loaded = listeners.get("load")();
  assert.deepEqual(notifications, []);
  fontReady();
  await loaded;
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0][0].type, "jectstore:storefront-preview-ready");
  assert.equal(notifications[0][0].previewToken, "nonce");
  dispose();
});

test("native preview inspection accepts only its exact parent and nonce and never interprets HTML effects", () => {
  const { installNextPreviewBridge } = loadSource("src/lib/storefront-experience/preview-bridge.ts");
  const events = new Map(); const notifications = []; const rect = { left: 10, top: 20, right: 200, bottom: 100, width: 190, height: 80 };
  const frames = frameClock(); let measured = 0;
  const section = { dataset: { storefrontSectionId: "products-1" }, closest() { return this; }, getBoundingClientRect: () => { measured++; return { width: 0, height: 0 }; }, children: [{ getBoundingClientRect: () => rect }] };
  const rootNode = { contains: node => node === section, querySelectorAll: () => [section] };
  const fakeDocument = { getElementById: () => rootNode, addEventListener: (key, fn) => events.set(key, fn), removeEventListener: key => events.delete(key) };
  const target = { ...frames, document: fakeDocument, location: { href: "https://a.jectstore.test/__storefront-next-preview?_editor_preview=nonce", search: "?_editor_preview=nonce" }, parent: { postMessage: (...args) => notifications.push(args) }, addEventListener: (key, fn) => events.set(key, fn), removeEventListener: key => events.delete(key) };
  const dispose = installNextPreviewBridge(target, ["products-1"]);
  const send = (changes = {}) => events.get('message')({ source: target.parent, origin: 'https://a.jectstore.test', data: { type: 'jectstore:next-inspector', action: 'craftile.editor.select-block', blockId: 'products-1', previewToken: 'nonce' }, ...changes });
  send({ source: {} }); send({ origin: 'null' }); send({ origin: 'https://foreign.test' }); send({ data: { type: 'jectstore:next-inspector', action: 'craftile.editor.select-block', blockId: 'products-1', previewToken: 'wrong' } });
  assert.equal(notifications.length, 1);
  send(); frames.flush(); assert.equal(notifications[1][0].type, 'jectstore:storefront-section-position');
  assert.deepEqual(JSON.parse(JSON.stringify(notifications[1][0].rect)), { x: 10, y: 20, ...rect });
  send({ data: { type: 'jectstore:next-inspector', action: 'updates.effects', html: '<script>untrusted</script>', previewToken: 'nonce' } });
  assert.equal(notifications.length, 2);
  const before = measured;
  for (let i = 0; i < 50; i++) { events.get('scroll')(); events.get('resize')(); events.get('pointerover')({ target: { closest: () => section } }); }
  assert.equal(notifications.length, 2); assert.equal(frames.pending, 1);
  frames.flush(); assert.equal(notifications.length, 4); assert.equal(measured, before + 1, 'One layout read per section per frame');
  events.get('pointerover')({ target: { closest: () => section } });
  assert.equal(frames.pending, 0, 'Repeated descendants in the same section do not emit or measure');
  events.get('scroll')(); assert.equal(frames.pending, 1);
  dispose(); assert.equal(events.size, 0); assert.equal(frames.pending, 0);
  frames.flush(); assert.equal(notifications.length, 4);
});

test("staging checkout override accepts only one registered style of QA hostname", (t) => {
  const central = process.env.NEXT_PUBLIC_LANDLORD_HOST;
  const selected = process.env.STOREFRONT_STAGING_QA_NEXT_HOST;
  t.after(() => {
    if (central === undefined) delete process.env.NEXT_PUBLIC_LANDLORD_HOST;
    else process.env.NEXT_PUBLIC_LANDLORD_HOST = central;
    if (selected === undefined) delete process.env.STOREFRONT_STAGING_QA_NEXT_HOST;
    else process.env.STOREFRONT_STAGING_QA_NEXT_HOST = selected;
  });
  const qa = "qa-synthetic-fixture.staging.jectstore.com";
  process.env.NEXT_PUBLIC_LANDLORD_HOST = "staging.jectstore.com";
  process.env.STOREFRONT_STAGING_QA_NEXT_HOST = qa;
  assert.equal(runtime.usesNextCheckoutForStagingQa(qa), true);
  assert.equal(runtime.usesNextCheckoutForStagingQa("qa-other-fixture.staging.jectstore.com"), false);
  process.env.STOREFRONT_STAGING_QA_NEXT_HOST = "shop.example.test";
  assert.equal(runtime.usesNextCheckoutForStagingQa("shop.example.test"), false);
  process.env.NEXT_PUBLIC_LANDLORD_HOST = "app.example.test";
  process.env.STOREFRONT_STAGING_QA_NEXT_HOST = qa;
  assert.equal(runtime.usesNextCheckoutForStagingQa(qa), false);
});

test("Storefront sign-in only returns to an approved account route", () => {
  const { accountLoginDestination, CUSTOMER_PROFILE_PATH, ORDER_LIST_PATH, ORDER_LINK_PATH, storefrontCustomerLinksEnabled } = loadSource("src/utils/customer-links");
  for (const path of [CUSTOMER_PROFILE_PATH, ORDER_LIST_PATH, `${ORDER_LIST_PATH}?page=2`, `${ORDER_LINK_PATH}/1043`]) {
    assert.equal(accountLoginDestination(path), path);
  }
  for (const value of [
    null, "//outside.example/path", "/\\outside.example", `${ORDER_LINK_PATH}/../../checkout`,
    `${ORDER_LINK_PATH}/1?token=redacted`, `${ORDER_LINK_PATH}/2147483648`, `${ORDER_LINK_PATH}/0`,
    `${ORDER_LIST_PATH}?page=0`, `${ORDER_LIST_PATH}?page=2&returnTo=//outside.example`,
    `${CUSTOMER_PROFILE_PATH}/edit`,
  ]) assert.equal(accountLoginDestination(value), "/");
  assert.equal(typeof storefrontCustomerLinksEnabled(), "boolean");
});

test("Clásica account reads use the approved document and the current buyer's token", async () => {
  const calls = [];
  const { readCustomerAccount, readCustomerOrders } = loadSource("src/utils/server/customer-account", {
    "@/utils/auth": {},
    "@/utils/bagisto": { bagistoFetchNoSession: async (request) => {
      calls.push(request);
      return { body: { data: {
        accountInfo: { firstName: "QA", lastName: "Compradora" },
        readStorefrontCustomerOrders: { total: 11, currentPage: 2, lastPage: 2, orders: [] },
      } } };
    } },
  });
  assert.equal((await readCustomerAccount("test-buyer")).firstName, "QA");
  assert.equal((await readCustomerOrders(2, "test-buyer")).currentPage, 2);
  const { print, parse } = require("graphql");
  const [profile, orders] = calls.map((call) => ({ ...call, query: print(parse(call.query)) }));
  assert.match(profile.query, /query ReadStorefrontCustomerAccount\s*{\s*accountInfo\s*{\s*firstName\s*lastName\s*email\s*phone/);
  assert.match(orders.query, /query ReadStorefrontCustomerOrders\(\$page: Int!\)\s*{\s*readStorefrontCustomerOrders\(page: \$page\)\s*{\s*total\s*currentPage\s*lastPage\s*orders\s*{\s*id\s*number\s*createdAt\s*stage\s*total\s*currencyCode\s*items\s*{\s*name\s*quantity/);
  assert.deepEqual(orders.variables, { page: 2 });
  assert.deepEqual(calls.map(({ headers, cache }) => [headers.Authorization, cache]), Array(2).fill(["Bearer test-buyer", "no-store"]));
});

test("Clásica sends an active Next session back to sign-in when its Laravel token expires", async (t) => {
  env(t, { STOREFRONT_CUSTOMER_LINKS_ENABLED: "true" });
  const { StorefrontSessionExpired } = loadSource("src/utils/server/storefront-http-error.ts");
  const redirects = { redirect: (destination) => { throw new Error(destination); } };
  let accessToken = "opaque-customer-token";
  let failures = true;
  let calls = 0;
  const customerAccount = loadSource("src/utils/server/customer-account.ts", {
    "@/utils/auth": { createTenantAuthOptions: () => ({}) },
    "next-auth": { getServerSession: async () => ({ user: { accessToken } }) },
    "next/headers": { headers: async () => new Headers({ host: HOST }) },
    "next/navigation": redirects,
    "./storefront-http-error": { StorefrontSessionExpired },
    "@/utils/bagisto": {
      bagistoFetchNoSession: async ({ recognizeSessionExpiry }) => {
        assert.equal(recognizeSessionExpiry, true);
        calls++;
        throw failures ? new StorefrontSessionExpired() : new Error("Temporary backend failure");
      },
    },
    "./storefront-read-log": { logStorefrontReadFailure() {} },
  });
  const mocks = {
    "next/navigation": redirects,
    "@/utils/server/customer-account": customerAccount,
    "@/utils/server/storefront-seo": { getStorefrontSeoPayload: async () => null },
    "@/components/customer/account/AccountClearance": () => null,
    "@/components/customer/account/AccountError": () => null,
    "@/components/customer/account/AccountLoading": { ProfileLoading: () => null, OrdersLoading: () => null },
    "@/components/customer/account/CustomerProfile": () => null,
    "@/components/customer/account/CustomerOrders": { CustomerOrders: () => null },
  };
  const profile = loadSource("src/app/(public)/customer/account/profile/page.tsx", mocks).default;
  const orders = loadSource("src/app/(public)/customer/account/orders/page.tsx", mocks).default;
  const orderPage = () => orders({ searchParams: Promise.resolve({ page: "3" }) });
  const renderRead = async (renderPage) => {
    const children = (await renderPage()).props.children;
    const read = Array.isArray(children) ? children[0] : children;
    return read.type(read.props);
  };
  await assert.rejects(renderRead(profile), { message: "/customer/login?returnTo=%2Fcustomer%2Faccount%2Fprofile&sessionExpired=1" });
  await assert.rejects(renderRead(orderPage), { message: "/customer/login?returnTo=%2Fcustomer%2Faccount%2Forders%3Fpage%3D3&sessionExpired=1" });

  const before = calls;
  const expiredClaims = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 })).toString("base64url");
  accessToken = `fixture.${expiredClaims}.fixture`;
  await assert.rejects(renderRead(orderPage), { message: "/customer/login?returnTo=%2Fcustomer%2Faccount%2Forders%3Fpage%3D3&sessionExpired=1" });
  assert.equal(calls, before, "do not send a Laravel token already past its expiry");

  accessToken = "opaque-customer-token";
  failures = false;
  assert.equal((await renderRead(orderPage)).type, mocks["@/components/customer/account/AccountError"]);
});

test("Clásica renders reauthentication without redirecting the active Next session in a loop", async (t) => {
  env(t, { STOREFRONT_CUSTOMER_LINKS_ENABLED: "true", STOREFRONT_EXPERIENCES_ENABLED: "false", NEXTAUTH_SECRET: KEY });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", { "next-auth/jwt": { getToken: async () => ({ accessToken: "expired" }) } });
  const request = (search) => proxy(new NextRequest(`https://${HOST}/customer/login?${search}`, { headers: { host: HOST } }));
  const params = new URLSearchParams({ returnTo: "/customer/account/orders?page=3", sessionExpired: "1" });
  assert.equal((await request(params)).headers.get("location"), null);
  assert.equal((await request(new URLSearchParams({ returnTo: "/customer/account/profile" }))).headers.get("location"), `https://${HOST}/customer/account/profile`);
  assert.equal((await request(new URLSearchParams({ returnTo: "//outside.example/", sessionExpired: "1" }))).headers.get("location"), `https://${HOST}/`);
  process.env.STOREFRONT_CUSTOMER_LINKS_ENABLED = "false";
  assert.equal((await request(params)).headers.get("location"), `https://${HOST}/`);
});

test("Clásica renders actual account data and hides missing values and reference examples", () => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { formatStorefrontPrice } = loadSource("src/utils/storefront-money");
  const mocks = {
    "../order/OrderDetails.module.css": { order: "order" },
    "./OrderDetails.module.css": { order: "order" },
    "@/components/common/StorefrontLink": { default: ({ children, href, className }) => createElement("a", { href, className }, children), __esModule: true },
    "@/components/catalog/Pagination": { default: ({ currentPage, lastPage }) => createElement("nav", null, `${currentPage + 1}/${lastPage}`), __esModule: true },
    "@/components/theme/ui/Price": { Price: ({ amount, currencyCode, className }) => createElement("p", { className }, formatStorefrontPrice(amount, currencyCode, "es-CO")) },
    "@/components/theme/ui/grid/Tile": {},
    "@/utils/constants": {},
    "@/utils/auth": {},
    "@/utils/bagisto": {},
    "./actions": {},
    "next/navigation": { useRouter: () => ({}) },
  };
  const { default: Profile } = loadSource("src/components/customer/account/CustomerProfile", mocks);
  const { CustomerOrders } = loadSource("src/components/customer/account/CustomerOrders", mocks);
  const { default: AccountError } = loadSource("src/components/customer/account/AccountError", mocks);
  const { OrdersLoading, ProfileLoading } = loadSource("src/components/customer/account/AccountLoading", mocks);
  const order = {
    id: 18, number: "QA18", stage: "ENVIADO", createdAt: "2026-12-14T23:10:00-05:00", total: "54500", currencyCode: "COP",
    items: [{ name: "QA Primero", quantity: 2 }, { name: "QA Segundo", quantity: 1 }, { name: "QA Tercero" }, { name: " " }],
  };
  const data = { orders: [order, { id: 19, number: "QA19" }], total: 12, currentPage: 2, lastPage: 2 };
  const profile = renderToStaticMarkup(createElement(Profile, {
    account: { firstName: "QA", lastName: "Compradora" },
    sessionEmail: "buyer@example.test", storeName: "QA Café", recentOrders: data,
  }));
  assert.match(profile, /Hola, QA\. Estos son tus datos en QA Café\./);
  assert.match(profile, /QA Compradora/);
  assert.match(profile, /buyer@example\.test/);
  assert.match(profile, /Cambiar contraseña/);
  assert.match(profile, /12 pedidos en total/);
  assert.doesNotMatch(profile, /Teléfono|QA Primero/);

  const orders = renderToStaticMarkup(createElement(CustomerOrders, { data, storeName: "QA Café" }));
  assert.match(orders, /href="\/customer\/account\/orders\/view\/18"/);
  assert.match(orders, /Pedido #QA18/);
  assert.match(orders, /14 de diciembre de 2026/);
  assert.match(orders, /QA Primero \(2\), QA Segundo y 1 producto más/);
  assert.match(orders, /Enviado/);
  assert.match(orders, /54\.500/);
  assert.match(orders, /<nav>2\/2<\/nav>/);
  assert.doesNotMatch(orders, /QA Tercero|NaN|undefined/);
  const empty = renderToStaticMarkup(createElement(CustomerOrders, {
    data: { orders: [], total: 0, currentPage: 1, lastPage: 1 },
  }));
  assert.match(empty, /Todavía no tienes pedidos\./);
  assert.doesNotMatch(empty, /Aquí verás cada compra|<nav/);

  const states = [createElement(AccountError), createElement(AccountError, { profile: true }),
    createElement(OrdersLoading), createElement(ProfileLoading), createElement(Profile, { account: {}, recentOrders: null })];
  const examples = /Camila|María Fernanda|Torres|Restrepo Villegas|ejemplo\.com|cafeteriaslosandes\.com\.co|300 555 0144|Tienda Demo|Pedido #(?:104[234]|997|952|903|861|812|770|724)\b|Café (?:Huila|Nariño)|Taza esmaltada|Finca La Esperanza|Prensa francesa|Molino manual|19 de noviembre de 2026|23 pedidos|117\.000|Revisión ·/;
  for (const html of [profile, orders, empty, ...states.map((view) => renderToStaticMarkup(view))]) {
    assert.doesNotMatch(html, examples);
  }
  for (const filename of ["AccountLayout", "AccountError", "AccountLoading", "ChangePassword", "CustomerProfile", "CustomerOrders"]) {
    assert.doesNotMatch(readFileSync(resolve(root, `src/components/customer/account/${filename}.tsx`), "utf8"), examples);
  }
});

test("Storefront email links keep guest and customer order operations distinct", async () => {
  const calls = [];
  const api = loadSource("src/utils/server/customer-links", {
    "@/utils/bagisto": {
      bagistoFetchNoSession: async (call) => {
        calls.push(call);
        const field = call.operationName[0].toLowerCase() + call.operationName.slice(1);
        return { body: { data: { [field]: null } } };
      },
    },
  });
  await api.readGuestOrder(1043, "QA signed reference");
  await api.readCustomerOrder(1043, "QA buyer session");
  const [guest, customer] = calls;
  assert.equal(guest.operationName, "ReadStorefrontGuestOrder");
  assert.deepEqual(Object.keys(guest.variables).sort(), ["id", "token"]);
  assert.match(guest.query, /shippingAddress \{ address city \}/);
  assert.equal(guest.headers, undefined);
  assert.equal(customer.operationName, "ReadStorefrontCustomerOrder");
  assert.deepEqual(customer.variables, { id: 1043 });
  assert.match(customer.query, /shippingAddress \{ firstName lastName address city state \}/);
  assert.equal(customer.headers.Authorization, "Bearer QA buyer session");
  assert.ok(calls.every((call) => call.cache === "no-store"));
});

test("Storefront email links discard private address fields for signed orders and hide absent fulfillment data", () => {
  const { presentOrder } = loadSource("src/components/customer/order/order-presentation");
  const order = {
    number: "1043",
    stage: "EN_REPARTO",
    deliveredAt: null,
    customerFirstName: null,
    currencyCode: "COP",
    subtotal: "119000",
    shippingAmount: "0",
    total: "119000",
    paymentMethod: "cashondelivery",
    paymentStatus: "POR_COBRAR",
    shipments: [{ shippedAt: "2026-11-20T12:15:00-05:00", outForDeliveryAt: null, trackingUrl: "http://example.test" }],
    shippingAddress: { firstName: "QA", lastName: "QA apellido", address: "QA dirección", city: "Medellín", state: "Antioquia" },
    items: [],
  };
  const guest = presentOrder(order, true);
  assert.equal(guest.address, "QA dirección, Medellín");
  assert.equal(guest.title, "Tu pedido va en camino");
  assert.equal(guest.shipments[0].outForDelivery, undefined);
  assert.equal(guest.shipments[0].trackingUrl, undefined);
  assert.equal(guest.paymentStatus, "Pagas al recibir");
  const customer = presentOrder(order, false);
  assert.equal(customer.address, "QA QA apellido, QA dirección, Medellín, Antioquia");
});

test("Storefront email links bind a password form to the proof it was rendered for", () => {
  const { passwordLinkBinding } = loadSource("src/utils/server/customer-links", { "@/utils/bagisto": {} });
  const proof = { token: "QA first activation reference", email: "qa@example.test" };
  assert.equal(passwordLinkBinding(proof), passwordLinkBinding({ ...proof }));
  assert.notEqual(passwordLinkBinding(proof), passwordLinkBinding({ ...proof, email: "qa-other@example.test" }));
  assert.notEqual(passwordLinkBinding(proof), passwordLinkBinding({ ...proof, token: "QA second activation reference" }));
});

test("Storefront email links scrub signed order URLs and preserve the upstream limit", async (t) => {
  env(t, { STOREFRONT_CUSTOMER_LINKS_ENABLED: "true" });
  const { NextRequest } = require("next/server");
  const httpErrors = loadSource("src/utils/server/storefront-http-error");
  const { prepareCustomerLink } = loadSource("src/utils/server/customer-link-proxy", {
    "./customer-links": {
      readGuestOrder: async () => { throw new httpErrors.StorefrontRateLimited("37"); },
    },
    "@/utils/server/storefront-http-error": httpErrors,
  });
  const path = "/customer/account/orders/view/1043";
  const opening = await prepareCustomerLink(
    new NextRequest(`https://tenant.test${path}?token=qa-proof`), "tenant.test", new Headers(),
  );
  assert.equal(new URL(opening.headers.get("location")).search, "");
  assert.match(opening.headers.get("set-cookie"), /Path=\/customer\/account\/orders\/view\/1043; Secure; HttpOnly; SameSite=lax/i);
  assert.equal(opening.headers.get("referrer-policy"), "no-referrer");

  const limited = await prepareCustomerLink(
    new NextRequest(`https://tenant.test${path}`, { headers: { cookie: "storefront_order_link=qa-proof" } }),
    "tenant.test", new Headers(),
  );
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "37");
  assert.equal(limited.headers.get("cache-control"), "private, no-store");
});

test("Clásica sends legacy customer links and their native forms to Laravel while the new views are off", async (t) => {
  const origin = await startHttpFixture(t, (_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(experience()));
  });
  env(t, {
    STOREFRONT_RUNTIME_SIGNING_KEY: KEY,
    STOREFRONT_BACKEND_ORIGIN: origin,
    STOREFRONT_NATIVE_ORIGIN: origin,
    STOREFRONT_EXPERIENCES_ENABLED: "true",
    STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
    STOREFRONT_CUSTOMER_LINKS_ENABLED: "false",
    NEXTAUTH_SECRET: "",
  });
  const { NextRequest } = require("next/server");
  const { proxy } = loadSource("src/proxy.ts", {
    "@/lib/storefront-experience/runtime": runtime,
    "@/utils/server/customer-link-proxy": { prepareCustomerLink: async () => undefined },
  });
  const request = (path, method = "GET") => proxy(new NextRequest(`https://${HOST}${path}`, {
    method,
    headers: { host: HOST, "x-jectstore-native-host": "other.example.test" },
  }));

  for (const [path, method] of [
    ["/customer/reset-password/qa-fixture?email=qa%40example.test", "GET"],
    ["/customer/reset-password/qa-fixture", "HEAD"],
    ["/customer/reset-password", "POST"],
    ["/customer/forgot-password?enlace=vencido", "GET"],
    ["/customer/forgot-password", "POST"],
    ["/customer/account", "GET"],
    ["/customer/account/profile", "GET"],
    ["/customer/account/orders?page=2", "GET"],
    ["/customer/account/orders/view/137", "GET"],
  ]) {
    const response = await request(path, method);
    assert.equal(response.headers.get("x-middleware-rewrite"), origin + path);
    assert.equal(response.headers.get("x-middleware-request-x-jectstore-native-host"), HOST);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }

  for (const [path, method] of [
    ["/customer/login", "GET"],
    ["/customer/register", "GET"],
    ["/customer/forget-password", "GET"],
    ["/customer/reset-password/save", "POST"],
    ["/customer/account/orders/view/137", "POST"],
  ]) {
    assert.equal((await request(path, method)).headers.get("x-middleware-rewrite"), null);
  }

  process.env.STOREFRONT_CUSTOMER_LINKS_ENABLED = "true";
  for (const path of [
    "/customer/reset-password/qa-fixture", "/customer/account/orders/view/137",
    "/customer/account", "/customer/account/profile", "/customer/account/orders?page=2",
  ]) {
    assert.equal((await request(path)).headers.get("x-middleware-rewrite"), null);
  }
  const forwardedAuthority = async (method, action = {}) => {
    const response = await proxy(new NextRequest(`http://${HOST}:3745/customer/account/profile`, {
      method,
      headers: { host: `${HOST}:3745`, origin: `http://${HOST}:3745`, "x-forwarded-host": "other.example.test", ...action },
    }));
    return response.headers.get("x-middleware-request-x-forwarded-host");
  };
  assert.equal(await forwardedAuthority("GET"), HOST);
  assert.equal(await forwardedAuthority("POST"), HOST);
  assert.equal(await forwardedAuthority("POST", { "next-action": "fixture-action" }), `${HOST}:3745`);
  process.env.STOREFRONT_CUSTOMER_LINKS_ENABLED = "false";
  assert.equal(await forwardedAuthority("POST", { "next-action": "fixture-action" }), HOST);
});
