import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { Subscription } from "../subscriptions/subscription.model.js";
import { getUserEntitlement } from "../subscriptions/subscription.service.js";
import { PaymentTransaction } from "./paymentTransaction.model.js";
import { stripeGateway } from "./stripe.service.js";

/**
 * Drops legacy payment indexes (`tranId_1` from SSLCOMMERZ, or an older
 * `stripeSessionId_1` index without `partialFilterExpression`) and ensures
 * the partial unique index on `stripeSessionId` is synced.
 */
export async function dropLegacyPaymentIndexes() {
  try {
    const indexes = await PaymentTransaction.collection.indexes();
    if (indexes.some((idx) => idx.name === "tranId_1")) {
      await PaymentTransaction.collection.dropIndex("tranId_1");
    }
    const oldSessionIdx = indexes.find(
      (idx) => idx.name === "stripeSessionId_1" && !idx.partialFilterExpression,
    );
    if (oldSessionIdx) {
      await PaymentTransaction.collection.dropIndex("stripeSessionId_1");
      await PaymentTransaction.syncIndexes();
    }
  } catch {
    // Collection may not exist yet on a brand-new database.
  }
}

/**
 * Reusable helper to activate or extend a user's subscription.
 * When a user already has an active, non-expired subscription, extend its endDate
 * by packageInfo.durationDays; otherwise create a new active Subscription starting now.
 */
export async function activateUserSubscription(userId, packageInfo, transactionDoc) {
  const now = new Date();
  const durationDays = Number(packageInfo?.durationDays);
  if (!Number.isFinite(durationDays) || durationDays < 1) {
    throw new ApiError(400, "Invalid package duration");
  }

  const activeSub = await Subscription.findOne({
    userId,
    status: "active",
    endDate: { $gt: now },
  }).sort({ endDate: -1 });

  if (activeSub) {
    const currentEnd = new Date(activeSub.endDate);
    currentEnd.setDate(currentEnd.getDate() + durationDays);
    activeSub.endDate = currentEnd;
    if (packageInfo?._id) {
      activeSub.packageId = packageInfo._id;
    }
    if (transactionDoc?._id) {
      activeSub.transactionId = transactionDoc._id;
    }
    await activeSub.save();
    return activeSub;
  }

  await Subscription.updateMany(
    { userId, status: "active", endDate: { $lte: now } },
    { $set: { status: "expired" } },
  );

  const startDate = now;
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + durationDays);

  const newSub = await Subscription.create({
    userId,
    packageId: packageInfo?._id,
    transactionId: transactionDoc?._id || undefined,
    startDate,
    endDate,
    status: "active",
  });

  return newSub;
}

async function findPaymentRecordForSession(session) {
  if (session?.id) {
    const bySession = await PaymentTransaction.findOne({ stripeSessionId: session.id });
    if (bySession) return bySession;
  }

  const fallbackId = session?.client_reference_id || session?.metadata?.paymentId;
  if (fallbackId && mongoose.Types.ObjectId.isValid(fallbackId)) {
    const byId = await PaymentTransaction.findOne({ _id: fallbackId });
    if (byId) return byId;
  }

  return null;
}

/**
 * Shared idempotent fulfillment helper used by both:
 * - Authenticated return verification endpoint
 * - Stripe webhook handler
 */
export async function verifyAndFulfillSession(sessionId, options = {}) {
  if (!sessionId || typeof sessionId !== "string" || !sessionId.trim()) {
    throw new ApiError(400, "Validation failed", { sessionId: "sessionId is required" });
  }

  const session = await stripeGateway.retrieveCheckoutSession(sessionId.trim());
  if (!session) {
    throw new ApiError(404, "Stripe Checkout session not found");
  }

  const paymentRecord = await findPaymentRecordForSession(session);
  if (!paymentRecord) {
    throw new ApiError(404, "Payment record not found");
  }

  if (options.userId && String(paymentRecord.userId) !== String(options.userId)) {
    throw new ApiError(403, "You do not have permission to verify this payment");
  }

  // Only grant access when BOTH session.status === "complete" AND session.payment_status === "paid"
  if (session.status !== "complete" || session.payment_status !== "paid") {
    if (session.status === "expired" && paymentRecord.status === "pending") {
      await PaymentTransaction.findOneAndUpdate(
        { _id: paymentRecord._id, status: "pending" },
        {
          $set: {
            status: "expired",
            rawStatus: session.status,
            paymentStatus: session.payment_status || null,
            verifiedAt: new Date(),
          },
        },
        { new: true },
      );
    }

    const latest = (await PaymentTransaction.findOne({ _id: paymentRecord._id })) || paymentRecord;
    const entitlement = await getUserEntitlement(paymentRecord.userId);
    return {
      fulfilled: false,
      alreadyProcessed: latest.status !== "pending",
      payment: latest,
      subscription: entitlement.subscription,
      entitlement,
      sessionStatus: session.status,
      paymentStatus: session.payment_status,
    };
  }

  // Verify amount_total and currency against server-side payment record
  const sessionCurrency = typeof session.currency === "string" ? session.currency.toLowerCase() : "";
  if (
    session.amount_total !== paymentRecord.amountMinor ||
    sessionCurrency !== paymentRecord.currency.toLowerCase()
  ) {
    throw new ApiError(400, "Payment amount or currency does not match expected package price");
  }

  const paidAt = new Date();
  const stripePaymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id || null;

  // Atomic idempotency: only the call that transitions pending -> paid grants Premium
  const updatedPayment = await PaymentTransaction.findOneAndUpdate(
    { _id: paymentRecord._id, status: "pending" },
    {
      $set: {
        status: "paid",
        stripeSessionId: session.id,
        stripePaymentIntentId,
        paidAt,
        verifiedAt: paidAt,
        rawStatus: session.status,
        paymentStatus: session.payment_status,
      },
    },
    { new: true },
  );

  if (!updatedPayment) {
    const existing = (await PaymentTransaction.findOne({ _id: paymentRecord._id })) || paymentRecord;
    const entitlement = await getUserEntitlement(paymentRecord.userId);
    return {
      fulfilled: false,
      alreadyProcessed: true,
      payment: existing,
      subscription: entitlement.subscription,
      entitlement,
      sessionStatus: session.status,
      paymentStatus: session.payment_status,
    };
  }

  const subscription = await activateUserSubscription(
    updatedPayment.userId,
    { _id: updatedPayment.packageId, durationDays: updatedPayment.durationDays },
    updatedPayment,
  );
  const entitlement = await getUserEntitlement(updatedPayment.userId);

  return {
    fulfilled: true,
    alreadyProcessed: false,
    payment: updatedPayment,
    subscription,
    entitlement,
    sessionStatus: session.status,
    paymentStatus: session.payment_status,
  };
}

/**
 * Marks a still-pending payment as failed or expired (never downgrades paid).
 */
export async function markPendingSessionTerminalStatus(session, targetStatus) {
  if (!["failed", "expired", "cancelled"].includes(targetStatus)) {
    return null;
  }

  const paymentRecord = await findPaymentRecordForSession(session);
  if (!paymentRecord) return null;

  return PaymentTransaction.findOneAndUpdate(
    { _id: paymentRecord._id, status: "pending" },
    {
      $set: {
        status: targetStatus,
        rawStatus: session?.status || null,
        paymentStatus: session?.payment_status || null,
        verifiedAt: new Date(),
      },
    },
    { new: true },
  );
}
