import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "../..");
const source = (file) => readFileSync(path.join(root, file), "utf8");
const ticket = "12345678-1234-4234-a234-123456781234";
const signature = "a".repeat(64);
const checkoutPath = (provider) => `/checkout/${provider}/clasica/${ticket}`;
const signed = (provider) => `${checkoutPath(provider)}?cart=17&expires=2200000000&signature=${signature}`;

function load(file, dependencies = {}, process = { env: {} }) {
  const output = ts.transpileModule(source(file), {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const require = (name) => {
    assert.ok(Object.hasOwn(dependencies, name), `Missing fixture for ${name}`);
    return dependencies[name];
  };
  new Function("require", "exports", "process", output)(require, exports, process);
  return exports;
}

const contracts = load("src/utils/checkout-gateway.ts");

test("online checkout accepts only an intact local ticket matching its selected provider", () => {
  const { checkoutGatewayUrl } = contracts;
  for (const [method, provider] of [["mercadopago", "mercadopago"], ["stripe_connect", "stripe"]]) {
    const valid = signed(provider);
    assert.equal(checkoutGatewayUrl(method, valid), valid);
    for (const invalid of [
      null,
      `https://shop.example.test${valid}`,
      `${checkoutPath(provider)}?cart=17&expires=2200000000`,
      valid.replace("/clasica/", "/checkout/"),
      valid.replace(ticket, "other-ticket"),
      valid.replace("cart=17", "cart=0"),
      valid.replace("expires=2200000000", "expires=soon"),
      valid.replace(signature, "unsigned"),
      `${valid}&cart=17`,
      `${valid}&next=receipt`,
      `${valid}#confirmation`,
    ]) assert.equal(checkoutGatewayUrl(method, invalid), null);
  }
  assert.equal(checkoutGatewayUrl("stripe_connect", signed("mercadopago")), null);
  assert.equal(checkoutGatewayUrl("paypal_commerce", signed("paypal")), null);
  assert.equal(checkoutGatewayUrl("cashondelivery", signed("stripe")), null);
});

function routes(env = {}) {
  let gatewayUrl = null;
  let success = true;
  const saves = [];
  const methods = ["cashondelivery", "moneytransfer", "whatsapp_order", "mercadopago", "stripe_connect", "wompi", "paypal_commerce"];
  const admission = load("src/utils/server/checkout-gateway-admission.ts", {
    "server-only": {},
    "@/utils/checkout-gateway": contracts,
    "@/utils/request-host": { requestHost: (headers) => headers.get("host") },
  }, { env });
  const dependencies = {
    "next/server": { NextResponse: { json: Response.json } },
    "@/utils/server/storefront-unavailable": { storefrontUnavailableResponse: () => null },
    "@/utils/storefront-error-message": load("src/utils/storefront-error-message.ts"),
    "@/utils/bagisto": { bagistoFetch: async ({ query, variables }) => {
      if (query === "availability") return { body: { data: { storefrontWhatsAppOrderAvailable: false } } };
      if (query === "methods") return { body: { data: { collectionPaymentMethods: methods.map((method) => ({ method })) } } };
      saves.push(variables);
      return { body: { data: { createCheckoutPaymentMethod: { checkoutPaymentMethod: {
        success, paymentGatewayUrl: gatewayUrl, paymentData: { privateFixture: "hidden by BFF" },
      } } } } };
    } },
    "@/graphql": { CREATE_CHECKOUT_PAYMENT_METHODS: "save", GET_CHECKOUT_PAYMENT_METHODS: "methods" },
    "@/graphql/checkout/whatsapp-order": { CHECKOUT_WHATSAPP_AVAILABILITY: "availability" },
    "@/utils/whatsapp-order": { WHATSAPP_ORDER_METHOD: "whatsapp_order", WHATSAPP_ORDER_TITLE: "Pedir por WhatsApp" },
    "@/utils/helper": { getAuthToken: () => undefined },
    "@/utils/type-guards": { isBagistoError: () => false },
    "@/utils/checkout-gateway": contracts,
    "@/utils/server/checkout-gateway-admission": admission,
  };
  const list = load("src/app/api/checkout/paymentMethods/route.ts", dependencies).POST;
  const save = load("src/app/api/checkout/savePayment/route.ts", dependencies).POST;
  const request = (paymentMethod, host = "qa.example.test") => new Request(`https://${host}/api/checkout`, {
    method: "POST", headers: { Host: host }, body: JSON.stringify({ paymentMethod }),
  });
  return { list, save, request, saves, setSelection: (value, saved = true) => { gatewayUrl = value; success = saved; } };
}

test("unverified and unsupported gateways stay hidden and cannot reach payment mutation", async () => {
  const h = routes();
  const list = await h.list(h.request());
  assert.equal(list.headers.get("cache-control"), "private, no-store");
  assert.deepEqual((await list.json()).data.map(({ method }) => method), ["cashondelivery", "moneytransfer", "whatsapp_order"]);
  for (const method of ["mercadopago", "stripe_connect", "paypal_commerce", "wompi", "unknown_method"]) {
    assert.equal((await h.save(h.request(method))).status, 422);
  }
  assert.deepEqual(h.saves, []);
});

test("staging scope is exact and only a successfully selected payment with the approved signed route advances", async () => {
  const h = routes({
    NEXT_PUBLIC_LANDLORD_HOST: "staging.jectstore.com",
    STOREFRONT_CLASSIC_SANDBOX_HOSTS: "qa.example.test",
    STOREFRONT_CLASSIC_VERIFIED_GATEWAYS: "mercadopago,stripe_connect,wompi,paypal_commerce",
  });
  const methods = async (host) => (await (await h.list(h.request(undefined, host))).json()).data.map((row) => row.method);
  assert.deepEqual(await methods("qa.example.test"), ["cashondelivery", "moneytransfer", "whatsapp_order", "mercadopago", "stripe_connect"]);
  assert.deepEqual(await methods("other.example.test"), ["cashondelivery", "moneytransfer", "whatsapp_order"]);
  assert.equal((await h.save(h.request("mercadopago", "other.example.test"))).status, 422);
  assert.deepEqual(h.saves, []);

  assert.equal((await h.save(h.request("mercadopago"))).status, 422, "no URL");
  h.setSelection(signed("stripe"));
  assert.equal((await h.save(h.request("mercadopago"))).status, 422, "different provider");
  h.setSelection(signed("mercadopago"), false);
  assert.equal((await h.save(h.request("mercadopago"))).status, 422, "provider method not selected");
  h.setSelection(signed("mercadopago"));
  const accepted = await h.save(h.request("mercadopago"));
  assert.equal(accepted.status, 200);
  assert.equal(accepted.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await accepted.json(), {
    data: { createCheckoutPaymentMethod: { checkoutPaymentMethod: { success: true, paymentGatewayUrl: signed("mercadopago") } } },
  });

  const offline = await h.save(h.request("cashondelivery"));
  assert.equal(offline.status, 200);
  assert.deepEqual(await offline.json(), {
    data: { createCheckoutPaymentMethod: { checkoutPaymentMethod: { success: true, paymentGatewayUrl: null } } },
  });
});

test("actual checkout callback never falls through from an invalid gateway response into order review", () => {
  const file = "src/utils/hooks/useCheckout.ts";
  const tree = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true);
  let action;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree).includes("mutateAsync: savePayment")) {
      action = node.initializer?.arguments[0]?.properties.find((property) => property.name?.getText(tree) === "onSuccess")?.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  assert.ok(action);
  const output = ts.transpileModule(`return (${action.getText(tree)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const navigation = [];
  const deps = {
    ...contracts,
    showToast: () => {},
    queryClient: { invalidateQueries: () => {} },
    router: { replace: (url) => navigation.push(url) },
    updateCheckoutStep: (step) => navigation.push(`/checkout?step=${step}`),
    window: { location: { assign: (url) => navigation.push(url) } },
  };
  const select = new Function(...Object.keys(deps), output)(...Object.values(deps));
  const response = (paymentGatewayUrl, success = true) => ({ data: { createCheckoutPaymentMethod: {
    checkoutPaymentMethod: { success, paymentGatewayUrl },
  } } });
  for (const invalid of [response(null), response(signed("mercadopago")), response(signed("stripe"), false)]) {
    select(invalid, { paymentMethod: "stripe_connect" });
  }
  assert.deepEqual(navigation, []);
  select(response(signed("stripe")), { paymentMethod: "stripe_connect" });
  select(response(null), { paymentMethod: "cashondelivery" });
  assert.deepEqual(navigation, [signed("stripe"), "/checkout?step=review"]);
  assert.equal(contracts.canReviewClassicPayment("stripe_connect"), false);
  assert.match(contracts.checkoutPaymentReturnNotice("declined"), /Tu carrito sigue disponible/);
});

test("actual thank-you page redirects to the cart without an order reference", async () => {
  let receipt;
  const redirects = [];
  const stop = new Error("synthetic Next redirect");
  const page = load("src/app/(public)/success/page.tsx", {
    "react/jsx-runtime": { jsx: (name, props) => ({ name, props }), jsxs: (name, props) => ({ name, props }) },
    "@components/checkout/success/EmptyCart": { ClearCartButton: "CartButton" },
    "@components/cart/OrderDetail": { default: "OrderDetail" },
    "@components/common/icons/CheckSign": { default: "CheckSign" },
    "@/utils/constants": { ORDER_ID: "order_id" },
    "next/headers": { cookies: async () => ({ get: (name) => { assert.equal(name, "order_id"); return receipt; } }) },
    "next/navigation": { redirect: (url) => { redirects.push(url); throw stop; } },
  }).default;
  await assert.rejects(page, (error) => error === stop);
  assert.deepEqual(redirects, ["/cart"]);
  receipt = { value: "" };
  await assert.rejects(page, (error) => error === stop);
  assert.deepEqual(redirects, ["/cart", "/cart"]);
  receipt = { value: "Orden QA · Bogotá #17" };
  assert.equal((await page()).name, "div");
  assert.deepEqual(redirects, ["/cart", "/cart"]);
});
