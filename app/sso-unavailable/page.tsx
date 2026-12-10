import type { Metadata } from "next";
import Link from "next/link";
import {
  ClockCounterClockwiseIcon,
  UserCircleMinusIcon,
  WarningIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import { StandalonePage } from "@/components/shared/StandalonePage";
import { StatusPage } from "@/components/shared/StatusPage";

export const metadata: Metadata = {
  title: "Can't sign you in",
  description: "Signing in from the Apps Hub didn't work.",
};

/** Where a refused Apps Hub hand-off (app/api/auth/sso) lands, usually inside the Hub's iframe.
 * Public (proxy.ts OPEN_PATHS): the visitor has no session here. */
const REASONS = {
  no_account: {
    icon: UserCircleMinusIcon,
    title: "No account here yet",
    description:
      "Your Apps Hub account has access, but there's no active IT Asset Manager account for your email. Ask ICT to set one up.",
  },
  expired: {
    icon: ClockCounterClockwiseIcon,
    title: "Sign-in link expired",
    description: "Reload the page in the Apps Hub to sign in again.",
  },
  invalid: {
    icon: WarningIcon,
    title: "Can't sign you in",
    description:
      "The sign-in from the Apps Hub couldn't be checked. Reload the page, or sign in with your password.",
  },
};

export default async function SsoUnavailablePage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const content =
    reason === "no_account" || reason === "expired"
      ? REASONS[reason]
      : REASONS.invalid;

  return (
    <StandalonePage>
      <StatusPage
        icon={content.icon}
        iconClassName="text-destructive"
        title={content.title}
        description={content.description}
        action={
          <Button asChild variant="outline">
            <Link href="/login">Sign in with a password</Link>
          </Button>
        }
      />
    </StandalonePage>
  );
}
