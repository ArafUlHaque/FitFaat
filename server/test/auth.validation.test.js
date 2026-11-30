import { test } from "node:test";
import assert from "node:assert/strict";
import { validateLogin, validateRegister } from "../src/modules/auth/auth.validation.js";
import { User } from "../src/modules/users/user.model.js";

const valid = { name: "Araf", email: "araf@example.com", password: "longenough" };

test("register accepts valid details", () => {
  assert.deepEqual(validateRegister(valid).errors, {});
});

test("register cleans the name and email it returns", () => {
  const { errors, value } = validateRegister({ ...valid, name: "  Araf ", email: " Araf@Example.COM " });
  assert.deepEqual(errors, {});
  assert.deepEqual(value, { name: "Araf", email: "araf@example.com", password: "longenough" });
});

test("register rejects a missing name", () => {
  assert.ok(validateRegister({ ...valid, name: "   " }).errors.name);
});

test("register rejects an invalid email", () => {
  assert.ok(validateRegister({ ...valid, email: "not-an-email" }).errors.email);
});

test("register rejects a short password", () => {
  assert.ok(validateRegister({ ...valid, password: "short" }).errors.password);
});

test("register rejects non-string fields without crashing", () => {
  const { errors } = validateRegister({ name: 1, email: {}, password: [] });
  assert.deepEqual(Object.keys(errors).sort(), ["email", "name", "password"]);
});

test("login requires email and password", () => {
  assert.deepEqual(Object.keys(validateLogin({}).errors).sort(), ["email", "password"]);
});

test("login lower-cases the email", () => {
  assert.equal(validateLogin({ email: " A@B.com ", password: "x" }).value.email, "a@b.com");
});

test("a user's JSON has an id and never the password hash", () => {
  const json = new User({ name: "Araf", email: "a@b.com", passwordHash: "secret-hash" }).toJSON();
  assert.ok(json.id);
  assert.equal(json._id, undefined);
  assert.equal(json.__v, undefined);
  assert.equal(json.passwordHash, undefined);
});
