import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { Package } from "../packages/package.model.js";
import { PaymentTransaction } from "./paymentTransaction.model.js";
import { activateUserSubscription } from "./payment.service.js";

export { activateUserSubscription };

const SSLCOMMERZ_SESSION_URL = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const SSLCOMMERZ_VALIDATION_URL = "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";

// POST /api/v1/payments/initiate or /api/payments/initiate
export async function initiatePayment(req, res) {
  const body = req.body || {};
  const { packageId, code, packageCode } = body;

  let pkg = null;
  if (packageId) {
    if (mongoose.Types.ObjectId.isValid(packageId)) {
      pkg = await Package.findById(packageId);
    }
  }

  const rawCode = code || packageCode;
  if (!pkg && typeof rawCode === "string" && rawCode.trim().length > 0) {
    pkg = await Package.findOne({
      code: rawCode.trim().toLowerCase(),
      isActive: true,
    });
  }

  if (!pkg || !pkg.isActive) {
    throw new ApiError(400, "Validation failed", {
      package: "A valid, active packageId or package code is required",
    });
  }

  const tranId = `SSLCZ_TEST_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
  const currency = pkg.currency || "BDT";
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePasswd = process.env.SSLCOMMERZ_STORE_PASSWD;

  let gatewayPageUrl;

  if (storeId && storePasswd) {
    const payload = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePasswd,
      total_amount: String(pkg.price),
      currency,
      tran_id: tranId,
      success_url: `${env.clientOrigin}/payment/success?tran_id=${encodeURIComponent(tranId)}`,
      fail_url: `${env.clientOrigin}/payment/fail?tran_id=${encodeURIComponent(tranId)}`,
      cancel_url: `${env.clientOrigin}/payment/cancel?tran_id=${encodeURIComponent(tranId)}`,
      emi_option: "0",
      cus_name: req.user.name || "FitFaat User",
      cus_email: req.user.email || "user@fitfaat.local",
      cus_add1: "Dhaka",
      cus_city: "Dhaka",
      cus_country: "Bangladesh",
      cus_phone: "01700000000",
      shipping_method: "NO",
      product_name: pkg.name,
      product_category: "Subscription",
      product_profile: "non-physical-goods",
    });

    let sessionRes;
    try {
      sessionRes = await fetch(SSLCOMMERZ_SESSION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: payload.toString(),
      });
    } catch {
      throw new ApiError(502, "Unable to reach SSLCOMMERZ payment gateway");
    }

    if (!sessionRes.ok) {
      throw new ApiError(502, "SSLCOMMERZ session initialization failed");
    }

    const sessionData = await sessionRes.json();
    if (sessionData?.status !== "SUCCESS" || !sessionData?.GatewayPageURL) {
      throw new ApiError(
        502,
        sessionData?.failedreason || "SSLCOMMERZ did not return a GatewayPageURL",
      );
    }

    gatewayPageUrl = sessionData.GatewayPageURL;
  } else if (process.env.NODE_ENV === "test") {
    gatewayPageUrl = `/sandbox/sslcommerz?tranId=${tranId}`;
  } else {
    throw new ApiError(500, "SSLCOMMERZ credentials are not configured");
  }

  const transaction = await PaymentTransaction.create({
    userId: req.user._id,
    packageId: pkg._id,
    tranId,
    amount: pkg.price,
    currency,
    gateway: "SSLCOMMERZ_SANDBOX",
    status: "pending",
  });

  res.status(201).json({
    success: true,
    data: {
      transaction,
      package: pkg,
      GatewayPageURL: gatewayPageUrl,
      gatewayUrl: gatewayPageUrl,
    },
  });
}

// POST /api/v1/payments/verify or /api/payments/verify
export async function verifyPayment(req, res) {
  const rawTranId = req.body?.tran_id ?? req.body?.tranId;
  const rawValId = req.body?.val_id ?? req.body?.valId;

  const fieldErrors = {};
  if (!rawTranId || typeof rawTranId !== "string" || !rawTranId.trim()) {
    fieldErrors.tran_id = "tran_id is required and must be a string";
  }
  if (!rawValId || typeof rawValId !== "string" || !rawValId.trim()) {
    fieldErrors.val_id = "val_id is required and must be a string";
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw new ApiError(400, "Validation failed", fieldErrors);
  }

  const tranId = rawTranId.trim();
  const valId = rawValId.trim();

  const existingTx = await PaymentTransaction.findOne({ tranId });
  if (!existingTx) {
    throw new ApiError(404, "Transaction not found");
  }

  if (existingTx.userId.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You do not have permission to verify this transaction");
  }

  if (existingTx.status !== "pending") {
    throw new ApiError(
      409,
      `Transaction has already been processed with status '${existingTx.status}'`,
    );
  }

  // Atomically claim the pending transaction to prevent concurrent/duplicate double-grants
  const claimedTx = await PaymentTransaction.findOneAndUpdate(
    { tranId, userId: req.user._id, status: "pending" },
    { $set: { status: "processing" } },
    { new: true },
  );

  if (!claimedTx) {
    throw new ApiError(409, "Transaction is already being processed or has been completed");
  }

  const markFailed = async () => {
    claimedTx.status = "failed";
    claimedTx.valId = valId;
    claimedTx.verifiedAt = new Date();
    await claimedTx.save();
  };

  try {
    const pkg = await Package.findById(claimedTx.packageId);
    if (!pkg) {
      await markFailed();
      throw new ApiError(404, "Associated package not found");
    }

    const storeId =
      process.env.SSLCOMMERZ_STORE_ID || (process.env.NODE_ENV === "test" ? "test_store" : "");
    const storePasswd =
      process.env.SSLCOMMERZ_STORE_PASSWD || (process.env.NODE_ENV === "test" ? "test_passwd" : "");

    if (!storeId || !storePasswd) {
      await markFailed();
      throw new ApiError(500, "SSLCOMMERZ credentials are not configured");
    }

    const validationUrl = new URL(SSLCOMMERZ_VALIDATION_URL);
    validationUrl.searchParams.set("val_id", valId);
    validationUrl.searchParams.set("store_id", storeId);
    validationUrl.searchParams.set("store_passwd", storePasswd);
    validationUrl.searchParams.set("format", "json");

    let valRes;
    try {
      valRes = await fetch(validationUrl.toString());
    } catch {
      await markFailed();
      throw new ApiError(502, "Unable to reach SSLCOMMERZ validation API");
    }

    if (!valRes.ok) {
      await markFailed();
      throw new ApiError(502, "SSLCOMMERZ validation request failed");
    }

    const valData = await valRes.json();
    const isValidStatus = valData?.status === "VALID" || valData?.status === "VALIDATED";
    const isTranMatch = valData?.tran_id === claimedTx.tranId;
    const isAmountMatch =
      valData?.amount !== undefined &&
      valData?.amount !== null &&
      Math.abs(Number(valData.amount) - Number(claimedTx.amount)) < 0.01;

    if (!isValidStatus || !isTranMatch || !isAmountMatch) {
      await markFailed();
      throw new ApiError(400, "Payment validation failed or transaction details do not match", {
        status: valData?.status || "INVALID",
      });
    }

    claimedTx.status = "success";
    claimedTx.valId = valData.val_id || valId;
    claimedTx.verifiedAt = new Date();

    const subscription = await activateUserSubscription(req.user._id, pkg, claimedTx);
    await claimedTx.save();

    res.json({
      success: true,
      data: {
        transaction: claimedTx,
        subscription,
      },
    });
  } catch (err) {
    if (!(err instanceof ApiError)) {
      await markFailed();
    }
    throw err;
  }
}

// GET /api/v1/payments/history or /api/payments/history
export async function getPaymentHistory(req, res) {
  const transactions = await PaymentTransaction.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .populate("packageId", "name code price currency durationDays features");

  res.json({
    success: true,
    data: {
      transactions,
    },
  });
}
