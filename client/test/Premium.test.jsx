// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { StrictMode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TopBar from "@/components/TopBar.jsx";
import PremiumTile from "@/components/PremiumTile.jsx";
import PremiumPage from "@/features/premium/PremiumPage.jsx";
import {
  cancelPayment,
  createCheckoutSession,
  getMySubscription,
  getPackages,
  getPaymentHistory,
  verifyPayment,
} from "@/features/premium/premiumService.js";

vi.mock("@/features/premium/premiumService.js", () => ({
  getPackages: vi.fn(),
  getMySubscription: vi.fn(),
  createCheckoutSession: vi.fn(),
  verifyPayment: vi.fn(),
  cancelPayment: vi.fn(),
  getPaymentHistory: vi.fn(),
}));

vi.mock("@/features/auth/useAuth.js", () => ({
  useAuth: () => ({
    user: { name: "Alex Tester", email: "alex@example.com" },
    status: "signedIn",
    signOut: vi.fn(),
  }),
}));

const CATALOG = [
  {
    packageKey: "monthly",
    code: "monthly",
    name: "Monthly Premium",
    amountMinor: 299,
    price: 2.99,
    currency: "usd",
    durationDays: 30,
    effectiveMonthlyPrice: 2.99,
    savingsPercent: 0,
    features: [
      "Higher daily limit for AI meal photo estimates",
      "Weekly review suggestions with explanations",
    ],
  },
  {
    packageKey: "yearly",
    code: "yearly",
    name: "Yearly Premium",
    amountMinor: 2399,
    price: 23.99,
    currency: "usd",
    durationDays: 365,
    effectiveMonthlyPrice: 2.0,
    savingsPercent: 33,
    features: [
      "Higher daily limit for AI meal photo estimates",
      "Weekly review suggestions with explanations",
    ],
  },
];

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
}

describe("Feature 4.12: Premium Packages & Billing page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPackages.mockResolvedValue({ packages: CATALOG, catalog: CATALOG, currency: "usd" });
    getMySubscription.mockResolvedValue({
      plan: "free",
      isPremium: false,
      expiresAt: null,
      dailyAiMealPhotoLimit: 5,
      packages: CATALOG,
    });
    getPaymentHistory.mockResolvedValue({ transactions: [] });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders Free state ($0, 5/day), both USD packages ($2.99, $23.99) with no BDT text, and empty payment history", async () => {
    render(
      <MemoryRouter initialEntries={["/premium"]}>
        <Routes>
          <Route path="/premium" element={<PremiumPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("$0")).toBeInTheDocument();
    expect(screen.getByText("$2.99")).toBeInTheDocument();
    expect(screen.getByText("$23.99")).toBeInTheDocument();
    expect(screen.getByText(/~\$2\.00\/mo/i)).toBeInTheDocument();
    expect(screen.getByText("Save 33%")).toBeInTheDocument();
    expect(screen.getByText("5/day")).toBeInTheDocument();
    expect(screen.getByText("No payments yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upgrade to Monthly" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upgrade to Yearly" })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/BDT/i);
  });

  it("renders Active Premium state with plan badge, 25/day, expiresAt, Extend CTAs, and payment history", async () => {
    getMySubscription.mockResolvedValue({
      plan: "monthly",
      isPremium: true,
      expiresAt: "2027-01-17T00:00:00.000Z",
      dailyAiMealPhotoLimit: 25,
      packages: CATALOG,
    });
    getPaymentHistory.mockResolvedValue({
      transactions: [
        {
          id: "tx-1",
          packageKey: "monthly",
          amountMinor: 299,
          amount: 2.99,
          durationDays: 30,
          status: "paid",
          paidAt: "2026-12-18T12:00:00.000Z",
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/premium"]}>
        <Routes>
          <Route path="/premium" element={<PremiumPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("25/day")).toBeInTheDocument();
    expect(screen.getByText(/Jan 17, 2027/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extend 30 Days" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extend 365 Days" })).toBeInTheDocument();
    expect(screen.getByText("Renewals add to your current expiry date.")).toBeInTheDocument();
    expect(screen.getAllByText("paid").length).toBeGreaterThan(0);
  });

  it("sends only { packageKey } on package click and redirects to https checkoutUrl", async () => {
    const assignMock = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign: assignMock });

    createCheckoutSession.mockResolvedValue({
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_123",
      sessionId: "cs_test_123",
      paymentId: "pay_123",
    });

    render(
      <MemoryRouter initialEntries={["/premium"]}>
        <Routes>
          <Route path="/premium" element={<PremiumPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    const btn = await screen.findByRole("button", { name: "Upgrade to Monthly" });
    await user.click(btn);

    await waitFor(() => {
      expect(createCheckoutSession).toHaveBeenCalledTimes(1);
      expect(createCheckoutSession).toHaveBeenCalledWith("monthly");
      expect(assignMock).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_123");
    });
  });

  it("verifies payment=success&session_id=... exactly once under StrictMode, updates to Premium, and clears query params", async () => {
    verifyPayment.mockResolvedValue({
      status: "paid",
      isPremium: true,
      plan: "yearly",
      expiresAt: "2027-12-18T00:00:00.000Z",
    });

    getMySubscription
      .mockResolvedValueOnce({
        plan: "free",
        isPremium: false,
        expiresAt: null,
        dailyAiMealPhotoLimit: 5,
        packages: CATALOG,
      })
      .mockResolvedValue({
        plan: "yearly",
        isPremium: true,
        expiresAt: "2027-12-18T00:00:00.000Z",
        dailyAiMealPhotoLimit: 25,
        packages: CATALOG,
      });

    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/premium?payment=success&session_id=cs_test_once"]}>
          <Routes>
            <Route
              path="/premium"
              element={
                <>
                  <PremiumPage />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(verifyPayment).toHaveBeenCalledTimes(1);
      expect(verifyPayment).toHaveBeenCalledWith("cs_test_once");
    });

    expect(await screen.findByText(/Yearly Premium confirmed/i)).toBeInTheDocument();
    expect(screen.getByTestId("location-probe")).toHaveTextContent("/premium");
    expect(screen.getByText("25/day")).toBeInTheDocument();
  });

  it("calls cancel once on payment=cancelled&payment_id=... and shows neutral banner without granting Premium", async () => {
    cancelPayment.mockResolvedValue({ status: "cancelled", cancelled: true });

    render(
      <MemoryRouter initialEntries={["/premium?payment=cancelled&payment_id=pay_cancel_1"]}>
        <Routes>
          <Route
            path="/premium"
            element={
              <>
                <PremiumPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(cancelPayment).toHaveBeenCalledTimes(1);
      expect(cancelPayment).toHaveBeenCalledWith({ paymentId: "pay_cancel_1" });
    });

    expect(await screen.findByText("Checkout cancelled — no charge was made")).toBeInTheDocument();
    expect(screen.getByText("5/day")).toBeInTheDocument();
    expect(screen.getByTestId("location-probe")).toHaveTextContent("/premium");
  });

  it("wires existing TopBar Go premium button and Hub PremiumTile to /premium", () => {
    render(
      <MemoryRouter>
        <TopBar user={{ name: "Alex Tester", email: "alex@example.com" }} onSignOut={vi.fn()} />
        <PremiumTile>More meal photo estimates and weekly suggestions</PremiumTile>
      </MemoryRouter>,
    );

    const links = screen.getAllByRole("link", { name: /premium/i });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/premium");
    }
  });
});
