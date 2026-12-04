import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import { featureColour } from "@/components/featureColours.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { cn } from "@/utils/cn.js";
import { groupNavPills } from "./navigation.js";

/**
 * Stands in for a feature page that isn't built yet, so links from the hub never
 * lead to "Page not found". It uses the real feature header, so the breadcrumb and
 * pills already work. Each member replaces their route with their page in App.jsx.
 *
 * `page` is an entry from navigation.js (with its `group`), or PREMIUM_PAGE.
 */
export default function FeaturePlaceholderPage({ page }) {
  const { user, signOut } = useAuth();
  const { pale, ink } = featureColour(page.colour);
  const Icon = page.icon;

  return (
    <div className="min-h-dvh">
      <title>{`${page.title} · FitFaat`}</title>
      <FeatureHeader
        group={page.group?.label ?? "FitFaat"}
        page={page.title}
        pages={page.group ? groupNavPills(page.group) : []}
        user={user}
        onSignOut={signOut}
      />
      <PageContainer as="main" className="flex flex-col gap-8 pt-10 pb-16">
        <h1 className="text-h1 text-primary">{page.title}</h1>
        <div className={cn("chunky flex flex-col items-center gap-4 rounded-[20px] border-ink px-6 py-12 text-center", pale)}>
          <span className="flex size-14 items-center justify-center rounded-2xl border-2 border-ink bg-canvas">
            <Icon size={28} stroke={2} className={ink} aria-hidden="true" />
          </span>
          <h2 className="text-h3 text-primary">This page is on its way</h2>
          <p className="max-w-md text-body-m text-body">{page.title} isn't ready yet. Check back soon.</p>
          <Button to="/" variant="secondary">
            Back to home
          </Button>
        </div>
      </PageContainer>
    </div>
  );
}
