import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "../..");
const require = createRequire(import.meta.url);
function load(relative, cache = new Map()) {
  const candidate = path.resolve(root, relative);
  const file = [candidate, `${candidate}.ts`].find((entry) => existsSync(entry) && statSync(entry).isFile());
  assert.ok(file, relative);
  if (cache.has(file)) return cache.get(file).exports;
  const fixtureModule = { exports: {} };
  cache.set(file, fixtureModule);
  const output = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("require", "module", "exports", output)((name) => {
    if (name.startsWith("@/")) return load(`src/${name.slice(2)}`, cache);
    if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name), cache);
    return require(name);
  }, fixtureModule, fixtureModule.exports);
  return fixtureModule.exports;
}

const helper = load("src/utils/checkout-address-location.ts");
const errors = load("src/utils/storefront-error-message.ts");
const filters = load("src/utils/storefront-filters.ts");

test("names of every market pass with accents, ñ, apostrophes and hyphens", () => {
  for (const name of ["José Ángel", "Núñez", "María-José", "O'Neil", "Émilie Tremblay", "Ixchel", "Peña", "Óscar", "Lucía Fernández", "Jr.", "  Ana  "]) {
    assert.equal(helper.isValidCheckoutPersonName(name), true, name);
  }
  for (const name of ["", "   ", "123", "José2", "<script>", "-Ana", "Ana@", "a".repeat(101)]) {
    assert.equal(helper.isValidCheckoutPersonName(name), false, name);
  }
  assert.equal(helper.normalizeCheckoutName("  José  "), "José");
});

test("company is optional and accepts the way stores are named", () => {
  for (const name of ["", "Panadería Doña Ana S.A.S.", "A & B", "Tienda #1", "Café (Centro)", "Distribuidora 2/3"]) {
    assert.equal(helper.isValidCheckoutCompany(name), true, name);
  }
  for (const name of ["<b>", "Tienda;DROP", "\u0000x"]) {
    assert.equal(helper.isValidCheckoutCompany(name), false, name);
  }
});

for (const [country, valid, invalid, digits] of [
  ["CO", ["+57 300 123 4567", "300-123-4567", "3001234567", "573001234567"], ["+57", "+57 300 123", "300123"], "10"],
  ["MX", ["+52 55 1234 5678", "(55) 1234-5678"], ["+52 55 1234"], "10 u 11"],
  ["PE", ["+51 912 345 678", "912345678", "+51 1 234 5678"], ["+51 91234"], "8 u 9"],
  ["AR", ["+54 11 2345 6789", "+54 9 11 2345 6789"], ["+54 11 2345"], "10 u 11"],
  ["DO", ["+1 809 555 0123", "(809) 555-0123"], ["+1 809 555"], "10"],
  ["PA", ["+507 6123 4567", "6123-4567", "223-4567"], ["+507 612"], "7 u 8"],
  ["US", ["+1 (305) 555-0123", "305.555.0123"], ["+1 305 555"], "10"],
  ["CA", ["+1 514 555 0123"], ["+1 514"], "10"],
  ["SV", ["+503 7012 3456", "7012-3456"], ["+503 7012 345"], "8"],
  ["GT", ["+502 5123 4567", "51234567"], ["+502 5123"], "8"],
]) {
  test(`phone for ${country}: spaces, hyphens and parentheses are fine; the length follows the country`, () => {
    for (const phone of valid) assert.equal(helper.checkoutPhoneError(phone, country), null, `${country} ${phone}`);
    for (const phone of invalid) {
      const message = helper.checkoutPhoneError(phone, country);
      assert.match(message, new RegExp(`El número debe tener ${digits} dígitos`), `${country} ${phone}`);
    }
    assert.match(helper.checkoutPhoneError("300 abc", country), /solo números/);
  });
}

test("a foreign international number is accepted and the stored phone keeps only + and digits", () => {
  assert.equal(helper.checkoutPhoneError("+34 612 345 678", "CO"), null);
  assert.equal(helper.normalizeCheckoutPhone("+57 (300) 123-4567"), "+573001234567");
});

test("every market requires its region with its own name; other countries keep the free contract", () => {
  const catalog = helper.parseCheckoutLocations(
    { data: [{ code: "PE", name: "Perú" }, { code: "CO", name: "Colombia" }, { code: "SG", name: "Singapur" }] },
    { data: { CO: [{ code: "DC", default_name: "Bogotá, D.C.", country_code: "CO" }] } },
  );
  assert.equal(helper.checkoutLocationError("PE", "", catalog), "state");
  assert.equal(helper.checkoutLocationError("PE", "Lima", catalog), null);
  assert.equal(helper.checkoutLocationError("CO", "", catalog), "state");
  assert.equal(helper.checkoutLocationError("CO", "Bogotá D.C.", catalog), null);
  assert.equal(helper.checkoutLocationError("SG", "", catalog), null);
  assert.equal(helper.checkoutRegionLabel("CO"), "Departamento");
  assert.equal(helper.checkoutRegionLabel("MX"), "Estado");
  assert.equal(helper.checkoutRegionLabel("AR"), "Provincia");
  assert.equal(helper.checkoutRegionMessage("PE", false), "Escribe el departamento");
  assert.equal(helper.checkoutRegionMessage("AR", true), "Selecciona la provincia");
  assert.equal(helper.checkoutRegionRequired("GT"), true);
  assert.equal(helper.checkoutRegionRequired("SG"), false);
});

test("the buyer never reads the English fallbacks of the HTTP and GraphQL layers", () => {
  for (const english of ["An unexpected error occurred.", "Unknown error", "Something went wrong", "Internal Server Error", { message: "Unknown error" }, [{ message: "Something went wrong." }]]) {
    assert.equal(errors.storefrontErrorMessage(english), errors.STOREFRONT_GENERIC_ERROR);
  }
  assert.equal(errors.storefrontErrorMessage("Failed to fetch"), errors.STOREFRONT_NETWORK_ERROR);
  assert.equal(errors.storefrontErrorMessage({ message: "The billing.state field is required." }), "Completa todos los campos obligatorios.");
  assert.equal(errors.storefrontErrorMessage({ error: { message: "Selecciona un método de pago disponible." } }), "Selecciona un método de pago disponible.");
  assert.equal(errors.storefrontErrorMessage(null, "Otro"), "Otro");
  assert.equal(errors.isPlainGraphqlError({ message: "x" }), true);
  assert.equal(errors.isPlainGraphqlError(new Error("x")), false);
});

test("links from Instagram, Facebook, Google and newsletters do not become catalogue filters", () => {
  const input = filters.buildStorefrontFilterInput({
    searchParams: { q: "molino", fbclid: "abc", utm_source: "ig", utm_campaign: "dic", gclid: "x", ref: "bio", color: "3", "Bad-Key": "1", size: ["4", "5"] },
  });
  assert.deepEqual(input, [{ key: "color", value: "3" }, { key: "size", value: "4,5" }]);
});

test("a category link only sends the store's own filter menus, with option ids", () => {
  const allowedKeys = new Set(["color", "size"]);
  const input = filters.buildStorefrontFilterInput({
    base: { page: 1, limit: 12, name: "camisa", category_id: 4, sort: "name", order: "asc" },
    searchParams: { q: "camisa", page: "1", color: "3,7", size: "rojo", cost: "5000", status: "0", channel_id: "2", foo: "bar", utm_source: "ig" },
    allowedKeys,
  });
  assert.deepEqual(input, [
    { key: "page", value: "1" }, { key: "limit", value: "12" }, { key: "name", value: "camisa" },
    { key: "category_id", value: "4" }, { key: "sort", value: "name" }, { key: "order", value: "asc" },
    { key: "color", value: "3,7" },
  ]);
  const search = filters.buildStorefrontFilterInput({
    base: { page: 2, limit: 12 },
    searchParams: { color: "3", foo: "bar", page: "2" },
    allowedKeys: new Set(),
  });
  assert.deepEqual(search, [{ key: "page", value: "2" }, { key: "limit", value: "12" }]);
  const sameKey = filters.buildStorefrontFilterInput({ base: { category_id: 4 }, searchParams: { category_id: "9" }, allowedKeys: new Set(["category_id"]) });
  assert.deepEqual(sameKey, [{ key: "category_id", value: "4" }]);
});
