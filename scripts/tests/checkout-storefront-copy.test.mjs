import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the product without online orders presents a buyer-facing message", () => {
  const source = readFileSync(new URL("../../src/components/cart/AddToCart.tsx", import.meta.url), "utf8");
  assert.match(source, /Por ahora, esta tienda no recibe pedidos desde este sitio\./);
  assert.doesNotMatch(source, /fuera del checkout/);
});

test("the missing cash-on-delivery method produces a buyer-facing message", () => {
  const source = readFileSync(new URL("../../src/utils/server/cod-order.ts", import.meta.url), "utf8");
  assert.match(source, /El pago contra entrega no está disponible para este pedido\./);
  assert.doesNotMatch(source, /método de pago COD disponible en checkout/);
});
