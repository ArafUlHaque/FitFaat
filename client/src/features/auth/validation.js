// The same rules as server/src/modules/auth/auth.validation.js, checked before sending
// so the user sees mistakes straight away. The server still checks everything.
// Each function returns an object of field → message; an empty object means valid.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const NAME_MAX = 50;

export function validateSignup({ name, email, password }) {
  const errors = {};

  if (!name.trim()) errors.name = "Enter your name";
  else if (name.trim().length > NAME_MAX) errors.name = `Use ${NAME_MAX} characters or fewer`;

  if (!email.trim()) errors.email = "Enter your email address";
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = "Enter an email address like name@example.com";

  if (password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters`;
  else if (password.length > PASSWORD_MAX) errors.password = `Use ${PASSWORD_MAX} characters or fewer`;

  return errors;
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = "Enter your email address";
  if (!password) errors.password = "Enter your password";
  return errors;
}
