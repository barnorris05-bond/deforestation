import type { Metadata } from "next";
import RangerWorkspace from "@/components/portal/ranger/RangerWorkspace";

export const metadata: Metadata = {
  title: "Field Verification Desk — CANOPY // GFW",
  description:
    "Locate dispatched forest alerts and record ground-truth field verdicts.",
};

interface RangerPageProps {
  searchParams?: {
    alert?: string | string[];
  };
}

export default function RangerPage({ searchParams }: RangerPageProps) {
  const raw = searchParams?.alert;
  const initialAlertId =
    typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] ?? null : null;
  return <RangerWorkspace initialAlertId={initialAlertId} />;
}
