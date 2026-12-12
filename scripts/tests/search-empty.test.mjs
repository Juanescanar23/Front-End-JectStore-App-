import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = readFileSync(new URL("../../src/app/(public)/search/page.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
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
    "@/utils/type-guards": { isArray: (value) => Array.isArray(value) && value.length > 0 },
    "@/components/theme/search/not-found": empty,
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
  const exports = {};
  new Function("exports", "require", outputText)(exports, (name) => dependencies[name] ?? {});
  return renderToStaticMarkup(await exports.default({ searchParams: Promise.resolve(params) }));
}

test("an empty catalog shows the existing status box and a home link without sort controls", async () => {
  const html = await renderSearch({}, { data: [], paginatorInfo: { total: 0 } });
  assert.match(html, /Aún no hay productos disponibles/);
  assert.match(html, /href="\/">Volver al inicio/);
  assert.doesNotMatch(html, /Ordenar por|data-grid/);
});

test("an unmatched term has its own message and can be cleared", async () => {
  const html = await renderSearch({ q: "QA <sin resultado>" }, { data: [], paginatorInfo: { total: 0 } });
  assert.match(html, /No encontramos productos/);
  assert.match(html, /QA &lt;sin resultado&gt;/);
  assert.match(html, /href="\/search">Ver todos los productos/);
  assert.doesNotMatch(html, /Ordenar por|data-grid/);
});

test("a failed or incomplete catalog response shows the load error", async () => {
  for (const response of [new Error("QA error"), null]) {
    const html = await renderSearch({}, response);
    assert.match(html, /No pudimos cargar el catálogo/);
    assert.doesNotMatch(html, /Aún no hay productos|data-grid/);
  }
});

test("a stale page links back to page one with the search intact", async () => {
  const html = await renderSearch({ q: "QA café", page: "5" }, { data: [], paginatorInfo: { total: 1 } });
  assert.match(html, /href="\/search\?q=QA\+caf%C3%A9">Ver resultados/);
});

test("searches with matches still show the catalog controls and grid", async () => {
  const html = await renderSearch({ q: "QA" }, { data: [{ id: "42" }], paginatorInfo: { total: 1 } });
  assert.match(html, /Ordenar por/);
  assert.match(html, /data-grid/);
  assert.doesNotMatch(html, /No encontramos productos/);
});
