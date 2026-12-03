import Logo from "./Logo.jsx";

// Shown for the moment it takes to check a stored sign-in, so pages don't flash
// the wrong content. Not in Figma: a plain logo with a quiet pulse.
export default function PageLoading() {
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
      <span className="animate-pulse motion-reduce:animate-none">
        <Logo />
      </span>
      <span className="sr-only">Loading FitFaat…</span>
    </main>
  );
}
