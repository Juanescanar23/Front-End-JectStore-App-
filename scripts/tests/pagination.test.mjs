import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import clsx from "clsx";
import ts from "typescript";

const source = readFileSync(new URL("../../src/components/catalog/Pagination.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;

function renderPagination(props) {
  const navigations = [];
  const element = (type, props) => ({ type, props });
  const dependencies = {
    "@/utils/helper": { createUrl: (path, params) => `${path}?${params}` },
    "@heroicons/react/24/outline": { ChevronLeftIcon: "svg", ChevronRightIcon: "svg" },
    clsx,
    "next/navigation": {
      useRouter: () => ({ replace: (url) => navigations.push(url) }),
      usePathname: () => "/search/cafe",
      useSearchParams: () => new URLSearchParams("page=7&q=Café&before=previous"),
    },
    "react/jsx-runtime": { jsx: element, jsxs: element },
  };
  const exports = {};
  runInNewContext(compiled, { exports, require: (name) => dependencies[name], URLSearchParams });
  return { navigation: exports.default({ itemsPerPage: 10, ...props }), navigations };
}

test("one page has no pagination in the catalog or account", () => {
  assert.equal(renderPagination({ itemsTotal: 10, currentPage: 0 }).navigation, null);
  assert.equal(renderPagination({ itemsTotal: 1, currentPage: 0, lastPage: 1 }).navigation, null);
});

for (const pageCount of [2, 13, 100]) {
  test(`${pageCount} pages show a mobile counter and preserve desktop links and disabled boundary arrows`, () => {
    for (const index of new Set([0, Math.min(pageCount - 1, 6), pageCount - 1])) {
      const { navigation } = renderPagination({ itemsTotal: pageCount * 10, currentPage: index });
      assert.doesNotMatch(navigation.props.className, /flex-wrap/);
      const [previous, counter, desktop, next] = navigation.props.children;
      assert.equal(counter.props.children.join(""), `Página ${index + 1} de ${pageCount}`);
      assert.equal(counter.props["aria-live"], "polite");
      assert.equal(counter.props["aria-atomic"], "true");
      assert.match(counter.props.className, /\blg:hidden\b/);
      for (const item of desktop) assert.match(item.props.className, /\bhidden\b.*\blg:list-item\b/);
      const current = desktop.find((item) => item.props.children.props?.["aria-current"]);
      assert.equal(current.props.children.props["aria-label"], `Ir a la página ${index + 1}`);
      for (const [button, name, disabled] of [
        [previous.props.children, "Página anterior", index === 0],
        [next.props.children, "Página siguiente", index === pageCount - 1],
      ]) {
        assert.equal(button.props["aria-label"], name);
        assert.equal(button.props.disabled, disabled);
        assert.match(button.props.className, /\bh-11 w-11\b/);
        assert.match(button.props.className, /\bfocus-visible:outline-sf-focus\b/);
      }
    }
  });
}

test("shared arrow navigation preserves filters and uses the correct catalog cursor", () => {
  const { navigation, navigations } = renderPagination({
    itemsTotal: 130,
    currentPage: 6,
    nextCursor: "next",
    prevCursor: "previous",
  });
  const [previous, , , next] = navigation.props.children;
  previous.props.children.props.onClick();
  next.props.children.props.onClick();
  assert.deepEqual(navigations, [
    "/search/cafe?page=6&q=Caf%C3%A9&before=previous",
    "/search/cafe?page=8&q=Caf%C3%A9&cursor=next",
  ]);
});
