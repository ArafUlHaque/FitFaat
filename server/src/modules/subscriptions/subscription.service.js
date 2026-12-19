import { Subscription } from "./subscription.model.js";
import {
  formatPackageResponse,
  FREE_DAILY_MEAL_PHOTO_LIMIT,
  getAllCatalogPackages,
  getStripeCurrency,
  PREMIUM_DAILY_MEAL_PHOTO_LIMIT,
} from "../packages/package.catalog.js";

/**
 * Marks any active subscriptions whose endDate <= now as expired,
 * then checks if the user has a currently active subscription.
 * Note: intentionally avoids .populate() so lightweight test mocks work cleanly.
 */
export async function checkIsPremium(userId, now = new Date()) {
  await Subscription.updateMany(
    { userId, status: "active", endDate: { $lte: now } },
    { $set: { status: "expired" } },
  );

  const activeSub = await Subscription.findOne({
    userId,
    status: "active",
    endDate: { $gt: now },
  })
    .sort({ endDate: -1 })
    .lean();

  return Boolean(activeSub);
}

/**
 * Single source-of-truth entitlement resolver.
 * Automatically resolves expired users (!expiresAt || expiresAt <= now) as Free.
 */
export async function getUserEntitlement(userId, now = new Date()) {
  await Subscription.updateMany(
    { userId, status: "active", endDate: { $lte: now } },
    { $set: { status: "expired" } },
  );

  const activeSub = await Subscription.findOne({
    userId,
    status: "active",
    endDate: { $gt: now },
  })
    .sort({ endDate: -1 })
    .populate("packageId", "name code price amountMinor currency durationDays features");

  const currency = getStripeCurrency();

  if (!activeSub || !activeSub.endDate || activeSub.endDate <= now) {
    return {
      plan: "free",
      isPremium: false,
      subscription: null,
      package: null,
      startDate: null,
      endDate: null,
      expiresAt: null,
      daysRemaining: 0,
      dailyAiMealPhotoLimit: FREE_DAILY_MEAL_PHOTO_LIMIT,
      packages: getAllCatalogPackages(currency),
    };
  }

  const diffMs = activeSub.endDate.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const pkg = activeSub.packageId ? formatPackageResponse(activeSub.packageId, currency) : null;
  const plan = pkg?.code || "monthly";

  return {
    plan,
    isPremium: true,
    subscription: activeSub,
    package: pkg,
    startDate: activeSub.startDate,
    endDate: activeSub.endDate,
    expiresAt: activeSub.endDate,
    daysRemaining,
    dailyAiMealPhotoLimit: PREMIUM_DAILY_MEAL_PHOTO_LIMIT,
    packages: getAllCatalogPackages(currency),
  };
}
