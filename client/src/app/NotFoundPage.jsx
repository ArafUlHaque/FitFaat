import { IconZoomQuestion } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
      <IconZoomQuestion size={48} className="text-purple-ink" aria-hidden="true" />
      <h1 className="text-h1">Page not found</h1>
      <p className="text-body-m text-body">This page doesn't exist or has moved.</p>
      <Button to="/">Go to home</Button>
    </main>
  );
}
