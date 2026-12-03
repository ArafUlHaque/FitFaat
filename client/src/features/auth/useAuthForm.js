import { useRef, useState } from "react";

/**
 * Shared form state for the login and sign-up pages.
 *
 *   const form = useAuthForm({ email: "", password: "" });
 *   <Input {...form.field("email")} label="Email" />
 *   <form onSubmit={form.handleSubmit(validate, send)}>
 *
 * `send` gets the values. If it throws an ApiError, the error's per-field `details`
 * go under the fields and anything else is returned by `formError` for a banner.
 * After any error, focus moves to the first field that has one.
 */
export function useAuthForm(initialValues, { describeError } = {}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputs = useRef({});

  const fieldNames = Object.keys(initialValues);

  function focusFirstError(fieldErrors) {
    const first = fieldNames.find((name) => fieldErrors[name]);
    if (first) inputs.current[first]?.focus();
  }

  function field(name) {
    return {
      name,
      value: values[name],
      error: errors[name],
      ref: (element) => {
        inputs.current[name] = element;
      },
      onChange: (event) => {
        setValues((previous) => ({ ...previous, [name]: event.target.value }));
        // Clear this field's error as soon as the user starts fixing it.
        if (errors[name]) setErrors((previous) => ({ ...previous, [name]: undefined }));
      },
    };
  }

  function handleSubmit(validate, send) {
    return async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      const fieldErrors = validate(values);
      setFormError(null);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length > 0) {
        focusFirstError(fieldErrors);
        return;
      }

      setIsSubmitting(true);
      try {
        await send(values);
        // Success: the page is replaced by a redirect, so there's nothing to reset.
      } catch (error) {
        const described = describeError?.(error) ?? {};
        const serverFieldErrors = described.fields ?? pickFields(error.details, fieldNames);
        setErrors(serverFieldErrors);
        setFormError(Object.keys(serverFieldErrors).length > 0 ? null : (described.message ?? error.message));
        focusFirstError(serverFieldErrors);
        setIsSubmitting(false);
      }
    };
  }

  return { values, errors, formError, isSubmitting, field, handleSubmit };
}

// Keeps only the server's per-field messages that belong to fields on this form.
function pickFields(details, fieldNames) {
  if (!details || typeof details !== "object") return {};
  return Object.fromEntries(fieldNames.filter((name) => details[name]).map((name) => [name, details[name]]));
}
