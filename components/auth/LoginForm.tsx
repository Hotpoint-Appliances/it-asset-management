"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { CheckCircleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { withBasePath } from "@/lib/basePath";
import { AppLogo } from "@/components/shared/AppLogo";
import { RequiredMark } from "@/components/shared/RequiredMark";
import { FieldError } from "@/components/shared/FieldError";
import { useFieldErrors, looksLikeEmail } from "@/lib/hooks/useFieldErrors";
import { useMounted } from "@/lib/hooks/useMounted";

/** Only a same-origin relative path is a safe redirect target, `from` is an attacker-controlled
 * query param (`/login?from=https://evil.com` or `//evil.com`), so anything else falls back to
 * `/` rather than being handed to `window.location`. */
function safeRedirectTarget(from: string | null): string {
  if (
    from &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    from !== "/login"
  ) {
    return from;
  }
  return "/";
}

export function LoginForm({
  from,
  passwordReset,
}: {
  /** The `from` query param: the page the proxy bounced a signed-out visitor away from. */
  from: string | null;
  /** `?reset=1`, set by the reset-password page after a successful reset. */
  passwordReset: boolean;
}) {
  // The form is server-rendered, so it shows before the JS has run. Until then a submit would be
  // the browser's own, not handleSubmit, so Sign in stays disabled for that moment.
  const hydrated = useMounted();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const fields = useFieldErrors<"email" | "password">();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = fields.validate(
      {
        email: !email.trim()
          ? "Enter your email address."
          : !looksLikeEmail(email) && "Enter a valid email address.",
        password: !password && "Enter your password.",
      },
      event.currentTarget,
    );
    if (!ok) return;
    setSubmitting(true);
    setError(null);

    try {
      await axios.post("/api/auth/login", { email, password });
      // Full reload (not next/navigation) so the whole app, client state, the session context,
      // every store, starts fresh under the new session, matching the logout flow.
      // `from` is app-relative (the proxy sets it without the base path).
      window.location.assign(withBasePath(safeRedirectTarget(from)));
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        // nginx's limit_req on /api/auth/login (docs/deployment.md) answers with an HTML page,
        // so there's no JSON error to show; say what happened instead of "Something went wrong".
        setError("Too many sign-in attempts. Wait a minute and try again.");
      } else if (axios.isAxiosError(err) && err.response?.data?.error) {
        setError(err.response.data.error as string);
      } else {
        setError("Something went wrong. Please try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <AppLogo className="mb-2 h-12 w-12" />
        <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
        <p className="text-muted-foreground text-sm">
          Sign in to your IT Asset Manager account
        </p>
      </div>
      {passwordReset && (
        <div
          role="status"
          className="border-success/40 bg-success/5 mb-6 flex gap-3 rounded-lg border p-3 text-sm"
        >
          <CheckCircleIcon
            weight="bold"
            aria-hidden="true"
            className="text-success mt-0.5 h-4 w-4 shrink-0"
          />
          <p>Password updated. Sign in with your new password.</p>
        </div>
      )}
      <div>
        <form
          onSubmit={handleSubmit}
          // Never a GET: if the browser ever submits this itself, the password stays out of the URL.
          method="post"
          noValidate
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium">
              Email
              <RequiredMark />
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                fields.clear("email");
              }}
              {...fields.invalid("email")}
            />
            <FieldError
              id={fields.errorId("email")}
              message={fields.errors.email}
            />
          </div>
          <div className="relative flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password
                <RequiredMark />
              </label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  fields.clear("password");
                }}
                {...fields.invalid("password")}
              />
              <FieldError
                id={fields.errorId("password")}
                message={fields.errors.password}
              />
            </div>
            {error && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
            <Button
              type="submit"
              loading={submitting}
              disabled={!hydrated}
              className="mt-1"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
            {/* After the button in the markup so Tab goes from the password to Sign in, then here.
                Positioned back beside the Password label, at the top of this wrapper. */}
            <Link
              href="/forgot-password"
              className="text-primary focus-visible:ring-ring absolute top-0 right-0 rounded text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              Forgot password?
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
