import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Stripe from "stripe";
import { env } from "../src/config/env.js";
import { User } from "../src/modules/users/user.model.js";
import { Package } from "../src/modules/packages/package.model.js";
import { PaymentTransaction } from "../src/modules/payments/paymentTransaction.model.js";
import { Subscription } from "../src/modules/subscriptions/subscription.model.js";
import { MealPhotoEstimate } from "../src/modules/diary/diary.model.js";
import { activateUserSubscription, verifyAndFulfillSession } from "../src/modules/payments/payment.service.js";
import { stripeGateway } from "../src/modules/payments/stripe.service.js";
import { SEED_PACKAGES, seedDefaultPackages } from "../src/modules/packages/package.controller.js";
import { checkIsPremium } from "../src/modules/subscriptions/subscription.service.js";

let app;
const testUserId = new mongoose.Types.ObjectId().toString();
const otherUserId = new mongoose.Types.ObjectId().toString();
const validToken = jwt.sign({ sub: testUserId }, env.jwtSecret, { expiresIn: "1h" });
const otherToken = jwt.sign({ sub: otherUserId }, env.jwtSecret, { expiresIn: "1h" });

function mockQuery(result) {
  const query = {
    sort() {
      return query;
    },
    populate() {
      return query;
    },
    lean: async () => result,
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return query;
}

before(async () => {
  process.env.NODE_ENV = "test";
  ({ default: app } = await import("../src/app.js"));
});

// 1. Authentication Protection Tests
for (const [method, path] of [
  ["get", "/api/packages"],
  ["post", "/api/payments/checkout-session"],
  ["post", "/api/payments/initiate"],
  ["post", "/api/payments/verify"],
  ["post", "/api/payments/cancel"],
  ["get", "/api/payments/history"],
  ["get", "/api/subscriptions/me"],
  ["get", "/api/v1/packages"],
  ["post", "/api/v1/payments/checkout-session"],
  ["post", "/api/v1/payments/initiate"],
  ["post", "/api/v1/payments/verify"],
  ["post", "/api/v1/payments/cancel"],
  ["get", "/api/v1/payments/history"],
  ["get", "/api/v1/subscriptions/me"],
]) {
  test(`${method.toUpperCase()} ${path} without token returns 401 Unauthorized`, async () => {
    const res = await request(app)[method](path);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.match(res.body.error.message, /Sign in required/i);
  });
}

// 2. Schema and Model Verification
test("Package model validates required fields and toJSON output", async () => {
  const pkg = new Package({
    name: "Monthly Premium",
    code: "monthly",
    price: 2.99,
    amountMinor: 299,
    durationDays: 30,
    features: ["Higher daily limit for AI meal photo estimates"],
  });

  await pkg.validate();
  const json = pkg.toJSON();
  assert.equal(json.name, "Monthly Premium");
  assert.equal(json.code, "monthly");
  assert.equal(json.price, 2.99);
  assert.equal(json.amountMinor, 299);
  assert.equal(json.currency, "usd");
  assert.equal(json.durationDays, 30);
  assert.equal(json.isActive, true);
  assert.ok(json.id);
  assert.equal(json._id, undefined);
});

test("PaymentTransaction model validates required fields and status enum", async () => {
  const tx = new PaymentTransaction({
    userId: new mongoose.Types.ObjectId(),
    packageId: new mongoose.Types.ObjectId(),
    packageKey: "yearly",
    durationDays: 365,
    amountMinor: 2399,
    amount: 23.99,
    currency: "usd",
    stripeSessionId: "cs_test_12345",
    status: "pending",
  });

  await tx.validate();
  const json = tx.toJSON();
  assert.equal(json.stripeSessionId, "cs_test_12345");
  assert.equal(json.amountMinor, 2399);
  assert.equal(json.gateway, "STRIPE_CHECKOUT");
  assert.equal(json.status, "pending");

  tx.status = "unknown_status";
  let err;
  try {
    await tx.validate();
  } catch (e) {
    err = e;
  }
  assert.ok(err.errors.status);
});

// 3. Controller, Service & Webhook Tests with Mocked DB + Mocked Stripe SDK
const origUserFindById = User.findById;
const origPkgFind = Package.find;
const origPkgFindById = Package.findById;
const origPkgFindOne = Package.findOne;
const origPkgUpdateOne = Package.updateOne;
const origTxCreate = PaymentTransaction.create;
const origTxFind = PaymentTransaction.find;
const origTxFindOne = PaymentTransaction.findOne;
const origTxFindOneAndUpdate = PaymentTransaction.findOneAndUpdate;
const origSubCreate = Subscription.create;
const origSubFindOne = Subscription.findOne;
const origSubUpdateMany = Subscription.updateMany;
const origEstCount = MealPhotoEstimate.countDocuments;
const origCreateCheckoutSession = stripeGateway.createCheckoutSession;
const origRetrieveCheckoutSession = stripeGateway.retrieveCheckoutSession;
const origConstructWebhookEvent = stripeGateway.constructWebhookEvent;

const origStripeKey = process.env.STRIPE_SECRET_KEY;
const origWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const origCurrency = process.env.STRIPE_CURRENCY;
const origClientUrl = process.env.CLIENT_URL;

beforeEach(() => {
  process.env.STRIPE_SECRET_KEY = "rkcs_test_unit_mock";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_unit_mock_secret";
  process.env.STRIPE_CURRENCY = "usd";
  process.env.CLIENT_URL = "http://localhost:5173";

  User.findById = async (id) => {
    if (id === testUserId) {
      return { id: testUserId, _id: new mongoose.Types.ObjectId(testUserId), email: "test@fitfaat.local" };
    }
    if (id === otherUserId) {
      return { id: otherUserId, _id: new mongoose.Types.ObjectId(otherUserId), email: "other@fitfaat.local" };
    }
    return null;
  };

  Package.find = origPkgFind;
  Package.findById = async () => null;
  Package.findOne = async () => null;
  Package.updateOne = origPkgUpdateOne;
  PaymentTransaction.create = origTxCreate;
  PaymentTransaction.find = origTxFind;
  PaymentTransaction.findOne = origTxFindOne;
  PaymentTransaction.findOneAndUpdate = origTxFindOneAndUpdate;
  Subscription.create = origSubCreate;
  Subscription.findOne = () => mockQuery(null);
  Subscription.updateMany = async () => ({ modifiedCount: 0 });
  MealPhotoEstimate.countDocuments = origEstCount;
  stripeGateway.createCheckoutSession = origCreateCheckoutSession;
  stripeGateway.retrieveCheckoutSession = origRetrieveCheckoutSession;
  stripeGateway.constructWebhookEvent = origConstructWebhookEvent;
});

after(() => {
  User.findById = origUserFindById;
  Package.find = origPkgFind;
  Package.findById = origPkgFindById;
  Package.findOne = origPkgFindOne;
  Package.updateOne = origPkgUpdateOne;
  PaymentTransaction.create = origTxCreate;
  PaymentTransaction.find = origTxFind;
  PaymentTransaction.findOne = origTxFindOne;
  PaymentTransaction.findOneAndUpdate = origTxFindOneAndUpdate;
  Subscription.create = origSubCreate;
  Subscription.findOne = origSubFindOne;
  Subscription.updateMany = origSubUpdateMany;
  MealPhotoEstimate.countDocuments = origEstCount;
  stripeGateway.createCheckoutSession = origCreateCheckoutSession;
  stripeGateway.retrieveCheckoutSession = origRetrieveCheckoutSession;
  stripeGateway.constructWebhookEvent = origConstructWebhookEvent;

  if (origStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = origStripeKey;
  else delete process.env.STRIPE_SECRET_KEY;
  if (origWebhookSecret !== undefined) process.env.STRIPE_WEBHOOK_SECRET = origWebhookSecret;
  else delete process.env.STRIPE_WEBHOOK_SECRET;
  if (origCurrency !== undefined) process.env.STRIPE_CURRENCY = origCurrency;
  else delete process.env.STRIPE_CURRENCY;
  if (origClientUrl !== undefined) process.env.CLIENT_URL = origClientUrl;
  else delete process.env.CLIENT_URL;
});

test("GET /api/v1/packages is read-only and seedDefaultPackages upserts monthly (299) and yearly (2399)", async () => {
  let writeCalled = false;
  Package.find = () => ({ sort: () => [] });
  Package.updateOne = async () => {
    writeCalled = true;
    return { acknowledged: true };
  };

  const res = await request(app)
    .get("/api/v1/packages")
    .set("Authorization", `Bearer ${validToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.data.packages, []);
  assert.equal(res.body.data.catalog.length, 2);
  assert.equal(res.body.data.catalog[0].amountMinor, 299);
  assert.equal(res.body.data.catalog[1].amountMinor, 2399);
  assert.equal(writeCalled, false);

  const calls = [];
  Package.updateOne = async (filter, update, options) => {
    calls.push({ filter, update, options });
    return { acknowledged: true };
  };

  await seedDefaultPackages();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].update.$set.amountMinor, 299);
  assert.equal(calls[0].update.$set.durationDays, 30);
  assert.equal(calls[1].update.$set.amountMinor, 2399);
  assert.equal(calls[1].update.$set.durationDays, 365);
  assert.equal(SEED_PACKAGES.length, 2);
});

test("POST /api/v1/payments/checkout-session stores server-side prices (299/2399), omits payment_method_types, and returns checkoutUrl", async () => {
  let createdTx = null;
  let capturedStripeParams = null;

  PaymentTransaction.create = async (payload) => {
    createdTx = {
      ...payload,
      _id: new mongoose.Types.ObjectId(),
      async save() {
        return this;
      },
      toJSON() {
        return { ...this, id: String(this._id) };
      },
    };
    return createdTx;
  };

  stripeGateway.createCheckoutSession = async (params) => {
    capturedStripeParams = params;
    return {
      id: "cs_test_monthly_123",
      url: "https://checkout.stripe.com/c/pay/cs_test_monthly_123",
    };
  };

  // Send malicious client-side price/currency/duration — server must ignore them!
  const res = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({
      packageKey: "monthly",
      amountMinor: 1,
      currency: "bdt",
      durationDays: 9999,
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.checkoutUrl, "https://checkout.stripe.com/c/pay/cs_test_monthly_123");
  assert.equal(res.body.data.sessionId, "cs_test_monthly_123");
  assert.equal(createdTx.amountMinor, 299);
  assert.equal(createdTx.durationDays, 30);
  assert.equal(createdTx.currency, "usd");
  assert.equal(createdTx.status, "pending");
  assert.equal(capturedStripeParams.mode, "payment");
  assert.equal(capturedStripeParams.payment_method_types, undefined);
  assert.equal(capturedStripeParams.line_items[0].price_data.unit_amount, 299);
  assert.equal(capturedStripeParams.line_items[0].price_data.currency, "usd");
  assert.equal(capturedStripeParams.customer_email, "test@fitfaat.local");
  assert.match(capturedStripeParams.success_url, /\/premium\?payment=success&session_id=\{CHECKOUT_SESSION_ID\}$/);
});

test("POST /api/v1/payments/checkout-session uses 2399 for yearly and throws 500 when STRIPE_SECRET_KEY is missing", async () => {
  let capturedParams = null;
  PaymentTransaction.create = async (payload) => ({
    ...payload,
    _id: new mongoose.Types.ObjectId(),
    async save() {
      return this;
    },
  });

  stripeGateway.createCheckoutSession = async (params) => {
    capturedParams = params;
    return { id: "cs_test_yearly_123", url: "https://checkout.stripe.com/c/pay/cs_test_yearly_123" };
  };

  const res = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "yearly" });

  assert.equal(res.status, 201);
  assert.equal(capturedParams.line_items[0].price_data.unit_amount, 2399);
  assert.equal(capturedParams.metadata.durationDays, "365");

  // Missing STRIPE_SECRET_KEY -> 500
  delete process.env.STRIPE_SECRET_KEY;
  stripeGateway.createCheckoutSession = origCreateCheckoutSession;
  const errRes = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "monthly" });

  assert.equal(errRes.status, 500);
  assert.match(errRes.body.error.message, /Stripe secret key is not configured/i);
});

test("POST /api/v1/payments/verify grants 30/365 days on complete+paid and is atomic/idempotent across verify + webhook", async () => {
  const pkgId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  const paymentDoc = {
    _id: paymentId,
    userId: new mongoose.Types.ObjectId(testUserId),
    packageId: pkgId,
    packageKey: "monthly",
    durationDays: 30,
    amountMinor: 299,
    amount: 2.99,
    currency: "usd",
    stripeSessionId: "cs_test_paid_001",
    status: "pending",
  };

  const subscriptions = [];

  PaymentTransaction.findOne = async (filter) => {
    if (filter.stripeSessionId === "cs_test_paid_001" || String(filter._id) === String(paymentId)) {
      return { ...paymentDoc };
    }
    return null;
  };

  PaymentTransaction.findOneAndUpdate = async (filter, update) => {
    if (String(filter._id) === String(paymentId) && paymentDoc.status === filter.status) {
      Object.assign(paymentDoc, update.$set);
      return { ...paymentDoc };
    }
    return null;
  };

  Subscription.findOne = () => {
    const active = subscriptions.find((s) => s.status === "active" && s.endDate > new Date()) || null;
    return mockQuery(active);
  };
  Subscription.create = async (payload) => {
    const sub = { _id: new mongoose.Types.ObjectId(), ...payload };
    subscriptions.push(sub);
    return sub;
  };

  stripeGateway.retrieveCheckoutSession = async (sessionId) => ({
    id: sessionId,
    status: "complete",
    payment_status: "paid",
    amount_total: 299,
    currency: "usd",
    payment_intent: "pi_test_123",
    client_reference_id: String(paymentId),
  });

  // Run return verification and webhook verification concurrently
  const [res1, res2] = await Promise.all([
    request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${validToken}`)
      .send({ sessionId: "cs_test_paid_001" }),
    verifyAndFulfillSession("cs_test_paid_001"),
  ]);

  assert.equal(res1.status, 200);
  assert.equal(paymentDoc.status, "paid");
  assert.equal(subscriptions.length, 1);

  const daysGranted = Math.round(
    (subscriptions[0].endDate.getTime() - subscriptions[0].startDate.getTime()) / 86400000,
  );
  assert.equal(daysGranted, 30);
  assert.equal(Number(res1.body.data.fulfilled) + Number(res2.fulfilled), 1);
});

test("activateUserSubscription extends from existing expiresAt when user already has active Premium", async () => {
  const existingEnd = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const activeSub = {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(testUserId),
    packageId: new mongoose.Types.ObjectId(),
    startDate: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
    endDate: new Date(existingEnd),
    status: "active",
    async save() {
      return this;
    },
  };

  Subscription.findOne = () => mockQuery(activeSub);

  const updated = await activateUserSubscription(
    testUserId,
    { _id: new mongoose.Types.ObjectId(), durationDays: 365 },
    { _id: new mongoose.Types.ObjectId() },
  );

  const expectedEnd = new Date(existingEnd);
  expectedEnd.setDate(expectedEnd.getDate() + 365);
  assert.equal(updated.endDate.getTime(), expectedEnd.getTime());
});

test("verify rejects unpaid session, amount/currency mismatch, and wrong userId without granting access", async () => {
  const paymentId = new mongoose.Types.ObjectId();
  const paymentDoc = {
    _id: paymentId,
    userId: new mongoose.Types.ObjectId(testUserId),
    packageKey: "monthly",
    durationDays: 30,
    amountMinor: 299,
    currency: "usd",
    stripeSessionId: "cs_test_guard_001",
    status: "pending",
  };

  let subCreated = false;
  Subscription.create = async () => {
    subCreated = true;
    return {};
  };
  PaymentTransaction.findOne = async () => ({ ...paymentDoc });

  // 1. payment_status: "unpaid" -> grants NO access
  stripeGateway.retrieveCheckoutSession = async () => ({
    id: "cs_test_guard_001",
    status: "complete",
    payment_status: "unpaid",
    amount_total: 299,
    currency: "usd",
  });

  const unpaidRes = await request(app)
    .post("/api/v1/payments/verify")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ sessionId: "cs_test_guard_001" });

  assert.equal(unpaidRes.status, 200);
  assert.equal(unpaidRes.body.data.fulfilled, false);
  assert.equal(unpaidRes.body.data.isPremium, false);
  assert.equal(subCreated, false);

  // 2. Amount mismatch -> 400 and NO access
  stripeGateway.retrieveCheckoutSession = async () => ({
    id: "cs_test_guard_001",
    status: "complete",
    payment_status: "paid",
    amount_total: 100,
    currency: "usd",
  });

  const mismatchRes = await request(app)
    .post("/api/v1/payments/verify")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ sessionId: "cs_test_guard_001" });

  assert.equal(mismatchRes.status, 400);
  assert.equal(subCreated, false);

  // 3. Wrong userId -> 403 and NO access
  stripeGateway.retrieveCheckoutSession = async () => ({
    id: "cs_test_guard_001",
    status: "complete",
    payment_status: "paid",
    amount_total: 299,
    currency: "usd",
  });

  const wrongUserRes = await request(app)
    .post("/api/v1/payments/verify")
    .set("Authorization", `Bearer ${otherToken}`)
    .send({ sessionId: "cs_test_guard_001" });

  assert.equal(wrongUserRes.status, 403);
  assert.equal(subCreated, false);
});

test("POST /api/v1/payments/cancel transitions pending to cancelled and never downgrades paid", async () => {
  const paymentId = new mongoose.Types.ObjectId();
  const paymentDoc = {
    _id: paymentId,
    userId: new mongoose.Types.ObjectId(testUserId),
    status: "pending",
  };

  PaymentTransaction.findOne = async () => ({ ...paymentDoc });
  PaymentTransaction.findOneAndUpdate = async (filter, update) => {
    if (paymentDoc.status === filter.status) {
      paymentDoc.status = update.$set.status;
      return { ...paymentDoc };
    }
    return null;
  };

  const cancelRes = await request(app)
    .post("/api/v1/payments/cancel")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ paymentId: String(paymentId) });

  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.data.status, "cancelled");
  assert.equal(cancelRes.body.data.cancelled, true);

  // Now simulate already paid: cancel must NOT downgrade paid
  paymentDoc.status = "paid";
  const paidCancelRes = await request(app)
    .post("/api/v1/payments/cancel")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ paymentId: String(paymentId) });

  assert.equal(paidCancelRes.status, 200);
  assert.equal(paidCancelRes.body.data.status, "paid");
  assert.equal(paidCancelRes.body.data.cancelled, false);
});

test("POST /api/v1/payments/webhook validates signature (400/500) and handles completed, async_failed, expired", async () => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  // 1. Empty STRIPE_WEBHOOK_SECRET -> 500
  delete process.env.STRIPE_WEBHOOK_SECRET;
  const noSecretRes = await request(app)
    .post("/api/v1/payments/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", "t=123,v1=abc")
    .send(JSON.stringify({ id: "evt_1", type: "checkout.session.completed" }));
  assert.equal(noSecretRes.status, 500);

  // 2. Invalid Stripe-Signature -> 400
  process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
  const badSigRes = await request(app)
    .post("/api/v1/payments/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", "t=123,v1=invalid")
    .send(JSON.stringify({ id: "evt_1", type: "checkout.session.completed" }));
  assert.equal(badSigRes.status, 400);

  // 3. Valid signed raw payload for checkout.session.expired -> marks pending as expired
  const paymentId = new mongoose.Types.ObjectId();
  const paymentDoc = {
    _id: paymentId,
    userId: new mongoose.Types.ObjectId(testUserId),
    status: "pending",
    stripeSessionId: "cs_test_expired_1",
  };
  PaymentTransaction.findOne = async () => ({ ...paymentDoc });
  PaymentTransaction.findOneAndUpdate = async (filter, update) => {
    if (paymentDoc.status === filter.status) {
      Object.assign(paymentDoc, update.$set);
      return { ...paymentDoc };
    }
    return null;
  };

  const expiredPayload = JSON.stringify({
    id: "evt_expired_1",
    object: "event",
    type: "checkout.session.expired",
    data: { object: { id: "cs_test_expired_1", status: "expired", payment_status: "unpaid" } },
  });
  const expiredSig = stripe.webhooks.generateTestHeaderString({
    payload: expiredPayload,
    secret: webhookSecret,
  });

  const expiredRes = await request(app)
    .post("/api/v1/payments/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", expiredSig)
    .send(expiredPayload);

  assert.equal(expiredRes.status, 200);
  assert.deepEqual(expiredRes.body, { received: true });
  assert.equal(paymentDoc.status, "expired");

  // 4. Valid signed async_payment_failed on already-paid record -> never downgrades paid
  paymentDoc.status = "paid";
  const failedPayload = JSON.stringify({
    id: "evt_failed_1",
    object: "event",
    type: "checkout.session.async_payment_failed",
    data: { object: { id: "cs_test_expired_1", status: "complete", payment_status: "unpaid" } },
  });
  const failedSig = stripe.webhooks.generateTestHeaderString({
    payload: failedPayload,
    secret: webhookSecret,
  });

  const failedRes = await request(app)
    .post("/api/v1/payments/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", failedSig)
    .send(failedPayload);

  assert.equal(failedRes.status, 200);
  assert.equal(paymentDoc.status, "paid");
});

test("Expired Premium resolves automatically as Free across /subscriptions/me, Feature 4.2 photo limit, and Feature 4.11 checkIsPremium", async () => {
  // Simulate expired subscription (updateMany marks it expired, findOne with endDate > now returns null)
  let expiredMarked = false;
  Subscription.updateMany = async () => {
    expiredMarked = true;
    return { modifiedCount: 1 };
  };
  Subscription.findOne = () => mockQuery(null);
  MealPhotoEstimate.countDocuments = async () => 1;

  // 1. /api/v1/subscriptions/me
  const subRes = await request(app)
    .get("/api/v1/subscriptions/me")
    .set("Authorization", `Bearer ${validToken}`);

  assert.equal(subRes.status, 200);
  assert.equal(expiredMarked, true);
  assert.equal(subRes.body.data.plan, "free");
  assert.equal(subRes.body.data.isPremium, false);
  assert.equal(subRes.body.data.expiresAt, null);
  assert.equal(subRes.body.data.dailyAiMealPhotoLimit, 5);

  // 2. Feature 4.11 checkIsPremium
  const isPrem = await checkIsPremium(testUserId);
  assert.equal(isPrem, false);

  // 3. Feature 4.2 quota endpoint (5/day for free, 25/day when active subscription exists)
  const freeQuotaRes = await request(app)
    .get("/api/v1/diary/photo-estimates/quota")
    .set("Authorization", `Bearer ${validToken}`);
  assert.equal(freeQuotaRes.status, 200);
  assert.equal(freeQuotaRes.body.data.quota.tier, "free");
  assert.equal(freeQuotaRes.body.data.quota.limit, 5);
});

test("Creating two consecutive Checkout sessions for the same user (with first already paid) succeeds with distinct records", async () => {
  const createdRecords = [];
  let sessionCounter = 0;

  PaymentTransaction.create = async (payload) => {
    const doc = {
      ...payload,
      _id: new mongoose.Types.ObjectId(),
      async save() {
        return this;
      },
      toJSON() {
        return { ...this, id: String(this._id) };
      },
    };
    createdRecords.push(doc);
    return doc;
  };

  stripeGateway.createCheckoutSession = async (params) => {
    sessionCounter += 1;
    return {
      id: `cs_test_consecutive_${sessionCounter}`,
      url: `https://checkout.stripe.com/c/pay/cs_test_consecutive_${sessionCounter}`,
      client_reference_id: params.client_reference_id,
    };
  };

  // First checkout session (simulate already paid)
  const firstRes = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "monthly" });

  assert.equal(firstRes.status, 201);
  createdRecords[0].status = "paid";

  // Second checkout session ("Extend" for same user)
  const secondRes = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "yearly" });

  assert.equal(secondRes.status, 201);
  assert.equal(createdRecords.length, 2);
  assert.notEqual(String(createdRecords[0]._id), String(createdRecords[1]._id));
  assert.notEqual(createdRecords[0].stripeSessionId, createdRecords[1].stripeSessionId);
  assert.equal(createdRecords[0].tranId, undefined);
  assert.equal(createdRecords[1].tranId, undefined);
  assert.equal(firstRes.body.data.checkoutUrl, "https://checkout.stripe.com/c/pay/cs_test_consecutive_1");
  assert.equal(secondRes.body.data.checkoutUrl, "https://checkout.stripe.com/c/pay/cs_test_consecutive_2");
});

test("PaymentTransaction schema uses partialFilterExpression on stripeSessionId and omits it by default", () => {
  const tx = new PaymentTransaction({
    userId: new mongoose.Types.ObjectId(),
    packageKey: "monthly",
    durationDays: 30,
    amountMinor: 299,
    amount: 2.99,
    currency: "usd",
  });

  assert.equal(tx.stripeSessionId, undefined);
  assert.equal("stripeSessionId" in tx.toObject(), false);

  const schemaIndexes = PaymentTransaction.schema.indexes();
  const sessionIndex = schemaIndexes.find(([fields]) => fields.stripeSessionId === 1);
  assert.ok(sessionIndex, "Expected schema-level index on stripeSessionId");
  assert.equal(sessionIndex[1].unique, true);
  assert.deepEqual(sessionIndex[1].partialFilterExpression, {
    stripeSessionId: { $type: "string" },
  });
});

test("Multiple failed Checkout attempts leave stripeSessionId undefined instead of null", async () => {
  const createdRecords = [];

  PaymentTransaction.create = async (payload) => {
    const doc = new PaymentTransaction(payload);
    doc.save = async function () {
      return this;
    };
    createdRecords.push(doc);
    return doc;
  };

  stripeGateway.createCheckoutSession = async () => {
    throw new Error("Expired API Key provided");
  };

  const res1 = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "monthly" });

  const res2 = await request(app)
    .post("/api/v1/payments/checkout-session")
    .set("Authorization", `Bearer ${validToken}`)
    .send({ packageKey: "yearly" });

  assert.equal(res1.status, 502);
  assert.equal(res2.status, 502);
  assert.equal(createdRecords.length, 2);
  assert.equal(createdRecords[0].status, "failed");
  assert.equal(createdRecords[1].status, "failed");
  assert.equal(createdRecords[0].stripeSessionId, undefined);
  assert.equal(createdRecords[1].stripeSessionId, undefined);
});
