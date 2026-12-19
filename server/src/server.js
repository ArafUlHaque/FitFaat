import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import app from "./app.js";
import { seedDefaultPackages } from "./modules/packages/package.controller.js";
import { dropLegacyPaymentIndexes } from "./modules/payments/payment.service.js";

try {
  await connectDB();
} catch (err) {
  console.error("Could not connect to MongoDB:", err.message);
  console.error("Check MONGODB_URI in server/.env and Network Access in Atlas.");
  process.exit(1);
}

await dropLegacyPaymentIndexes();
await seedDefaultPackages();

const port = Number(process.env.PORT) || env.port || 5000;

app.listen(port, () => {
  console.log(`FitFaat API running on http://localhost:${port}/api/v1`);
});
