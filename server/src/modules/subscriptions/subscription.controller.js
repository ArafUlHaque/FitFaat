import { getUserEntitlement } from "./subscription.service.js";

// GET /api/v1/subscriptions/me or /api/subscriptions/me
export async function getMySubscription(req, res) {
  const entitlement = await getUserEntitlement(req.user._id);

  res.json({
    success: true,
    data: entitlement,
  });
}
