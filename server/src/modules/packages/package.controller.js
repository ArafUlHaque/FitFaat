import { Package } from "./package.model.js";

const PREMIUM_FEATURES = [
  "Higher daily limit for AI meal photo estimates",
  "Weekly review suggestions with explanations",
];

export const SEED_PACKAGES = [
  {
    name: "Monthly Premium",
    code: "monthly",
    price: 499,
    currency: "BDT",
    durationDays: 30,
    features: [...PREMIUM_FEATURES],
    isActive: true,
  },
  {
    name: "Yearly Premium",
    code: "yearly",
    price: 3999,
    currency: "BDT",
    durationDays: 365,
    features: [...PREMIUM_FEATURES],
    isActive: true,
  },
];

export async function seedDefaultPackages() {
  for (const pkg of SEED_PACKAGES) {
    await Package.updateOne(
      { code: pkg.code },
      { $setOnInsert: pkg },
      { upsert: true },
    );
  }
}

// GET /api/v1/packages or /api/packages
export async function listPackages(req, res) {
  const packages = await Package.find({ isActive: true }).sort({ price: 1 });

  res.json({
    success: true,
    data: { packages },
  });
}
