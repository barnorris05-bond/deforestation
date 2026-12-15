import type { Metadata } from "next";
import LoginGateway from "@/components/portal/LoginGateway";
import { normalizeRoleId } from "@/lib/portalData";

export const metadata: Metadata = {
  title: "Role Gateway — CANOPY // GFW",
  description:
    "Enter the CANOPY // GFW demonstration workspace as Forest Command, Remote Sensing Analyst, Field Ranger or Calibration Auditor.",
};

interface LoginPageProps {
  searchParams?: {
    role?: string | string[];
    next?: string | string[];
  };
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeNextPath(value: string | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/portal/")) return null;
  if (value.startsWith("//")) return null;
  return value;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  const rawRole = firstParam(searchParams?.role);
  const initialRole = normalizeRoleId(rawRole);
  const nextPath = safeNextPath(firstParam(searchParams?.next));
  return <LoginGateway initialRole={initialRole} nextPath={nextPath} />;
}
