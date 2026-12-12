import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function compile(relative) {
  const source = readFileSync(new URL(relative, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  return (dependencies) => {
    const exports = {};
    new Function("exports", "require", outputText)(exports, (name) => dependencies[name] ?? {});
    return exports.default;
  };
}

const searchPage = compile("../../src/app/(public)/search/page.tsx");
const NotFound = compile("../../src/components/theme/search/not-found.tsx")({
  "react/jsx-runtime": jsxRuntime,
  "@components/common/icons/NotFoundIcon": () => React.createElement("span", { "data-qa-oops": true }),
  "@components/common/button/EventButton": {
    EventButton: ({ redirect, buttonName }) => React.createElement("a", { href: redirect }, buttonName),
  },
});

async function renderSearch(params, products) {
  const empty = () => null;
  const dependencies = {
    "next/dynamic": () => empty,
    "next/link": ({ href, children }) => React.createElement("a", { href }, children),
    "react/jsx-runtime": jsxRuntime,
    "@/components/theme/ui/grid/Grid": ({ children }) => React.createElement("div", { "data-grid": true }, children),
    "@/components/theme/filters/MobileFilter": empty,
    "@/components/theme/filters/FilterList": empty,
    "@/components/theme/filters/SortOrder": () => "Ordenar por",
    "@components/layout/navbar/MobileSearch": { MobileSearchBar: empty },
    "@/components/common/StorefrontVisit": empty,
    "@/utils/server/storefront-read-log": { logStorefrontReadFailure: empty },
    "@/components/theme/search/not-found": NotFound,
    "@/utils/constants": { SortByFields: [] },
    "@/utils/storefront-filters": {
      buildStorefrontFilterInput: ({ base }) => base,
      resolveSortToStorefrontFilters: () => ({}),
    },
    "@/graphql": {
      graphqlRequest: async () => {
        if (products instanceof Error) throw products;
        return { products };
      },
    },
  };
  return renderToStaticMarkup(await searchPage(dependencies)({ searchParams: Promise.resolve(params) }));
}

test("an empty catalog shows its title in the original empty state", async () => {
  const html = await renderSearch({}, { data: [], paginatorInfo: { total: 0 } });
  assert.match(html, />¡Ups! Aún no hay productos<\/h1>/);
  assert.match(html, /<p class="text-black\/60 dark:text-white"><\/p>/);
  assert.match(html, /data-qa-oops/);
  assert.match(html, /href="\/">Volver al inicio/);
  assert.match(html, /Ordenar por/);
  assert.doesNotMatch(html, /data-grid/);
});

test("an unmatched term keeps the illustration, sort controls and original home link", async () => {
  const html = await renderSearch({ q: "QA <sin resultado>" }, { data: [], paginatorInfo: { total: 0 } });
  assert.match(html, /class="my-12 px-4 flex flex-col flex-wrap items-center justify-center gap-y-4"/);
  assert.match(html, /data-qa-oops/);
  assert.match(html, />¡Ups! No encontramos productos<\/h1>/);
  assert.match(html, />No hay productos que coincidan con: QA &lt;sin resultado&gt;<\/p>/);
  assert.match(html, /href="\/">Volver al inicio/);
  assert.match(html, /Ordenar por/);
  assert.doesNotMatch(html, /data-grid/);
});

test("the empty-state component retains its category title by default", () => {
  const html = renderToStaticMarkup(React.createElement(NotFound));
  assert.match(html, />¡Ups! No hay productos disponibles en esta categoría<\/h1>/);
});

test("a failed or incomplete catalog response shows the load error", async () => {
  for (const response of [new Error("QA error"), null]) {
    const html = await renderSearch({}, response);
    assert.match(html, /No pudimos cargar el catálogo/);
    assert.doesNotMatch(html, /Aún no hay productos|data-grid/);
  }
});

test("an out-of-range page uses the approved no-results copy", async () => {
  const products = { data: [], paginatorInfo: { total: 1 } };
  const withTerm = await renderSearch({ q: "QA café", page: "5" }, products);
  const withoutTerm = await renderSearch({ page: "5" }, products);
  for (const html of [withTerm, withoutTerm]) {
    assert.match(html, />¡Ups! No encontramos productos<\/h1>/);
    assert.match(html, /data-qa-oops/);
    assert.match(html, /href="\/">Volver al inicio/);
  }
  assert.match(withTerm, />No hay productos que coincidan con: QA café<\/p>/);
  assert.match(withoutTerm, /<p class="text-black\/60 dark:text-white"><\/p>/);
});

test("searches with matches still show the catalog controls and grid", async () => {
  const html = await renderSearch({ q: "QA" }, { data: [{ id: "42" }], paginatorInfo: { total: 1 } });
  assert.match(html, /Ordenar por/);
  assert.match(html, /data-grid/);
  assert.doesNotMatch(html, /No encontramos productos/);
});
