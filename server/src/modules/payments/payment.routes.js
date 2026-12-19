import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  cancelPayment,
  createCheckoutSession,
  getPaymentHistory,
  verifyPayment,
} from "./payment.controller.js";

const router = Router();

// Protect authenticated payment endpoints
router.use(requireAuth);

router.post("/checkout-session", createCheckoutSession);
router.post("/initiate", createCheckoutSession);
router.post("/verify", verifyPayment);
router.post("/cancel", cancelPayment);
router.get("/history", getPaymentHistory);

export default router;
