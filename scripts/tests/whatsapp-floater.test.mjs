import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../../src/components/common/whatsapp/FloatingWhatsAppButton.tsx", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;

test("the floating button clears visible product actions and account pagination", () => {
  let pathname = "/product/taza";
  const streamed = { getClientRects: () => [] };
  const hydrated = { getClientRects: () => [{}] };
  const replacement = { getClientRects: () => [{}] };
  let groups = [streamed];
  let buttonRect = { top: 718, right: 374, bottom: 764, left: 258 };
  const anchor = { getBoundingClientRect: () => buttonRect };
  const observers = [];
  const updates = [];
  let onMutation, onResize, cleanup, mutationDisconnected, sizeDisconnected, observedSelector;
  class IntersectionObserver {
    constructor(callback, { rootMargin }) {
      this.emit = (isIntersecting) => callback([{ isIntersecting, target: this.target }]);
      this.rootMargin = rootMargin;
      observers.push(this);
    }
    observe(target) { this.target = target; }
    disconnect() { this.disconnected = true; }
  }
  const dependencies = {
    react: {
      useRef: () => ({ current: anchor }),
      useState: () => [null, (path) => updates.push(path)],
      useEffect: (effect) => { cleanup = effect(); },
    },
    "next/navigation": { usePathname: () => pathname },
    "react/jsx-runtime": { jsx: (element) => element, jsxs: (element) => element },
    "@/utils/customer-links": {
      ORDER_LINK_PATH: "/customer/account/orders/view",
      ORDER_LIST_PATH: "/customer/account/orders",
      PASSWORD_LINK_PATH: "/customer/reset-password",
    },
  };
  const fixtureModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: fixtureModule, exports: fixtureModule.exports, IntersectionObserver,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name));
      return dependencies[name];
    },
    document: {
      body: {},
      documentElement: { clientWidth: 390, clientHeight: 844 },
      querySelector: () => groups[0],
      querySelectorAll: (selector) => {
        observedSelector = selector;
        return groups;
      },
    },
    window: { addEventListener() {}, removeEventListener() {} },
    MutationObserver: class {
      constructor(callback) { onMutation = callback; }
      observe() {}
      disconnect() { mutationDisconnected = true; }
    },
    ResizeObserver: class {
      constructor(callback) { onResize = callback; }
      observe(target) { assert.equal(target, anchor); }
      disconnect() { sizeDisconnected = true; }
    },
  });
  fixtureModule.exports.default({ href: "https://wa.me" });

  assert.equal(observers.length, 0, "hidden streamed markup must not claim the observer");
  groups = [streamed, hydrated];
  onMutation();
  assert.equal(observers[0].target, hydrated);
  observers[0].emit(true);
  assert.deepEqual(updates, [pathname]);
  onMutation();
  assert.equal(observers.length, 1, "a mutation with identical target and margins reuses the observer");

  groups = [replacement];
  onMutation();
  assert.equal(observers[0].disconnected, true);
  assert.equal(observers[1].target, replacement);
  observers[0].emit(false);
  assert.deepEqual(updates, [pathname], "a queued notification from the old target must not reveal the button");
  observers[1].emit(false);
  assert.deepEqual(updates, [pathname, null]);

  buttonRect = { ...buttonRect, left: 227 };
  onResize();
  assert.equal(observers[1].disconnected, true);
  assert.equal(observers[2].target, replacement);
  assert.equal(observers[2].rootMargin, "-710px -8px -72px -219px");
  cleanup();
  assert.equal(mutationDisconnected, true);
  assert.equal(sizeDisconnected, true);
  assert.equal(observers[2].disconnected, true);

  pathname = "/customer/account/orders";
  assert.equal(fixtureModule.exports.default({ href: "https://wa.me" }), "a");
  assert.equal(observers.length, 3);
  assert.equal(fixtureModule.exports.default({ href: "https://wa.me", hideOnCustomerEmailLinks: true }), "a");
  assert.equal(observedSelector, '[role="navigation"][aria-label="Paginación"]');
  observers[3].emit(true);
  assert.equal(updates.at(-1), pathname);
  cleanup();

  pathname = "/customer/account/orders/view/1043";
  assert.equal(fixtureModule.exports.default({ href: "https://wa.me", hideOnCustomerEmailLinks: true }), null);
  assert.equal(fixtureModule.exports.default({ href: "https://wa.me" }), "a");
  pathname = "/customer/reset-password";
  assert.equal(fixtureModule.exports.default({ href: "https://wa.me", hideOnCustomerEmailLinks: true }), null);
});
