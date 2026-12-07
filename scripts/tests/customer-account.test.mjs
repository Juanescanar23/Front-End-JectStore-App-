import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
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
