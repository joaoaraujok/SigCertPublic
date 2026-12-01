import { redirect } from "next/navigation";

export default function LegacyStatsRedirectPage() {
  redirect("/admin/dashboard");
}
