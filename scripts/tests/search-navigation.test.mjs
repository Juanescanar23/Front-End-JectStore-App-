import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../src/components/layout/navbar/Search.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

function mountSearch(url = "/") {
  const address = new URL(url, "https://qa.example.test");
  const pushes = [];
  const timers = new Map();
  const hooks = [];
  const effects = [];
  let hook = 0;
  let timer = 0;
  let time = 0;
  let isPending = false;
  let closes = 0;

  const element = (type, props) => ({ type, props });
  const dependencies = {
    "@heroicons/react/24/outline": { ArrowLeftIcon: "ArrowLeftIcon" },
    "@/utils/helper": {
      createUrl: (path, params) => params.size ? `${path}?${params}` : path,
    },
    "@utils/hooks/useMediaQueryHook": { useMediaQuery: () => false },
    "next/navigation": {
      usePathname: () => address.pathname,
      useRouter: () => ({ push: (href) => pushes.push(href) }),
      useSearchParams: () => address.searchParams,
    },
    react: {
      useEffect: (effect, dependencies) => {
        const index = hook++;
        const previous = hooks[index];
        if (previous && dependencies.every((value, i) => Object.is(value, previous.dependencies[i]))) return;
        effects.push(() => {
          previous?.cleanup?.();
          hooks[index] = { dependencies, cleanup: effect() };
        });
      },
      useRef: (initial) => hooks[hook++] ??= { current: initial },
      useState: (initial) => {
        const index = hook++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], (value) => { hooks[index] = value; }];
      },
      useTransition: () => {
        hook++;
        return [isPending, (navigate) => {
          isPending = true;
          navigate();
        }];
      },
    },
    "react/jsx-runtime": { jsx: element, jsxs: element },
  };

  const exports = {};
  runInNewContext(compiled, {
    exports,
    require: (name) => dependencies[name],
    URLSearchParams,
    setTimeout: (callback, delay) => {
      const id = ++timer;
      timers.set(id, { callback, at: time + delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  });

  let input;
  let magnifier;
  function render() {
    hook = 0;
    const { props } = exports.default({ onClose: () => { closes++; } });
    input = props.children.find((child) => child?.type === "input").props;
    magnifier = props.children.find((child) => child?.props.onClick && child?.type === "div").props;
    for (const effect of effects.splice(0)) effect();
  }
  render();

  return {
    pushes,
    get closes() { return closes; },
    type(value) { input.onChange({ target: { value } }); render(); },
    enter() { input.onKeyDown({ key: "Enter" }); render(); },
    click() { magnifier.onClick(); render(); },
    advance(milliseconds) {
      time += milliseconds;
      for (const [id, { callback, at }] of timers) {
        if (at > time) continue;
        timers.delete(id);
        callback();
        render();
      }
    },
    settle() { isPending = false; render(); },
  };
}

for (const submit of ["enter", "click"]) {
  test(`${submit} before the debounce starts one search and closes the mobile menu`, () => {
    const search = mountSearch("/?sort=newest");
    search.type("Gorra");
    search.advance(100);
    search[submit]();
    assert.deepEqual(search.pushes, ["/search?sort=newest&q=Gorra"]);
    assert.equal(search.closes, 1);
    search.advance(400);
    assert.deepEqual(search.pushes, ["/search?sort=newest&q=Gorra"]);
  });
}

test("Enter during a pending search keeps the first navigation and allows retry after it settles", () => {
  const search = mountSearch();
  search.type("Gorra");
  search.advance(400);
  search.enter();
  assert.deepEqual(search.pushes, ["/search?q=Gorra"]);
  search.settle();
  search.enter();
  assert.deepEqual(search.pushes, ["/search?q=Gorra", "/search?q=Gorra"]);
});

test("typing alone waits 400 ms after the last edit and preserves the URL parameters", () => {
  const search = mountSearch("/search/accesorios?sort=newest&color=rojo");
  search.type("Gor");
  search.advance(300);
  search.type("Gorra");
  search.advance(399);
  assert.deepEqual(search.pushes, []);
  search.advance(1);
  assert.deepEqual(search.pushes, ["/search?sort=newest&color=rojo&q=Gorra"]);
});

test("opening search results with the term already in the URL never renews that search", () => {
  const search = mountSearch("/search?q=Gorra&sort=newest");
  search.advance(400);
  search.enter();
  assert.deepEqual(search.pushes, []);
});
