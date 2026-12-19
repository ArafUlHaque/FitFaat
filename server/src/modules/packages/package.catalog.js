export const PREMIUM_FEATURES = [
  "Higher daily limit for AI meal photo estimates",
  "Weekly review suggestions with explanations",
];

export const FREE_DAILY_MEAL_PHOTO_LIMIT = 5;
export const PREMIUM_DAILY_MEAL_PHOTO_LIMIT = 25;

export function getStripeCurrency() {
  const raw = (process.env.STRIPE_CURRENCY || "usd").trim().toLowerCase();
  return raw || "usd";
}

export function getClientUrl() {
  const raw = (process.env.CLIENT_URL || process.env.CLIENT_ORIGIN || "http://localhost:5173").trim();
  return raw.replace(/\/+$/, "") || "http://localhost:5173";
}

/**
 * Single source of truth for server-side package pricing & durations.
 * Never trust client-sent amounts, currencies, or durations.
 */
export const PACKAGE_CATALOG = Object.freeze({
  monthly: Object.freeze({
    code: "monthly",
    packageKey: "monthly",
    name: "Monthly Premium",
    description: "30 days of FitFaat Premium access",
    durationDays: 30,
    amountMinor: 299,
    price: 2.99,
    effectiveMonthlyAmountMinor: 299,
    effectiveMonthlyPrice: 2.99,
    savingsPercent: 0,
    billingInterval: "month",
    features: PREMIUM_FEATURES,
  }),
  yearly: Object.freeze({
    code: "yearly",
    packageKey: "yearly",
    name: "Yearly Premium",
    description: "365 days of FitFaat Premium access",
    durationDays: 365,
    amountMinor: 2399,
    price: 23.99,
    effectiveMonthlyAmountMinor: Math.round(2399 / 12),
    effectiveMonthlyPrice: Number((23.99 / 12).toFixed(2)),
    savingsPercent: Math.round((1 - 2399 / (299 * 12)) * 100),
    billingInterval: "year",
    features: PREMIUM_FEATURES,
  }),
});

export function getCatalogPackage(packageKey) {
  if (typeof packageKey !== "string") return null;
  const key = packageKey.trim().toLowerCase();
  return PACKAGE_CATALOG[key] || null;
}

export function formatPackageResponse(pkgDoc, currency = getStripeCurrency()) {
  const raw = typeof pkgDoc?.toJSON === "function" ? pkgDoc.toJSON() : { ...pkgDoc };
  const catalog = getCatalogPackage(raw.code);
  if (!catalog) return raw;

  return {
    ...raw,
    name: catalog.name,
    code: catalog.code,
    packageKey: catalog.packageKey,
    description: catalog.description,
    price: catalog.price,
    amountMinor: catalog.amountMinor,
    currency,
    durationDays: catalog.durationDays,
    effectiveMonthlyAmountMinor: catalog.effectiveMonthlyAmountMinor,
    effectiveMonthlyPrice: catalog.effectiveMonthlyPrice,
    savingsPercent: catalog.savingsPercent,
    billingInterval: catalog.billingInterval,
    features: [...catalog.features],
  };
}

export function getAllCatalogPackages(currency = getStripeCurrency()) {
  return [PACKAGE_CATALOG.monthly, PACKAGE_CATALOG.yearly].map((item) => ({
    ...item,
    currency,
    features: [...item.features],
  }));
}
