import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { startHttpFixture } from "./fixtures/http-loopback.mjs";

const root = path.resolve(import.meta.dirname, "../..");
function load(relative, dependencies = {}, globals = {}) {
  const text = readFileSync(path.join(root, relative), "utf8");
  const result = ts.transpileModule(text, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  }, reportDiagnostics: true });
  assert.equal(result.diagnostics?.length ?? 0, 0);
  const loaded = { exports: {} };
  vm.runInNewContext(result.outputText, { module: loaded, exports: loaded.exports,
    URLSearchParams, ...globals,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  }, { filename: relative, timeout: 1000 });
  return loaded.exports;
}
const copy = load("src/utils/storefront-copy.ts");
const money = load("src/utils/storefront-money.ts");
const whatsapp = load("src/utils/whatsapp.ts", {}, { URL });
const props = {
  product: { id: "1", name: "Synthetic product", type: "simple", price: "27000" },
  slug: "synthetic-product", reviews: [], totalReview: 0,
  productSwatchReview: null, whatsappProductUrl: null, allowsCheckout: true,
};
const interop = value => ({ __esModule: true, default: value });
const empty = () => null;
const clientDependencies = {
  react: React, "react/jsx-runtime": jsx,
  "@/components/theme/ui/Price": { Price: ({ amount, currencyCode, className }) =>
    React.createElement("p", { "data-amount": amount, "data-currency": currencyCode, className }) },
  "@/components/common/Rating": { Rating: empty },
  "@/components/cart/AddToCart": { AddToCart: empty },
  "./VariantSelector": { VariantSelector: empty },
  "./ProductMoreDetail": { ProductMoreDetails: empty },
  "@utils/hooks/useVariantInfo": { getVariantInfo: () => ({ variantAttributes: [], possibleOptions: {} }) },
  "next/navigation": { useSearchParams: () => new URLSearchParams() },
  "@components/theme/search/Prose": interop(empty),
  "@utils/helper": {
    safeCurrencyCode: () => "COP",
    safeParse: value => value, extractNumericId: value => Number(value),
  },
  "next/link": interop(({ children, ...attributes }) => React.createElement("a", attributes, children)),
  "@/components/common/StorefrontLink": interop(({ children, ...attributes }) => React.createElement("a", attributes, children)),
  "@/components/cod/CodQuickCheckout": interop(empty),
  "@/utils/storefront-copy": copy,
  "@/utils/storefront-money": money,
  "@/utils/product-commerce": {
    resolveProductPurchaseState: () => ({ isSaleable: true, showWhatsAppCta: false, statusLabel: "Disponible" }),
    SOLD_OUT_WHATSAPP_HELPER: "Synthetic fixture",
  },
};
const productInfoDependencies = {
  "@/utils/whatsapp": whatsapp,
  "@/utils/server/storefront-currency": { getStorefrontMoneyLocale: async () => "es-CO" },
  "@/utils/storefront-money": money,
  "@utils/helper": clientDependencies["@utils/helper"],
};

const loadAddToCart = (hydrated, pending = false) => load("src/components/cart/AddToCart.tsx", {
  react: { ...React, useSyncExternalStore: (_subscribe, client, server) => hydrated ? client() : server() },
  "react/jsx-runtime": jsx,
  "@heroicons/react/24/outline": { MinusIcon: empty, PlusIcon: empty },
  clsx: interop(() => ""),
  "next/navigation": { useSearchParams: () => new URLSearchParams() },
  "react-hook-form": {
    useForm: () => ({
      control: {},
      register: () => ({}),
      handleSubmit: handler => handler,
      setValue: () => {},
    }),
    useWatch: () => 1,
  },
  "@utils/hooks/useAddToCart": { useAddProduct: () => ({ isCartLoading: pending }) },
  "@components/common/icons/LoadingDots": interop(empty),
  "@utils/hooks/useVariantInfo": { getVariantInfo: () => ({}) },
  "@utils/helper": { safeParse: value => value },
});

test("the incumbent browser detector demonstrates why a Node navigator cannot choose SSR copy", () => {
  const server = load("src/utils/storefront-copy.ts", {}, { navigator: { language: "en-US" } });
  const browser = load("src/utils/storefront-copy.ts", {}, { navigator: { language: "en-US" }, document: { documentElement: { lang: "es" } } });
  assert.equal(server.getStorefrontCopy("homeBreadcrumb", server.detectClientLocaleRoot()), "Home");
  assert.equal(browser.getStorefrontCopy("homeBreadcrumb", browser.detectClientLocaleRoot()), "Inicio");
});

for (const [localeCode, expected] of [["es", "Inicio"], ["es-MX", "Inicio"], ["en-US", "Home"], [null, "Inicio"]]) {
  test(`real product component uses the same request locale for SSR and hydration: ${localeCode}`, () => {
    const serverComponent = load("src/components/catalog/product/ProductDescription.tsx", clientDependencies,
      { navigator: { language: "en-US" } }).ProductDescription;
    const clientComponent = load("src/components/catalog/product/ProductDescription.tsx", clientDependencies,
      { navigator: { language: "pt-BR" }, document: { documentElement: { lang: "fr" } } }).ProductDescription;
    const server = renderToStaticMarkup(React.createElement(serverComponent, { ...props, localeCode }));
    const hydration = renderToStaticMarkup(React.createElement(clientComponent, { ...props, localeCode }));
    assert.equal(server, hydration);
    assert.ok(server.includes(`>${expected}</a>`));
    assert.equal((server.match(/<h1\b/g) || []).length, 1);
  });
}

test("the detail's prevailing price and previous price come from the storefront quote", () => {
  const { ProductDescription } = load("src/components/catalog/product/ProductDescription.tsx", clientDependencies);
  const storefrontPrice = { regular: "50000.00", final: "39000.00", currencyCode: "COP" };
  const render = (quote) => renderToStaticMarkup(React.createElement(ProductDescription, {
    ...props, localeCode: "es", product: { ...props.product, specialPrice: "20000.00", storefrontPrice: quote },
  }));
  const onSale = render(storefrontPrice);
  assert.match(onSale, /<p data-amount="39000.00" data-currency="COP" class="font-outfit text-xl md:text-2xl font-semibold">/);
  assert.match(onSale, /<del [^>]+><p data-amount="50000.00" data-currency="COP">/);
  assert.doesNotMatch(onSale, /data-amount="20000.00"/);
  const regularPrice = render({ ...storefrontPrice, final: storefrontPrice.regular });
  assert.doesNotMatch(regularPrice, /<del\b|data-amount="20000.00"/);
  assert.match(regularPrice, /data-amount="50000.00"/);
});

test("the exact variant price replaces the configurable starting price", () => {
  const variantHelper = load("src/utils/hooks/useVariantInfo.ts", { "../helper": { safeParse: JSON.parse } });
  const productCommerce = load("src/utils/product-commerce.ts");
  const product = {
    ...props.product, type: "configurable",
    storefrontPrice: { regular: "50000.00", final: "39000.00", currencyCode: "COP" },
    variants: [
      { id: "15", isSaleable: true, storefrontPrice: { regular: "50000.00", final: "39000.00", currencyCode: "COP" } },
      { id: "16", isSaleable: true, storefrontPrice: { regular: "70000.00", final: "62000.00", currencyCode: "COP" } },
    ],
  };
  const productSwatchReview = {
    superAttributes: [{ code: "size", options: [{ id: 1 }, { id: 2 }] }],
    combinations: JSON.stringify({ 15: { size: 1 }, 16: { size: 2 } }),
  };
  const render = (value = "") => {
    const { ProductDescription } = load("src/components/catalog/product/ProductDescription.tsx", {
      ...clientDependencies,
      "@utils/hooks/useVariantInfo": variantHelper,
      "@utils/helper": { ...clientDependencies["@utils/helper"], safeParse: JSON.parse },
      "@/utils/product-commerce": productCommerce,
      "next/navigation": { useSearchParams: () => new URLSearchParams(value) },
    });
    return renderToStaticMarkup(React.createElement(ProductDescription, { ...props, product, productSwatchReview, localeCode: "es" }));
  };
  const starting = render();
  assert.match(starting, />Desde<\/p>/);
  assert.match(starting, /data-amount="39000.00"/);
  assert.doesNotMatch(starting, /<del\b/);
  assert.match(render("size=1"), /<del [^>]+><p data-amount="50000.00"/);
  const selected = render("size=2");
  assert.doesNotMatch(selected, />Desde<\/p>|data-amount="39000.00"/);
  assert.match(selected, /data-amount="62000.00"/);
  assert.match(selected, /<del [^>]+><p data-amount="70000.00"/);
});

test("the real server boundary passes the existing request locale, with the same fallback as the root layout", async () => {
  for (const value of ["es", "en-CA", undefined]) {
    const calls = [];
    const product = load("src/components/catalog/product/ProductInfo.tsx", {
      ...productInfoDependencies,
      "react/jsx-runtime": jsx,
      "./ProductDescription": { ProductDescription: empty },
      "@/utils/hooks/getProductSwatchAndReview": { getProductWithSwatchAndReview: async slug => { calls.push(slug); return null; } },
      "@/utils/server/tenant-whatsapp": { getTenantWhatsAppConfig: async () => null },
      "@/utils/server/storefront-locale": { getStorefrontLocaleCode: async () => value },
      "@/utils/server/request-base-url": { getRequestBaseUrl: async () => null },
    }).default;
    const element = await product(props);
    assert.equal(element.props.localeCode, value || "es");
    assert.equal(element.props.product, props.product);
    assert.equal(element.props.reviews, props.reviews);
    assert.equal(element.props.totalReview, props.totalReview);
    assert.equal(element.props.whatsappProductUrl, null);
    assert.equal(element.props.allowsCheckout, true);
    assert.deepEqual(calls, [props.slug]);
  }
});

test("the product WhatsApp link has the tenant's absolute URL in SSR and hydration", async () => {
  const productDescription = "src/components/catalog/product/ProductDescription.tsx";
  const dependencies = {
    ...clientDependencies,
    "@/utils/whatsapp": whatsapp,
    "@/components/cart/AddToCart": { AddToCart: ({ whatsappUrl }) => React.createElement("a", { href: whatsappUrl }, "WhatsApp") },
  };
  const server = load(productDescription, dependencies).ProductDescription;
  const browser = load(productDescription, dependencies, {
    window: { location: { origin: "https://different.example.test" } },
  }).ProductDescription;
  const tenantWhatsApp = { enabled: true, allowsCheckout: false, waBaseUrl: "https://wa.me/12025550186" };
  const slug = "tazas/cafe";

  for (const host of ["qa-cafe.staging.jectstore.com", "custom.example.test"]) {
    const requestBase = load("src/utils/server/request-base-url.ts", {
      "server-only": {},
      "next/headers": { headers: async () => new Headers({ host, "x-forwarded-host": host, "x-forwarded-proto": "https" }) },
    });
    const product = load("src/components/catalog/product/ProductInfo.tsx", {
      ...productInfoDependencies,
      "react/jsx-runtime": jsx,
      "./ProductDescription": { ProductDescription: server },
      "@/utils/hooks/getProductSwatchAndReview": { getProductWithSwatchAndReview: async () => null },
      "@/utils/server/tenant-whatsapp": { getTenantWhatsAppConfig: async () => tenantWhatsApp },
      "@/utils/server/storefront-locale": { getStorefrontLocaleCode: async () => "es" },
      "@/utils/server/request-base-url": requestBase,
    }).default;
    const element = await product({ ...props, slug });
    const html = renderToStaticMarkup(element);
    const hydrated = renderToStaticMarkup(React.createElement(browser, element.props));
    assert.equal(html, hydrated);

    const href = html.match(/href="(https:\/\/wa\.me\/[^"]+)"/)?.[1];
    assert.ok(href);
    assert.equal(new URL(href).searchParams.get("text"),
      `Hola, estoy interesado en: Synthetic product. Link: https://${host}/product/${slug}`);
    assert.equal(element.props.allowsCheckout, false);
  }
});

test("Clásica renders the tenant's WhatsApp copy for product inquiry and purchase", async (t) => {
  const config = {
    enabled: true,
    wa_base_url: "https://wa.me/12025550186?text=Saludo+general",
    labels: { inquiry: "Predeterminado de Laravel", purchase: "Predeterminado de Laravel" },
    product_buttons: {
      store_name: "Tienda Café",
      inquiry: { label: "Preguntar por la talla", message: "Hola {STORE_NAME}, ¿tienen {product_name}? 🧵\nSKU: {product_sku}\nPrecio: {PRODUCT_PRICE}\n{product_url}" },
      purchase: { label: "Encargar por WhatsApp", message: "Quiero comprar {PRODUCT_NAME}.\nSKU: {PRODUCT_SKU}\n{PRODUCT_URL}" },
    },
  };
  const origin = await startHttpFixture(t, (req, res) => {
    const { pathname, searchParams } = new URL(req.url, "http://fixture.test");
    assert.equal(pathname, "/api/storefront/whatsapp-config");
    const host = searchParams.get("host");
    const payload = { ...config, allows_checkout: host !== "purchase.example.test" };
    if (host === "unconfigured.example.test") payload.product_buttons = null;
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
  });
  const { ProductDescription } = load("src/components/catalog/product/ProductDescription.tsx", {
    ...clientDependencies,
    "@/components/cart/AddToCart": loadAddToCart(true),
    "@/utils/product-commerce": load("src/utils/product-commerce.ts"),
  });
  const render = async (host, product) => {
    const whatsappConfig = load("src/utils/server/tenant-whatsapp.ts", {
      react: { cache: fn => fn },
      "next/headers": { headers: async () => new Headers({ host }) },
      "../storefront-cache-scope": { storefrontCacheTags: async () => [] },
    }, {
      process: { env: { NEXT_PUBLIC_LANDLORD_HOST: "landlord.example.test" } },
      fetch: (url, options) => {
        const { hostname, pathname, search } = new URL(url);
        assert.equal(hostname, "landlord.example.test");
        return fetch(`${origin}${pathname}${search}`, options);
      },
    });
    const ProductInfo = load("src/components/catalog/product/ProductInfo.tsx", {
      ...productInfoDependencies,
      "react/jsx-runtime": jsx,
      "./ProductDescription": { ProductDescription },
      "@/utils/hooks/getProductSwatchAndReview": { getProductWithSwatchAndReview: async () => ({ type: "simple" }) },
      "@/utils/server/tenant-whatsapp": whatsappConfig,
      "@/utils/server/storefront-locale": { getStorefrontLocaleCode: async () => "es" },
      "@/utils/server/request-base-url": { getRequestBaseUrl: async () => `https://${host}` },
    }).default;
    const html = renderToStaticMarkup(await ProductInfo({ ...props, product }));
    const link = html.match(/<a href="(https:\/\/wa\.me\/[^"\s]+)"[^>]*aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/);
    assert.ok(link);
    assert.equal(link[2], link[3]);
    return { label: link[2], url: new URL(link[1]) };
  };

  const product = {
    ...props.product, name: "Camisa Café", sku: "CAF-01",
    storefrontPrice: { regular: "32000", final: "27000", currencyCode: "COP" },
  };
  const inquiry = await render("inquiry.example.test", product);
  assert.equal(inquiry.label, "Preguntar por la talla");
  assert.equal(inquiry.url.searchParams.get("text"),
    `Hola Tienda Café, ¿tienen Camisa Café? 🧵\nSKU: CAF-01\nPrecio: ${money.formatStorefrontPrice("27000", "COP", "es-CO")}\nhttps://inquiry.example.test/product/${props.slug}`);

  const purchase = await render("purchase.example.test", { ...product, sku: undefined });
  assert.equal(purchase.label, "Encargar por WhatsApp");
  assert.equal(purchase.url.searchParams.get("text"),
    `Quiero comprar Camisa Café.\n\nhttps://purchase.example.test/product/${props.slug}`);

  const fallback = await render("unconfigured.example.test", product);
  assert.equal(fallback.label, "WhatsApp");
  assert.equal(fallback.url.searchParams.get("text"),
    `Hola, estoy interesado en: Camisa Café. Link: https://unconfigured.example.test/product/${props.slug}`);

  const graphqlUrl = "https://wa.me/12025550186?text=Guardado%20en%20GraphQL";
  const soldOut = await render("inquiry.example.test", {
    ...product, isSaleable: false,
    commerce: { soldOut: { showWhatsappCta: true, whatsappUrl: graphqlUrl } },
  });
  assert.equal(soldOut.label, "Preguntar por la talla");
  assert.equal(soldOut.url.href, graphqlUrl);
});


test("the product submit control waits for its handlers and for an in-flight add", () => {
  const props = { productSwatchReview: { type: "simple" }, productId: "3", index: {}, userInteracted: false };
  const render = (hydrated, pending = false, overrides = {}) => {
    const { AddToCart } = loadAddToCart(hydrated, pending);
    const html = renderToStaticMarkup(React.createElement(AddToCart, { ...props, ...overrides }));
    return html.match(/<button[^>]+aria-label="Agregar al carrito"[^>]*>/)?.[0] ?? "";
  };

  assert.match(render(false), / disabled=""/);
  assert.match(render(true, true), / disabled=""/);
  assert.match(render(true), /aria-disabled="false"/);
  assert.doesNotMatch(render(true), / disabled=""/);

  const preview = { panelPreview: true };
  const available = render(false, false, preview);
  assert.match(available, /type="button"/);
  assert.doesNotMatch(available, / disabled=""| hidden=""/);
  assert.match(render(false, false, { ...preview, isSaleable: false }), / hidden=""/);
});
