import type { Metadata } from "next";
import AnalystWorkspace from "@/components/portal/analyst/AnalystWorkspace";

export const metadata: Metadata = {
  title: "Patch & Grad-CAM Lab — CANOPY // GFW",
  description:
    "Inspect EuroSAT Grad-CAM samples, run satellite patch inference and dispatch analyst verdicts.",
};

interface AnalystPageProps {
  searchParams?: {
    tile?: string | string[];
  };
}

export default function AnalystPage({ searchParams }: AnalystPageProps) {
  const raw = searchParams?.tile;
  const initialTileId =
    typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] ?? null : null;
  return <AnalystWorkspace initialTileId={initialTileId} />;
}
