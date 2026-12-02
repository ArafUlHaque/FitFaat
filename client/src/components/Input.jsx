import { useId } from "react";
import { cn } from "@/utils/cn.js";

/**
 * Playful Input (Figma 29:179): label above, 54px field, helper or error text below.
 * Focus turns the border purple; `error` turns it red and replaces the helper text.
 *
 *   <Input label="Email" type="email" value={email} onChange={...} error={errors.email} />
 *
 * `ref` (React 19 passes it like any other prop) reaches the <input>, so a form can
 * focus the first field with an error.
 */
export default function Input({ label, helper, error, trailing, id, className, ref, ...props }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error || helper;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-label text-primary">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center gap-2 rounded-[14px] border-2 bg-canvas px-4 py-[13px]",
          error ? "border-error" : "border-field-border focus-within:border-purple-ink",
        )}
      >
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          // The purple border on the field is the focus indicator, so the outline is not needed.
          className="min-w-0 flex-1 bg-transparent text-body-m text-primary placeholder:text-muted focus-visible:outline-none"
          {...props}
        />
        {trailing}
      </div>
      {message && (
        // Helper text uses text-body, not text-muted, because muted fails contrast (DESIGN.md → Known Issues).
        <p id={messageId} className={cn("text-caption", error ? "text-error" : "text-body")}>
          {message}
        </p>
      )}
    </div>
  );
}
