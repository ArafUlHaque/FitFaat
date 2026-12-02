import assert from "node:assert/strict";
import { test } from "node:test";
import { validateLogin, validateSignup } from "../src/features/auth/validation.js";

const valid = { name: "Nadia Rahman", email: "nadia@example.com", password: "long-enough" };

test("a complete sign-up has no errors", () => {
  assert.deepEqual(validateSignup(valid), {});
});

test("sign-up reports every empty field at once", () => {
  const errors = validateSignup({ name: "  ", email: "", password: "" });
  assert.deepEqual(Object.keys(errors).sort(), ["email", "name", "password"]);
});

test("sign-up password must be 8 to 72 characters, like the server", () => {
  assert.ok(validateSignup({ ...valid, password: "7chars!" }).password);
  assert.deepEqual(validateSignup({ ...valid, password: "8chars!!" }), {});
  assert.deepEqual(validateSignup({ ...valid, password: "x".repeat(72) }), {});
  assert.ok(validateSignup({ ...valid, password: "x".repeat(73) }).password);
});

test("sign-up rejects an email without a domain", () => {
  assert.ok(validateSignup({ ...valid, email: "nadia@" }).email);
  assert.ok(validateSignup({ ...valid, email: "nadia.example.com" }).email);
});

test("sign-up name is limited to 50 characters after trimming", () => {
  assert.deepEqual(validateSignup({ ...valid, name: ` ${"a".repeat(50)} ` }), {});
  assert.ok(validateSignup({ ...valid, name: "a".repeat(51) }).name);
});

test("login only checks that both fields are filled", () => {
  assert.deepEqual(validateLogin({ email: "anything", password: "x" }), {});
  assert.deepEqual(Object.keys(validateLogin({ email: " ", password: "" })).sort(), ["email", "password"]);
});
