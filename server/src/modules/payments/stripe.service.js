import Stripe from "stripe";
import { ApiError } from "../../utils/ApiError.js";

let cachedClient = null;
let cachedSecretKey = null;

export function getStripeSecretKey() {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key) {
    throw new ApiError(500, "Stripe secret key is not configured");
  }
  return key;
}

export function getStripeWebhookSecret() {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    throw new ApiError(500, "Stripe webhook secret is not configured");
  }
  return secret;
}

export function getStripeClient() {
  const key = getStripeSecretKey();
  if (!cachedClient || cachedSecretKey !== key) {
    cachedClient = new Stripe(key);
    cachedSecretKey = key;
  }
  return cachedClient;
}

/**
 * Gateway wrapper object so automated tests can mock individual Stripe calls
 * without making live network requests.
 */
export const stripeGateway = {
  async createCheckoutSession(params) {
    const stripe = getStripeClient();
    return stripe.checkout.sessions.create(params);
  },

  async retrieveCheckoutSession(sessionId) {
    const stripe = getStripeClient();
    return stripe.checkout.sessions.retrieve(sessionId);
  },

  constructWebhookEvent(rawBody, signature) {
    const webhookSecret = getStripeWebhookSecret();
    if (!signature || typeof signature !== "string") {
      throw new ApiError(400, "Missing Stripe-Signature header");
    }
    const stripe = getStripeClient();
    try {
      return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new ApiError(400, "Invalid Stripe webhook signature");
    }
  },
};
