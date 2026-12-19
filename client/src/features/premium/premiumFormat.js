const PLAN_LABELS = {
  free: "Free",
  monthly: "Monthly",
  yearly: "Yearly",
};

export function formatPlanLabel(plan) {
  const key = typeof plan === "string" ? plan.trim().toLowerCase() : "free";
  return PLAN_LABELS[key] || "Free";
}

export function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return "$0";
  return `$${num.toFixed(2)}`;
}

export function formatUsdFromMinor(amountMinor, fallbackAmount = 0) {
  if (Number.isFinite(Number(amountMinor))) {
    return formatUsd(Number(amountMinor) / 100);
  }
  return formatUsd(fallbackAmount);
}

export function formatDateShort(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const DEFAULT_PAID_TIERS = [
  {
    packageKey: "monthly",
    name: "Monthly Premium",
    amountMinor: 299,
    price: 2.99,
    durationDays: 30,
    effectiveMonthlyPrice: 2.99,
    savingsPercent: 0,
    features: [
      "25 AI meal photo estimates per day",
      "Weekly review suggestions with explanations",
    ],
  },
  {
    packageKey: "yearly",
    name: "Yearly Premium",
    amountMinor: 2399,
    price: 23.99,
    durationDays: 365,
    effectiveMonthlyPrice: 2.0,
    savingsPercent: 33,
    features: [
      "25 AI meal photo estimates per day",
      "Weekly review suggestions with explanations",
    ],
  },
];

export function buildPackageTiers(packagesData, subscriptionData) {
  const serverCatalog =
    (Array.isArray(packagesData?.catalog) && packagesData.catalog.length > 0 && packagesData.catalog) ||
    (Array.isArray(packagesData?.packages) && packagesData.packages.length > 0 && packagesData.packages) ||
    (Array.isArray(subscriptionData?.packages) && subscriptionData.packages.length > 0 && subscriptionData.packages) ||
    DEFAULT_PAID_TIERS;

  const paidMap = new Map();
  for (const item of serverCatalog) {
    const key = (item.packageKey || item.code || "").toLowerCase();
    if (key === "monthly" || key === "yearly") {
      paidMap.set(key, item);
    }
  }

  const monthly = paidMap.get("monthly") || DEFAULT_PAID_TIERS[0];
  const yearly = paidMap.get("yearly") || DEFAULT_PAID_TIERS[1];

  return [
    {
      packageKey: "free",
      name: "Free",
      priceLabel: "$0",
      periodLabel: "Forever",
      durationDays: null,
      features: [
        "5 AI meal photo estimates per day",
        "Core tracking including Activity Tracking",
      ],
    },
    {
      packageKey: "monthly",
      name: monthly.name || "Monthly Premium",
      priceLabel: formatUsdFromMinor(monthly.amountMinor, monthly.price),
      periodLabel: `${monthly.durationDays || 30} days`,
      durationDays: monthly.durationDays || 30,
      features: Array.isArray(monthly.features) && monthly.features.length > 0
        ? monthly.features
        : DEFAULT_PAID_TIERS[0].features,
    },
    {
      packageKey: "yearly",
      name: yearly.name || "Yearly Premium",
      priceLabel: formatUsdFromMinor(yearly.amountMinor, yearly.price),
      periodLabel: `${yearly.durationDays || 365} days`,
      durationDays: yearly.durationDays || 365,
      effectiveMonthlyLabel: `~${formatUsd(yearly.effectiveMonthlyPrice ?? 2)}/mo`,
      savingsLabel: yearly.savingsPercent ? `Save ${yearly.savingsPercent}%` : "Save 33%",
      features: Array.isArray(yearly.features) && yearly.features.length > 0
        ? yearly.features
        : DEFAULT_PAID_TIERS[1].features,
    },
  ];
}
