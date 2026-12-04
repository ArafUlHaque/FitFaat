import { IconShieldCheck } from "@tabler/icons-react";
import { Link, useLocation } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import AuthLayout from "./AuthLayout.jsx";
import PasswordInput from "./PasswordInput.jsx";
import { useAuth } from "./useAuth.js";
import { useAuthForm } from "./useAuthForm.js";
import { PASSWORD_MIN, validateSignup } from "./validation.js";

// 409: the email is taken. Show it under the Email field, where the user can fix it.
function describeSignupError(error) {
  if (error.status === 409) {
    return { fields: { email: "An account with this email already exists. Log in instead, or use another email." } };
  }
  return {};
}

// Sign up (Figma 31:851, mobile 31:1192), as one step: the goal and training questions
// from Figma steps 2 and 3 are asked by the programme generator instead.
// The new account is signed in straight away, and PublicOnly redirects to the home hub.
export default function SignupPage() {
  const { signUp } = useAuth();
  const location = useLocation();
  const form = useAuthForm({ name: "", email: "", password: "" }, { describeError: describeSignupError });

  return (
    <AuthLayout>
      <title>Sign up · FitFaat</title>
      <form noValidate onSubmit={form.handleSubmit(validateSignup, signUp)} className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h1 text-primary max-lg:text-h2">Create your account</h1>
          <p className="text-body-m text-body">Free to use. Takes less than a minute.</p>
        </div>

        {form.formError && <AlertBanner>{form.formError}</AlertBanner>}

        <div className="flex flex-col gap-4">
          <Input {...form.field("name")} label="Name" autoComplete="name" placeholder="Your name" />
          <Input
            {...form.field("email")}
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
          />
          <PasswordInput
            {...form.field("password")}
            label="Password"
            autoComplete="new-password"
            helper={`At least ${PASSWORD_MIN} characters`}
          />
        </div>

        <p className="flex items-start gap-2 text-caption text-body">
          <IconShieldCheck size={18} stroke={2} className="shrink-0 text-lime-ink" aria-hidden="true" />
          FitFaat never asks for photos of you.
        </p>

        <div className="flex flex-col gap-3.5">
          <Button type="submit" disabled={form.isSubmitting} className="w-full">
            {form.isSubmitting ? "Creating account…" : "Create account"}
          </Button>
          <p className="text-center text-body-s text-body">
            Already have an account?{" "}
            <Link to="/login" state={location.state} className="rounded text-label text-purple-ink">
              Log in
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
