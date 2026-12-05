import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import { requireRole } from "@/lib/auth/session";
import { getAssetForPage } from "@/lib/db/assets";
import { getIssueFormPrefill } from "@/lib/db/issueForms";
import { getHodDirectory } from "@/lib/issueForms/hods";
import { IssueForm } from "@/components/assets/IssueForm";

export const metadata: Metadata = {
  title: "Issue equipment form",
  description:
    "Send the owner an equipment issue form to review and acknowledge.",
};

export default async function NewIssueFormPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["admin", "asset_manager"]);
  const { id } = await params;
  const asset = await getAssetForPage(id, session);
  if (!asset) notFound();
  // Read fresh on every visit: the owner, HOD list and last form can change between issues.
  const prefill = await getIssueFormPrefill(id, await getHodDirectory());
  if (!prefill) notFound();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link
        href={`/assets/${id}?tab=issue-forms`}
        className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1.5 text-sm sm:min-h-0"
      >
        <ArrowLeftIcon weight="bold" aria-hidden="true" className="h-4 w-4" />
        Back to {asset.assetTag}
      </Link>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">
          Issue equipment form
        </h1>
        <p className="text-muted-foreground text-sm break-words">
          {asset.assetTag} - {asset.name}. The owner gets an emailed link to
          review and acknowledge it.
        </p>
      </div>
      <IssueForm assetId={id} prefill={prefill} />
    </div>
  );
}
