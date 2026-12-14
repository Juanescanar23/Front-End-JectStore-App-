import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "../..");
const require = createRequire(import.meta.url);
const { parse } = require(path.join(root, "node_modules/graphql"));

const documentOf = (file) => {
  const source = readFileSync(path.join(root, file), "utf8");
  const match = source.match(/gql`([^`]+)`/);
  assert.ok(match, `${file} has no document`);
  const operation = parse(match[1]).definitions.find((definition) => definition.kind === "OperationDefinition");
  const field = operation.selectionSet.selections[0];
  return { operation, root: field, fields: field.selectionSet?.selections.map((selection) => selection.name.value) ?? [] };
};

test("the account forms call the shop mutations that exist in the store API", () => {
  const signUp = documentOf("src/graphql/customer/mutations/CustomerRegistration.ts");
  assert.equal(signUp.operation.name.value, "registerCustomer");
  assert.equal(signUp.root.name.value, "customerSignUp");
  assert.equal(signUp.operation.variableDefinitions[0].type.type.name.value, "SignUpInput");
  assert.deepEqual(signUp.fields, ["success", "message"]);

  const recovery = documentOf("src/graphql/customer/mutations/ForgetPassword.ts");
  assert.equal(recovery.root.name.value, "forgotPassword");
  assert.equal(recovery.root.arguments[0].name.value, "email");

  const logout = documentOf("src/graphql/customer/mutations/CustomerLogout.ts");
  assert.equal(logout.root.name.value, "customerLogout");
  assert.deepEqual(logout.fields, ["success", "message"]);

  const login = documentOf("src/graphql/customer/mutations/CustomerLogin.ts");
  assert.equal(login.root.name.value, "customerLogin");

  const newsletter = documentOf("src/graphql/theme/mutations/subscribeToNewsletter.ts");
  assert.equal(newsletter.root.name.value, "subscribe");
  assert.equal(newsletter.root.arguments[0].name.value, "email");
  assert.deepEqual(newsletter.fields, ["success", "message"]);
});

test("sign-up neither subscribes the buyer to marketing nor sets account flags", () => {
  const client = readFileSync(path.join(root, "src/utils/bagisto/index.ts"), "utf8");
  const signUp = client.slice(client.indexOf("export async function createUserToLogin"), client.indexOf("export async function logoutUser"));
  assert.match(signUp, /subscribedToNewsLetter: false/);
  for (const flag of ["isVerified", "isSuspended", "status:", "apiToken", "rememberToken"]) {
    assert.equal(signUp.includes(flag), false, `${flag} must not be sent or read`);
  }
  assert.match(signUp, /email: input\.email\.trim\(\)/);
  const actions = readFileSync(path.join(root, "src/utils/actions.ts"), "utf8");
  for (const english of ["An error occurred", "Something went wrong", "Recovery email sent", "Subscription successful", "Unexpected error occurred"]) {
    assert.equal(actions.includes(english), false, english);
  }
});

test("the account popover and drawer show one email and a distinct name only when present", () => {
  const source = readFileSync(path.join(root, "src/components/customer/credentials/CredentialModal.tsx"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const pass = ({ children }) => typeof children === "function" ? children(() => {}) : children;
  const icon = () => null;
  const noOp = () => {};
  const email = "qa@example.test";
  const cases = [
    [{ name: email, email }, [email]],
    [{ name: " QA Compradora ", email }, ["QA Compradora", email]],
    [{ email }, [email]],
    [{ name: "QA Compradora" }, ["QA Compradora"]],
    [{ name: " ", email: " " }, []],
  ];
  for (const desktop of [false, true]) for (const [user, expected] of cases) {
    const mocks = {
      "@heroui/popover": { Popover: pass, PopoverTrigger: pass, PopoverContent: pass },
      "@heroui/drawer": { Drawer: pass, DrawerContent: pass, DrawerBody: pass, DrawerHeader: pass, DrawerFooter: pass },
      "@heroui/react": { useDisclosure: () => ({ isOpen: true, onOpen: noOp, onOpenChange: noOp }) },
      "@heroui/avatar": { Avatar: icon },
      "next/navigation": { usePathname: () => "/", useRouter: () => ({}) },
      "next-auth/react": { signOut: noOp },
      "react-hook-form": { useForm: () => ({ handleSubmit: () => noOp, formState: {} }) },
      "@/components/common/StorefrontLink": pass,
      "@/utils/hooks/useToast": { useCustomToast: () => ({ showToast: noOp }) },
      "@utils/hooks/useMediaQueryHook": { useMediaQuery: () => desktop },
      "../OpenAuth": icon, "@components/common/icons/LoadingDots": icon,
      "@/utils/type-guards": { isObject: (value) => typeof value === "object" && value !== null },
      "@utils/hooks/useGuestCartToken": { useGuestCartToken: () => ({}) },
      "@utils/actions": {},
      "@/store/hooks": { useAppDispatch: () => noOp, useAppSelector: (selector) => selector({ user: { user } }) },
      "@/store/slices/user-slice": {}, "@/store/slices/cart-slice": {},
      "@heroicons/react/24/outline": { ChevronRightIcon: icon },
      "@/utils/customer-links": { CUSTOMER_PROFILE_PATH: "/customer/account/profile", ORDER_LIST_PATH: "/customer/account/orders" },
      "../account/actions": {},
    };
    const instance = { exports: {} };
    new Function("require", "module", "exports", compiled)(
      (name) => Object.hasOwn(mocks, name) ? mocks[name] : require(name), instance, instance.exports,
    );
    const html = renderToStaticMarkup(React.createElement(instance.exports.default));
    const identity = [...html.matchAll(/<h[45]\b[^>]*>([^<]*)<\/h[45]>/g)].map((match) => match[1]);
    assert.deepEqual(identity, expected);
    assert.doesNotMatch(html, /Mis pedidos|Mi perfil/);
    const enabled = renderToStaticMarkup(React.createElement(instance.exports.default, { accountLinksEnabled: true }));
    assert.match(enabled, /Mis pedidos.*Mi perfil/);
    assert.doesNotMatch(enabled, /Gestiona tu carrito/);
  }
});
