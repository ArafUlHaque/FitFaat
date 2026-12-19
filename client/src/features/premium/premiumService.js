import { apiRequest } from "@/services/api.js";

export function getPackages() {
  return apiRequest("/packages");
}

export function getMySubscription() {
  return apiRequest("/subscriptions/me");
}

/**
 * Sends only { packageKey } — server determines price, currency, and duration.
 */
export function createCheckoutSession(packageKey) {
  return apiRequest("/payments/checkout-session", {
    method: "POST",
    body: { packageKey },
  });
}

export function verifyPayment(sessionId) {
  return apiRequest("/payments/verify", {
    method: "POST",
    body: { sessionId },
  });
}

export function cancelPayment({ paymentId, sessionId } = {}) {
  return apiRequest("/payments/cancel", {
    method: "POST",
    body: { paymentId, sessionId },
  });
}

export function getPaymentHistory() {
  return apiRequest("/payments/history");
}
