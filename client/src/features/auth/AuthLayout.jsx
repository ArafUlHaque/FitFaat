import { IconCalendarMonth, IconCamera, IconChartLine } from "@tabler/icons-react";
import { Link } from "react-router";
import Logo from "@/components/Logo.jsx";
import { cn } from "@/utils/cn.js";

// The example cards on the side panel. Sample content, labelled as such below them.
const EXAMPLES = [
  { icon: IconCalendarMonth, colour: "bg-purple", title: "This week's plan", detail: "3 workouts · Mon, Wed, Fri" },
  { icon: IconCamera, colour: "bg-blue", title: "Food diary", detail: "Breakfast logged · 420 kcal" },
  { icon: IconChartLine, colour: "bg-pink", title: "Progress", detail: "Weight down 0.6 kg this month" },
];

// Auth Side Panel (Figma 31:666): the lime left half of the desktop login and sign-up screens.
function AuthSidePanel() {
  return (
    <aside className="flex flex-col border-r-2 border-ink bg-lime-pale px-14 pt-14 pb-14 max-lg:hidden lg:w-[43%]">
      <Link to="/" aria-label="FitFaat home" className="self-start rounded-xl">
        <Logo />
      </Link>
      <div className="flex flex-1 flex-col justify-center gap-6 py-10">
        <p className="text-display-m text-primary">
          Plan it. Log it.
          <br />
          Watch it add up.
        </p>
        <p className="max-w-[460px] text-body-l text-body">
          Your workouts, meals and progress in one place, so you always know what's next.
        </p>
        <ul className="flex max-w-[506px] flex-col gap-3.5" aria-label="Example of what FitFaat shows">
          {EXAMPLES.map(({ icon: Icon, colour, title, detail }) => (
            <li
              key={title}
              className="chunky flex items-center gap-3.5 rounded-2xl border-ink bg-canvas px-4 py-3.5"
            >
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-white", colour)}>
                <Icon size={22} stroke={2} aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-title text-primary">{title}</span>
                <span className="text-caption text-body">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      {/* text-body, not text-muted: muted fails contrast (DESIGN.md → Known Issues). */}
      <p className="text-caption text-body">Example data shown for illustration</p>
    </aside>
  );
}

/**
 * Layout for the login and sign-up pages: the side panel on desktop and the form card
 * on the right. Below 1024px the panel is hidden, the logo sits above the form, and the
 * card drops its border, as in the mobile Figma screens.
 */
export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-dvh">
      <AuthSidePanel />
      <main className="flex flex-1 flex-col items-center px-5 py-6 lg:justify-center lg:px-10 lg:py-14">
        <div className="flex w-full max-w-[480px] flex-col gap-6">
          <Link to="/" aria-label="FitFaat home" className="self-start rounded-xl lg:hidden">
            <Logo />
          </Link>
          <div className="lg:chunky lg:rounded-[24px] lg:border-ink lg:bg-canvas lg:p-[42px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
