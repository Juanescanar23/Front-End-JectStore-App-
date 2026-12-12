import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "../..");
const source = (path) => resolve(root, "src", path);

function loadComponent(file) {
  const componentModule = { exports: {} };
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const loadDependency = (name) => {
    if (name === "../Label") return { __esModule: true, default: () => null };
    if (name.startsWith("@/")) {
      const extension = name === "@/utils/constants" ? ".ts" : ".tsx";
      return loadComponent(source(`${name.slice(2)}${extension}`));
    }
    if (name.startsWith(".")) return loadComponent(resolve(dirname(file), `${name}.tsx`));
    return require(name);
  };
  new Function("module", "exports", "require", outputText)(componentModule, componentModule.exports, loadDependency);
  return componentModule.exports;
}

const HeroCarousel = loadComponent(source("components/common/slider/HeroCarousel.tsx")).default;
const { GridTileImage } = loadComponent(source("components/theme/ui/grid/Tile.tsx"));
const { NextImage } = loadComponent(source("components/common/NextImage.tsx"));
const { NOT_IMAGE } = loadComponent(source("utils/constants.ts"));

function assertVisibleImage(html, src) {
  assert.match(html, /<img\b/);
  assert.ok(html.includes(encodeURIComponent(src)) || html.includes(`src="${src}"`));
  assert.doesNotMatch(html, /(?:opacity:\s*0[;" ]|\bopacity-0\b|animate-\[shimmer)/);
}

test("the first product photo and its thumbnails are visible in the server HTML", () => {
  const first = "/image/qa-first.webp";
  const second = "/image/qa-second.webp";
  const html = renderToStaticMarkup(createElement(HeroCarousel, {
    images: [{ src: first, altText: "QA principal" }, { src: second, altText: "QA secundaria" }],
  }));
  assertVisibleImage(html, first);
  assertVisibleImage(html, second);
  assert.match(html, /aria-label="Imagen siguiente"/);
});

test("the product gallery renders its existing generic image immediately", () => {
  const html = renderToStaticMarkup(createElement(HeroCarousel, {
    images: [{ src: NOT_IMAGE, altText: "QA sin foto" }],
  }));
  assertVisibleImage(html, NOT_IMAGE);
  assert.doesNotMatch(html, /aria-label="Imagen siguiente"/);
});

for (const Component of [GridTileImage, NextImage]) {
  test(`${Component.name} shows catalog photos and the existing generic image without JavaScript`, () => {
    for (const src of ["/image/qa-tile.webp", NOT_IMAGE]) {
      const html = renderToStaticMarkup(createElement(Component, { src, alt: "QA", width: 100, height: 100 }));
      assertVisibleImage(html, src);
    }
  });
}
