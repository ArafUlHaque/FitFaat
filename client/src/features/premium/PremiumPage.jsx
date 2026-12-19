import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  IconCheck,
  IconClock,
  IconDiamond,
  IconInfoCircle,
  IconRefresh,
} from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import {
  buildPackageTiers,
  formatDateShort,
  formatPlanLabel,
  formatUsdFromMinor,
} from "./premiumFormat.js";
import {
  cancelPayment,
  createCheckoutSession,
  getMySubscription,
  getPackages,
  getPaymentHistory,
  verifyPayment,
} from "./premiumService.js";

const STATUS_BADGE_STYLES = {
  paid: "bg-lime-pale text-lime-ink",
  pending: "bg-yellow-pale text-yellow-ink",
  cancelled: "bg-track text-body",
  failed: "bg-error-bg text-error",
  expired: "bg-error-bg text-error",
};

function StatusBadge({ status }) {
  const normalized = (status || "pending").toLowerCase();
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-caption capitalize ${STATUS_BADGE_STYLES[normalized] || "bg-track text-body"}`}
    >
      {normalized}
    </span>
  );
}

function RedirectStatusBanner({ banner, onRefreshPending }) {
  if (!banner) return null;

  if (banner.kind === "verifying") {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-[14px] border-2 border-ink bg-teal-pale px-[18px] py-3.5"
      >
        <IconClock size={20} stroke={2} className="shrink-0 text-teal-ink" aria-hidden="true" />
        <p className="text-label text-primary">{banner.message}</p>
      </div>
    );
  }

  if (banner.kind === "paid") {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-[14px] border-2 border-ink bg-lime-pale px-[18px] py-3.5"
      >
        <IconCheck size={20} stroke={2} className="shrink-0 text-lime-ink" aria-hidden="true" />
        <p className="text-label text-primary">{banner.message}</p>
      </div>
    );
  }

  if (banner.kind === "pending") {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-[14px] border-2 border-ink bg-yellow-pale px-[18px] py-3.5"
      >
        <IconInfoCircle size={20} stroke={2} className="shrink-0 text-yellow-ink" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-label text-primary">{banner.message}</p>
        {banner.sessionId && (
          <Button variant="secondary" size="s" icon={IconRefresh} onClick={() => onRefreshPending(banner.sessionId)}>
            Refresh Status
          </Button>
        )}
      </div>
    );
  }

  if (banner.kind === "cancelled") {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-[14px] border-2 border-ink bg-canvas px-[18px] py-3.5"
      >
        <IconInfoCircle size={20} stroke={2} className="shrink-0 text-body" aria-hidden="true" />
        <p className="text-label text-primary">{banner.message}</p>
      </div>
    );
  }

  return <AlertBanner>{banner.message}</AlertBanner>;
}

export default function PremiumPage() {
  const { user, signOut } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledRedirectRef = useRef(null);

  const [subscription, setSubscription] = useState(null);
  const [packagesData, setPackagesData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [submittingKey, setSubmittingKey] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [subRes, pkgRes, histRes] = await Promise.all([
        getMySubscription(),
        getPackages(),
        getPaymentHistory(),
      ]);
      setSubscription(subRes);
      setPackagesData(pkgRes);
      setHistory(Array.isArray(histRes?.transactions) ? histRes.transactions : []);
    } catch (err) {
      setLoadError(err?.message || "Could not load billing information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBillingData();
  }, [loadBillingData]);

  const handleVerifySession = useCallback(
    async (sessionId) => {
      setBanner({ kind: "verifying", message: "Verifying your payment..." });
      try {
        const result = await verifyPayment(sessionId);
        if (result?.status === "paid" || result?.isPremium) {
          const planLabel = formatPlanLabel(result.plan);
          const expiryLabel = formatDateShort(result.expiresAt);
          setBanner({
            kind: "paid",
            message: `${planLabel} Premium confirmed — active until ${expiryLabel}.`,
          });
        } else if (result?.status === "pending") {
          setBanner({
            kind: "pending",
            message: "Payment is still confirming...",
            sessionId,
          });
        } else {
          setBanner({
            kind: "error",
            message: `Payment ${result?.status || "did not complete"}. Please try again.`,
          });
        }
        await loadBillingData();
      } catch (err) {
        setBanner({
          kind: "error",
          message: err?.message || "Could not verify payment. Please try again.",
        });
      }
    },
    [loadBillingData],
  );

  // Handle Stripe Checkout redirect query params once per redirect key (StrictMode-safe)
  useEffect(() => {
    const paymentParam = searchParams.get("payment");
    const sessionId = searchParams.get("session_id");
    const paymentId = searchParams.get("payment_id");

    if (!paymentParam) return;
    const redirectKey = `${paymentParam}:${sessionId || paymentId || ""}`;
    if (handledRedirectRef.current === redirectKey) return;
    handledRedirectRef.current = redirectKey;

    setSearchParams({}, { replace: true });

    if (paymentParam === "success" && sessionId) {
      handleVerifySession(sessionId);
      return;
    }

    if (paymentParam === "cancelled") {
      (async () => {
        if (paymentId) {
          try {
            await cancelPayment({ paymentId });
          } catch {
            // Keep neutral cancelled feedback even if already cancelled or expired
          }
        }
        setBanner({
          kind: "cancelled",
          message: "Checkout cancelled — no charge was made",
        });
        await loadBillingData();
      })();
    }
  }, [searchParams, setSearchParams, handleVerifySession, loadBillingData]);

  async function handleSelectPackage(packageKey) {
    if (submittingKey) return;
    setActionError("");
    setSubmittingKey(packageKey);
    try {
      const data = await createCheckoutSession(packageKey);
      if (typeof data?.checkoutUrl !== "string" || !data.checkoutUrl.startsWith("https://")) {
        throw new Error("Invalid checkout URL returned by server.");
      }
      window.location.assign(data.checkoutUrl);
    } catch (err) {
      setActionError(err?.message || "Could not start checkout. Please try again.");
      setSubmittingKey(null);
    }
  }

  const isPremium = Boolean(subscription?.isPremium);
  const currentPlan = (subscription?.plan || "free").toLowerCase();
  const dailyLimit = subscription?.dailyAiMealPhotoLimit ?? (isPremium ? 25 : 5);
  const tiers = buildPackageTiers(packagesData, subscription);

  return (
    <div className="min-h-dvh">
      <title>FitFaat Premium · FitFaat</title>
      <FeatureHeader group="Account" page="FitFaat Premium" user={user} onSignOut={signOut} />

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-16">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-teal text-primary">
            <IconDiamond size={24} stroke={2} aria-hidden="true" />
          </span>
          <h1 className="text-h2 text-primary md:text-h1">FitFaat Premium</h1>
        </div>

        <RedirectStatusBanner banner={banner} onRefreshPending={handleVerifySession} />

        {loadError && (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" onClick={loadBillingData}>
                Try again
              </Button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        {actionError && <AlertBanner>{actionError}</AlertBanner>}

        {/* Current Plan Strip (state only) */}
        <section
          aria-labelledby="current-plan-heading"
          className="chunky flex flex-wrap items-center justify-between gap-4 rounded-[20px] border-ink bg-canvas px-6 py-5"
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="current-plan-heading" className="text-title text-primary">
              Current plan
            </h2>
            {loading ? (
              <Skeleton className="h-7 w-24 rounded-full" />
            ) : (
              <Pill colour={isPremium ? "teal" : "purple"} icon={isPremium ? IconDiamond : undefined}>
                {formatPlanLabel(currentPlan)}
              </Pill>
            )}
          </div>

          {loading ? (
            <Skeleton className="h-6 w-48" />
          ) : (
            <div className="flex flex-wrap items-center gap-6 text-body-s text-body">
              <span>
                AI meal photos: <strong className="text-primary">{dailyLimit}/day</strong>
              </span>
              {isPremium && subscription?.expiresAt && (
                <span>
                  Expires: <strong className="text-primary">{formatDateShort(subscription.expiresAt)}</strong>
                </span>
              )}
            </div>
          )}
        </section>

        {/* Packages Grid (USD only — single source of truth for prices & perks) */}
        <section aria-labelledby="packages-heading" className="flex flex-col gap-4">
          <h2 id="packages-heading" className="text-h3 text-primary">
            Packages
          </h2>

          {loading ? (
            <div className="grid gap-6 lg:grid-cols-3">
              <Skeleton className="h-64 rounded-[20px]" />
              <Skeleton className="h-64 rounded-[20px]" />
              <Skeleton className="h-64 rounded-[20px]" />
            </div>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-3">
                {tiers.map((tier) => {
                  const isCurrent = currentPlan === tier.packageKey;
                  const isPaidTier = tier.packageKey === "monthly" || tier.packageKey === "yearly";
                  const isYearly = tier.packageKey === "yearly";
                  const ctaLabel =
                    submittingKey === tier.packageKey
                      ? "Redirecting..."
                      : isPremium
                        ? `Extend ${tier.durationDays} Days`
                        : `Upgrade to ${formatPlanLabel(tier.packageKey)}`;

                  return (
                    <article
                      key={tier.packageKey}
                      className={`chunky flex flex-col justify-between gap-6 rounded-[20px] border-ink p-6 ${
                        isYearly ? "bg-teal-pale" : "bg-canvas"
                      }`}
                    >
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-h3 text-primary">{tier.name}</h3>
                          <div className="flex items-center gap-2">
                            {tier.savingsLabel && (
                              <Pill colour="lime">{tier.savingsLabel}</Pill>
                            )}
                            {isCurrent && (
                              <Pill colour={isPaidTier ? "teal" : "purple"}>Current plan</Pill>
                            )}
                          </div>
                        </div>

                        <div className="flex items-baseline gap-2">
                          <span className="text-h1 text-primary">{tier.priceLabel}</span>
                          <span className="text-body-s text-body">/ {tier.periodLabel}</span>
                          {tier.effectiveMonthlyLabel && (
                            <span className="text-caption text-teal-ink">({tier.effectiveMonthlyLabel})</span>
                          )}
                        </div>

                        <ul className="flex flex-col gap-2 text-body-s text-body">
                          {tier.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2">
                              <IconCheck size={18} stroke={2.5} className="mt-0.5 shrink-0 text-lime-ink" aria-hidden="true" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {isPaidTier && (
                        <Button
                          variant={isYearly ? "premium" : "primary"}
                          size="m"
                          disabled={Boolean(submittingKey)}
                          onClick={() => handleSelectPackage(tier.packageKey)}
                          className="w-full"
                        >
                          {ctaLabel}
                        </Button>
                      )}
                    </article>
                  );
                })}
              </div>

              {isPremium && (
                <p className="text-body-s text-body">
                  Renewals add to your current expiry date.
                </p>
              )}
            </>
          )}
        </section>

        {/* Payment History (transactions only) */}
        <section aria-labelledby="payment-history-heading" className="flex flex-col gap-4">
          <h2 id="payment-history-heading" className="text-h3 text-primary">
            Payment history
          </h2>

          {loading ? (
            <Skeleton className="h-36 rounded-[20px]" />
          ) : history.length === 0 ? (
            <div className="chunky rounded-[20px] border-ink bg-canvas p-6 text-body-s text-body">
              No payments yet
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="chunky hidden overflow-x-auto rounded-[20px] border-ink bg-canvas md:block">
                <table className="w-full border-collapse text-left text-body-s">
                  <thead>
                    <tr className="border-b-2 border-ink text-label text-primary">
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5">Plan</th>
                      <th className="px-5 py-3.5">Amount</th>
                      <th className="px-5 py-3.5">Duration</th>
                      <th className="px-5 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((tx) => {
                      const txId = tx.id || tx._id;
                      const planName = formatPlanLabel(tx.packageKey || tx.packageId?.code);
                      const amountLabel = formatUsdFromMinor(tx.amountMinor, tx.amount);
                      const durationDays = tx.durationDays || tx.packageId?.durationDays || 30;
                      return (
                        <tr key={txId} className="border-b border-field-border last:border-b-0">
                          <td className="px-5 py-3.5 text-body">{formatDateShort(tx.paidAt || tx.createdAt)}</td>
                          <td className="px-5 py-3.5 font-bold text-primary">{planName}</td>
                          <td className="px-5 py-3.5 text-primary">{amountLabel}</td>
                          <td className="px-5 py-3.5 text-body">{durationDays} days</td>
                          <td className="px-5 py-3.5">
                            <StatusBadge status={tx.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile stacked cards */}
              <ul className="flex flex-col gap-3 md:hidden">
                {history.map((tx) => {
                  const txId = tx.id || tx._id;
                  const planName = formatPlanLabel(tx.packageKey || tx.packageId?.code);
                  const amountLabel = formatUsdFromMinor(tx.amountMinor, tx.amount);
                  const durationDays = tx.durationDays || tx.packageId?.durationDays || 30;
                  return (
                    <li
                      key={txId}
                      className="chunky flex flex-col gap-2 rounded-[18px] border-ink bg-canvas p-4 text-body-s"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-primary">{planName}</span>
                        <StatusBadge status={tx.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-body">
                        <span>{formatDateShort(tx.paidAt || tx.createdAt)}</span>
                        <span>
                          {amountLabel} · {durationDays} days
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </PageContainer>
    </div>
  );
}
