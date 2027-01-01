import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";

const paymentTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    packageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Package",
      default: null,
    },
    packageKey: {
      type: String,
      enum: ["monthly", "yearly"],
      required: true,
    },
    durationDays: {
      type: Number,
      required: true,
      min: 1,
    },
    amountMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "usd",
      lowercase: true,
      trim: true,
    },
    gateway: {
      type: String,
      default: "STRIPE_CHECKOUT",
      trim: true,
    },
    stripeSessionId: {
      type: String,
      default: undefined,
      trim: true,
    },
    stripePaymentIntentId: {
      type: String,
      default: null,
      trim: true,
    },
    rawStatus: {
      type: String,
      default: null,
      trim: true,
    },
    paymentStatus: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "expired"],
      default: "pending",
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
  },
);

paymentTransactionSchema.index(
  { stripeSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripeSessionId: { $type: "string" } },
  },
);

export const PaymentTransaction = mongoose.model("PaymentTransaction", paymentTransactionSchema);
