import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to the IT Asset Manager to track your organisation's IT assets.",
};

/** Reads the query on the server, not with `useSearchParams` in the form: that made the
 * prerendered page a client-only bailout, so production served a skeleton until the JS ran.
 * Read here, the form is in the first HTML. */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string | string[];
    reset?: string | string[];
  }>;
}) {
  const { from, reset } = await searchParams;
  return (
    <LoginForm
      from={typeof from === "string" ? from : null}
      passwordReset={reset === "1"}
    />
  );
}
