import { Link, useLocation } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import AuthLayout from "./AuthLayout.jsx";
import PasswordInput from "./PasswordInput.jsx";
import { useAuth } from "./useAuth.js";
import { useAuthForm } from "./useAuthForm.js";
import { validateLogin } from "./validation.js";

// The server answers 401 for both a wrong email and a wrong password, on purpose,
// so the message can't say which one was wrong.
function describeLoginError(error) {
  if (error.status === 401) return { message: "That email and password don't match. Check them and try again." };
  return {};
}

// Login (Figma 31:703, error state 31:775, mobile 31:1158).
// After a successful login, PublicOnly redirects to the page the visitor wanted, or home.
export default function LoginPage() {
  const { signIn } = useAuth();
  const location = useLocation();
  const form = useAuthForm({ email: "", password: "" }, { describeError: describeLoginError });

  return (
    <AuthLayout>
      <title>Log in · FitFaat</title>
      <form noValidate onSubmit={form.handleSubmit(validateLogin, signIn)} className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h1 text-primary max-lg:text-h2">Welcome back</h1>
          <p className="text-body-m text-body">Log in to see today's plan, meals and progress.</p>
        </div>

        {form.formError && <AlertBanner>{form.formError}</AlertBanner>}

        <div className="flex flex-col gap-4">
          <Input
            {...form.field("email")}
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
          />
          <PasswordInput {...form.field("password")} label="Password" autoComplete="current-password" />
        </div>

        <div className="flex flex-col gap-3.5">
          <Button type="submit" disabled={form.isSubmitting} className="w-full">
            {form.isSubmitting ? "Logging in…" : "Log in"}
          </Button>
          <p className="text-center text-body-s text-body">
            New to FitFaat?{" "}
            {/* Keep `from`, so signing up also returns the visitor to the page they wanted. */}
            <Link to="/signup" state={location.state} className="rounded text-label text-purple-ink">
              Create an account
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
