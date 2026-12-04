import { redirect } from "next/navigation";

/** /dashboard has no view of its own: the asset dashboard lives at /, its other tabs below here. */
export default function DashboardIndex() {
  redirect("/");
}
