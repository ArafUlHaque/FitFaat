import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { Package } from "../packages/package.model.js";
import {
  getCatalogPackage,
  getClientUrl,
  getStripeCurrency,
} from "../packages/package.catalog.js";
import { PaymentTransaction } from "./paymentTransaction.model.js";
import {
  activateUserSubscription,
  markPendingSessionTerminalStatus,
  verifyAndFulfillSession,
} from "./payment.service.js";
import { stripeGateway } from "./stripe.service.js";

export { activateUserSubscription, verifyAndFulfillSession };

// POST /api/v1/payments/checkout-session (and /initiate alias)
export async function createCheckoutSession(req, res) {
  const body = req.body || {};
  const { packageId, packageKey, code, packageCode } = body;

  let resolvedKey = null;
  let pkgDoc = null;

  const rawKey = packageKey || code || packageCode;
  if (typeof rawKey === "string" && rawKey.trim().length > 0) {
    resolvedKey = rawKey.trim().toLowerCase();
  }

  if (packageId && mongoose.Types.ObjectId.isValid(packageId)) {
    pkgDoc = await Package.findById(packageId);
    if (!resolvedKey && pkgDoc?.isActive) {
      resolvedKey = pkgDoc.code;
    }
  }

  const catalog = getCatalogPackage(resolvedKey);
  if (!catalog) {
    throw new ApiError(400, "Validation failed", {
      package: "A valid packageKey ('monthly' or 'yearly') is required",
    });
  }

  if (!pkgDoc) {
    pkgDoc = await Package.findOne({ code: catalog.code, isActive: true });
  }

  const currency = getStripeCurrency();
  const clientUrl = getClientUrl();

  const payment = await PaymentTransaction.create({
    userId: req.user._id,
    packageId: pkgDoc?._id || null,
    packageKey: catalog.packageKey,
    durationDays: catalog.durationDays,
    amountMinor: catalog.amountMinor,
    amount: catalog.price,
    currency,
    gateway: "STRIPE_CHECKOUT",
    status: "pending",
  });

  let session;
  try {
    session = await stripeGateway.createCheckoutSession({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency,
            unit_amount: catalog.amountMinor,
            product_data: {
              name: catalog.name,
              description: catalog.description,
            },
          },
          quantity: 1,
        },
      ],
      client_reference_id: String(payment._id),
      customer_email: req.user.email || undefined,
      metadata: {
        paymentId: String(payment._id),
        userId: String(req.user._id),
        packageKey: catalog.packageKey,
        durationDays: String(catalog.durationDays),
      },
      success_url: `${clientUrl}/premium?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/premium?payment=cancelled&payment_id=${payment._id}`,
    });
  } catch (err) {
    payment.status = "failed";
    payment.verifiedAt = new Date();
    await payment.save();
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, "Unable to create Stripe Checkout session");
  }

  payment.stripeSessionId = session.id;
  await payment.save();

  res.status(201).json({
    success: true,
    data: {
      checkoutUrl: session.url,
      sessionId: session.id,
      paymentId: payment._id,
      payment,
      package: {
        ...catalog,
        currency,
      },
    },
  });
}

// POST /api/v1/payments/verify
export async function verifyPayment(req, res) {
  const rawSessionId = req.body?.sessionId ?? req.body?.session_id;
  if (!rawSessionId || typeof rawSessionId !== "string" || !rawSessionId.trim()) {
    throw new ApiError(400, "Validation failed", {
      sessionId: "sessionId is required and must be a string",
    });
  }

  const result = await verifyAndFulfillSession(rawSessionId.trim(), {
    userId: req.user._id,
  });

  res.json({
    success: true,
    data: {
      status: result.payment.status,
      fulfilled: result.fulfilled,
      alreadyProcessed: result.alreadyProcessed,
      plan: result.entitlement.plan,
      isPremium: result.entitlement.isPremium,
      expiresAt: result.entitlement.expiresAt,
      dailyAiMealPhotoLimit: result.entitlement.dailyAiMealPhotoLimit,
      payment: result.payment,
      subscription: result.subscription,
    },
  });
}

// POST /api/v1/payments/cancel
export async function cancelPayment(req, res) {
  const rawPaymentId = req.body?.paymentId ?? req.body?.payment_id;
  const rawSessionId = req.body?.sessionId ?? req.body?.session_id;

  let payment = null;
  if (rawPaymentId && typeof rawPaymentId === "string" && mongoose.Types.ObjectId.isValid(rawPaymentId.trim())) {
    payment = await PaymentTransaction.findOne({ _id: rawPaymentId.trim() });
  } else if (rawSessionId && typeof rawSessionId === "string" && rawSessionId.trim()) {
    payment = await PaymentTransaction.findOne({ stripeSessionId: rawSessionId.trim() });
  } else {
    throw new ApiError(400, "Validation failed", {
      paymentId: "A valid paymentId or sessionId is required",
    });
  }

  if (!payment) {
    throw new ApiError(404, "Payment record not found");
  }

  if (String(payment.userId) !== String(req.user._id)) {
    throw new ApiError(403, "You do not have permission to cancel this payment");
  }

  // Only transition still-pending records to cancelled; never downgrade paid records.
  const updated = await PaymentTransaction.findOneAndUpdate(
    { _id: payment._id, userId: req.user._id, status: "pending" },
    { $set: { status: "cancelled", verifiedAt: new Date() } },
    { new: true },
  );

  const finalRecord = updated || payment;

  res.json({
    success: true,
    data: {
      status: finalRecord.status,
      cancelled: Boolean(updated),
      payment: finalRecord,
    },
  });
}

// POST /api/v1/payments/webhook (raw body, Stripe signature verified)
export async function handleStripeWebhook(req, res) {
  const signature = req.headers["stripe-signature"];
  const event = stripeGateway.constructWebhookEvent(req.body, signature);

  const session = event?.data?.object;

  switch (event?.type) {
    case "checkout.session.completed":
      if (session?.payment_status === "paid") {
        await verifyAndFulfillSession(session.id);
      }
      break;
    case "checkout.session.async_payment_succeeded":
      if (session?.id) {
        await verifyAndFulfillSession(session.id);
      }
      break;
    case "checkout.session.async_payment_failed":
      if (session) {
        await markPendingSessionTerminalStatus(session, "failed");
      }
      break;
    case "checkout.session.expired":
      if (session) {
        await markPendingSessionTerminalStatus(session, "expired");
      }
      break;
    default:
      break;
  }

  res.status(200).json({ received: true });
}

// GET /api/v1/payments/history
export async function getPaymentHistory(req, res) {
  const transactions = await PaymentTransaction.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .populate("packageId", "name code price amountMinor currency durationDays features");

  res.json({
    success: true,
    data: { transactions },
  });
}
