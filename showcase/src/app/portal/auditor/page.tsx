import type { Metadata } from "next";
import AuditorWorkspace from "@/components/portal/auditor/AuditorWorkspace";

export const metadata: Metadata = {
  title: "Calibration & Audit — CANOPY // GFW",
  description:
    "Audit EuroSAT test metrics, temperature calibration, gap benchmark and local integrity verification.",
};

export default function AuditorPage() {
  return <AuditorWorkspace />;
}
