import { IconArrowLeft, IconChevronRight } from "@tabler/icons-react";
import AccountMenu from "./AccountMenu.jsx";
import Button from "./Button.jsx";
import NavPill from "./NavPill.jsx";
import PageContainer from "./PageContainer.jsx";

/**
 * Feature Header (Figma 55:351): top of every feature page.
 * A ← Home button, a breadcrumb, pills for the other pages in the same group, and the avatar.
 *
 *   <FeatureHeader
 *     group="Training"
 *     page="Exercise library"
 *     pages={[
 *       { label: "Library", to: "/exercises", colour: "lime" },
 *       { label: "Programmes", to: "/programmes", colour: "purple" },
 *     ]}
 *     user={user}
 *     onSignOut={signOut}
 *   />
 *
 * Pages normally get `pages` from app/navigation.js (groupNavPills).
 * On narrow screens the pills move to their own row and scroll sideways.
 * A page inside a feature can point the back button elsewhere:
 * back={{ to: "/exercises", label: "All exercises" }}.
 */
export default function FeatureHeader({ group, page, pages = [], back = { to: "/", label: "Home" }, user, onSignOut }) {
  return (
    <header className="border-b-2 border-ink bg-canvas">
      <PageContainer className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-4 pb-[18px]">
        <Button to={back.to} variant="secondary" size="nav" icon={IconArrowLeft}>
          {back.label}
        </Button>
        {/* Phones: Home and the avatar share the first row, the breadcrumb gets its own. */}
        <nav aria-label="Breadcrumb" className="min-w-0 max-md:order-2 max-md:w-full">
          <ol className="flex items-center gap-1.5">
            <li className="text-body-s text-body">{group}</li>
            <li aria-hidden="true" className="flex text-primary">
              <IconChevronRight size={16} stroke={2} />
            </li>
            <li aria-current="page" className="truncate text-title text-primary">
              {page}
            </li>
          </ol>
        </nav>
        <div className="flex-1" />
        {pages.length > 0 && (
          <nav
            aria-label={`${group} pages`}
            className="order-last -my-1 flex w-full items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none] lg:order-none lg:w-auto"
          >
            {pages.map((item) => (
              <NavPill key={item.to} to={item.to} colour={item.colour}>
                {item.label}
              </NavPill>
            ))}
          </nav>
        )}
        <AccountMenu user={user} onSignOut={onSignOut} />
      </PageContainer>
    </header>
  );
}
