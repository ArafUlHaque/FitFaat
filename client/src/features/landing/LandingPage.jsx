import {
  IconBook,
  IconCalendarMonth,
  IconCamera,
  IconChartLine,
  IconChefHat,
  IconNotebook,
} from "@tabler/icons-react";
import { Link } from "react-router";
import Button from "@/components/Button.jsx";
import FeatureTile from "@/components/FeatureTile.jsx";
import Logo from "@/components/Logo.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import { cn } from "@/utils/cn.js";
import LandingNav from "./LandingNav.jsx";
import TodayPreview from "./TodayPreview.jsx";

// Only features in docs/requirements/requirements.md, each in its feature colour.
const FEATURES = [
  { colour: "lime", icon: IconBook, title: "Exercise library", text: "Browse exercises and filter by muscle group or equipment." },
  { colour: "orange", icon: IconNotebook, title: "Workout log", text: "Record sets, reps and weight, then reopen any past session." },
  { colour: "purple", icon: IconCalendarMonth, title: "Personal plans", text: "A weekly plan built from your goal, experience, equipment and training days." },
  { colour: "blue", icon: IconCamera, title: "Food diary", text: "Log meals with an optional food photo and review calories and macros." },
  { colour: "yellow", icon: IconChefHat, title: "Recipes and meal plans", text: "Work out recipe nutrition and plan your meals for the week." },
  { colour: "pink", icon: IconChartLine, title: "Progress charts", text: "Track body weight and measurements over time with clear charts." },
];

// Step 1 differs from Figma: sign-up no longer asks for a goal. The programme
// generator asks those questions, so they're described in step 2.
const STEPS = [
  { colour: "bg-lime", title: "Create your account", text: "Sign up free with your name and email. No photos, no long forms." },
  { colour: "bg-orange", title: "Get your plan", text: "Answer a few questions about your goal, experience and equipment, and FitFaat matches you to a plan that fits." },
  { colour: "bg-purple", title: "Log and see progress", text: "Track workouts and meals, and watch your dashboard fill up." },
];

function SectionHeading({ id, title, children }) {
  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-3 text-center">
      <h2 id={id} className="text-h2 text-primary md:text-h1">
        {title}
      </h2>
      {children && <p className="text-body-l text-body">{children}</p>}
    </div>
  );
}

// Landing page (Figma 30:524, mobile 30:751), shown at / to signed-out visitors.
export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <title>FitFaat · Workouts, meals and progress in one place</title>
      <LandingNav />

      <main>
        {/* Hero */}
        <PageContainer className="grid items-center gap-8 pt-6 pb-12 lg:grid-cols-[1fr_520px] lg:gap-16 lg:pt-14 lg:pb-[92px]">
          <div className="flex flex-col gap-6">
            <h1 className="text-h1 text-primary md:text-display-m xl:text-display-l">
              {/* Figma's line breaks, on wide screens only; narrower screens wrap naturally. */}
              Workouts, meals <br className="max-xl:hidden" />
              and progress, <br className="max-xl:hidden" />
              all in <span className="text-purple-ink">one place</span>
            </h1>
            <p className="max-w-[696px] text-body-l text-body">
              Get a workout plan that fits your goal and equipment, log every set, track what you eat and
              watch your progress add up.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button to="/signup">Get my plan</Button>
              <Button href="#how-it-works" variant="secondary">
                See how it works
              </Button>
            </div>
            <p className="text-center text-body-s text-body sm:hidden">
              Have an account?{" "}
              <Link to="/login" className="rounded text-label text-purple-ink">
                Log in
              </Link>
            </p>
          </div>
          <TodayPreview />
        </PageContainer>

        {/* Features */}
        <section id="features" aria-labelledby="features-title" className="pt-12 pb-12 lg:pt-24 lg:pb-24">
          <PageContainer className="flex flex-col gap-8 lg:gap-12">
            <SectionHeading id="features-title" title="Everything you need to stay on track">
              Training and nutrition tools that work together, so your dashboard always shows the full picture.
            </SectionHeading>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {FEATURES.map((feature) => (
                <li key={feature.title} className="flex">
                  <FeatureTile colour={feature.colour} icon={feature.icon} title={feature.title} className="flex-1">
                    {feature.text}
                  </FeatureTile>
                </li>
              ))}
            </ul>
          </PageContainer>
        </section>

        {/* How it works */}
        <section id="how-it-works" aria-labelledby="how-it-works-title" className="bg-canvas pt-12 pb-12 lg:pt-24 lg:pb-24">
          <PageContainer className="flex flex-col gap-6 lg:gap-12">
            <SectionHeading id="how-it-works-title" title="How FitFaat works" />
            <ol className="grid gap-6 lg:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="chunky flex flex-col gap-3 rounded-[20px] border-ink bg-cream p-[30px]">
                  <span
                    className={cn(
                      "chunky-sm flex size-12 items-center justify-center rounded-full border-ink text-h3 text-primary",
                      step.colour,
                    )}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <h3 className="text-h3 text-primary">{step.title}</h3>
                  <p className="text-body-s text-body">{step.text}</p>
                </li>
              ))}
            </ol>
          </PageContainer>
        </section>

        {/* Call to action */}
        <PageContainer className="py-10 lg:py-[72px]">
          <div className="chunky flex flex-col gap-6 rounded-[28px] border-ink bg-canvas p-7 lg:flex-row lg:items-center lg:px-14 lg:py-12">
            <div className="flex flex-1 flex-col gap-2">
              <h2 className="text-h2 text-primary md:text-h1">Ready to start?</h2>
              <p className="text-body-l text-body">Create a free account and build your first workout plan.</p>
            </div>
            <Button to="/signup">Create free account</Button>
          </div>
        </PageContainer>
      </main>

      {/* Privacy, Terms and Contact are left out until those pages exist. */}
      <footer className="border-t-2 border-ink bg-canvas">
        <PageContainer className="flex flex-col gap-2 py-8">
          <Logo />
          <p className="text-caption text-body">
            © {new Date().getFullYear()} FitFaat. Workouts, nutrition and progress in one place.
          </p>
        </PageContainer>
      </footer>
    </div>
  );
}
