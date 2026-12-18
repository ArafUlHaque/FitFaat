import { Package } from "./package.model.js";
import {
  formatPackageResponse,
  getAllCatalogPackages,
  getStripeCurrency,
  PACKAGE_CATALOG,
} from "./package.catalog.js";

export const SEED_PACKAGES = [PACKAGE_CATALOG.monthly, PACKAGE_CATALOG.yearly].map((pkg) => ({
  name: pkg.name,
  code: pkg.code,
  price: pkg.price,
  amountMinor: pkg.amountMinor,
  currency: getStripeCurrency(),
  durationDays: pkg.durationDays,
  features: [...pkg.features],
  isActive: true,
}));

export async function seedDefaultPackages() {
  const currency = getStripeCurrency();
  for (const pkg of [PACKAGE_CATALOG.monthly, PACKAGE_CATALOG.yearly]) {
    await Package.updateOne(
      { code: pkg.code },
      {
        $set: {
          name: pkg.name,
          code: pkg.code,
          price: pkg.price,
          amountMinor: pkg.amountMinor,
          currency,
          durationDays: pkg.durationDays,
          features: [...pkg.features],
          isActive: true,
        },
      },
      { upsert: true },
    );
  }
}

// GET /api/v1/packages or /api/packages
export async function listPackages(req, res) {
  const currency = getStripeCurrency();
  const docs = await Package.find({ isActive: true }).sort({ price: 1 });
  const packages = docs.map((doc) => formatPackageResponse(doc, currency));

  res.json({
    success: true,
    data: {
      packages,
      catalog: getAllCatalogPackages(currency),
      currency,
    },
  });
}
