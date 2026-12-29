"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, FileJson, ShieldAlert } from "lucide-react";
import { getJson } from "@/lib/apiClient";
import {
  DOCUMENTATION_URL,
  REPOSITORY_URL,
} from "@/lib/portalData";
import { validateIntegritySummary } from "@/lib/validation";
import type { HealthStatus } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";

interface PortalFooterProps {
  health: HealthStatus | null;
  healthLoading: boolean;
}

export default function PortalFooter({
  health,
  healthLoading,
}: PortalFooterProps) {
  const [integrity, setIntegrity] = useState<IntegritySummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJson("/data/api/integrity_summary.json", {
      validate: validateIntegritySummary,
      timeoutMs: 6000,
    })
      .then((data) => {
        if (!cancelled) setIntegrity(data);
      })
      .catch(() => {
        if (!cancelled) setIntegrity(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const operationalLabel = healthLoading
    ? "CHECKING SERVICES"
    : health?.status === "ok"
      ? "OPERATIONAL"
      : health
        ? "DEGRADED SERVICE"
        : "STATUS UNAVAILABLE";

  const checkpointLabel =
    integrity?.checkpoint.status === "verified"
      ? integrity.checkpoint.filename
      : "Checkpoint not verified in this session";

  return (
    <footer className="mt-10 border-t border-white/[0.08] bg-[#11181C]">
      <div className="mx-auto grid max-w-[1600px] gap-3 px-4 py-4 text-[10px] text-[#76857F] sm:px-6 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-center">
        <div className="flex items-start gap-2">
          <span
            aria-hidden="true"
            className={`mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
              health?.status === "ok"
                ? "bg-[#85B294] shadow-[0_0_8px_rgba(133,178,148,0.7)]"
                : health
                  ? "bg-[#D4A359]"
                  : "bg-[#76857F]"
            }`}
          />
          <div>
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.13em] text-[#A5B2AC]">
              {operationalLabel}
            </p>
            <p className="mt-0.5 font-mono text-[9px] text-[#76857F]">
              Demo gateway · browser-local session and alerts
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <FileJson className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8FA3AD]" />
          <div>
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.13em] text-[#A5B2AC]">
              ACTIVE MODEL CHECKPOINT
            </p>
            <p className="mt-0.5 break-all font-mono text-[9px] text-[#76857F]">
              {checkpointLabel}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4A359]" />
          <p className="font-mono text-[9px] leading-relaxed text-[#76857F]">
            Demonstration only. Local storage is not secure access control.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={DOCUMENTATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 border border-white/10 px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            Docs
            <ExternalLink className="h-3 w-3" />
          </Link>
          <Link
            href={REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 border border-white/10 px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            GitHub
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
