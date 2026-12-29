"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LockKeyhole,
  Map,
  MapPin,
  ScanSearch,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import CanopyEmblem from "@/components/portal/CanopyEmblem";
import StatusBadge from "@/components/portal/StatusBadge";
import { getJson } from "@/lib/apiClient";
import {
  DEMO_PASSKEY,
  ROLES,
  ROLE_PREVIEW_ORDER,
  isRoleId,
} from "@/lib/portalData";
import {
  describeApiError,
  validateGapSummary,
  validateHealth,
  validateMetrics,
} from "@/lib/validation";
import { usePortalAuth } from "@/state/portalAuth";
import type { GapSummary } from "@/types/gapAnalysis";
import type { HealthStatus, MetricsSummary } from "@/types/metrics";
import type { RoleId } from "@/types/portal";

interface LoginGatewayProps {
  initialRole: RoleId;
  nextPath: string | null;
}

const ROLE_ICONS: Record<RoleId, React.ReactNode> = {
  command: <Map className="h-4 w-4" />,
  analyst: <ScanSearch className="h-4 w-4" />,
  ranger: <MapPin className="h-4 w-4" />,
  auditor: <ShieldCheck className="h-4 w-4" />,
};

const STAGES = [
  "INGEST",
  "CALIBRATE",
  "CLASSIFY",
  "DIFFERENCE",
  "BENCHMARK",
  "AUDIT",
] as const;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function RadialGauge({ value }: { value: number | null }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const clamped = value === null ? 0 : Math.max(0, Math.min(1, value));
  const offset = circumference * (1 - clamped);
  const label = value === null ? "—" : `${(value * 100).toFixed(1)}%`;
  return (
    <div className="relative h-[132px] w-[132px] shrink-0">
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full"
        role="img"
        aria-label={
          value === null
            ? "EuroSAT test accuracy unavailable"
            : `EuroSAT test accuracy ${label}`
        }
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="8"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#85B294"
          strokeWidth="8"
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 60 60)"
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
        />
        <circle
          cx="60"
          cy="60"
          r="34"
          fill="rgba(133,178,148,0.03)"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="0.7"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-[23px] font-bold leading-none text-[#EEF2F0]">
          {label}
        </span>
        <span className="mt-1 font-mono text-[7px] font-bold uppercase tracking-[0.13em] text-[#76857F]">
          TEST ACCURACY
        </span>
      </div>
    </div>
  );
}

export default function LoginGateway({
  initialRole,
  nextPath,
}: LoginGatewayProps) {
  const router = useRouter();
  const { loginWithCredentials } = usePortalAuth();
  const [selectedRole, setSelectedRole] = useState<RoleId>(initialRole);
  const [email, setEmail] = useState(ROLES[initialRole].email);
  const [passkey, setPasskey] = useState(DEMO_PASSKEY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [gap, setGap] = useState<GapSummary | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(true);
  const [readinessErrors, setReadinessErrors] = useState<string[]>([]);
  const requestIdRef = useRef(0);

  const loadReadiness = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setReadinessLoading(true);
    setReadinessErrors([]);
    const results = await Promise.allSettled([
      getJson("/api/health", { validate: validateHealth, timeoutMs: 7000 }),
      getJson("/api/v1/metrics", { validate: validateMetrics, timeoutMs: 7000 }),
      getJson("/api/v1/gap-analysis", {
        validate: validateGapSummary,
        timeoutMs: 7000,
      }),
    ]);
    if (requestId !== requestIdRef.current) return;

    const errors: string[] = [];
    if (results[0].status === "fulfilled") {
      setHealth(results[0].value);
    } else {
      setHealth(null);
      errors.push("Health");
    }
    if (results[1].status === "fulfilled") {
      setMetrics(results[1].value);
    } else {
      setMetrics(null);
      errors.push("Metrics");
    }
    if (results[2].status === "fulfilled") {
      setGap(results[2].value);
    } else {
      setGap(null);
      errors.push("Gap analysis");
    }
    if (errors.length > 0) {
      const firstRejected = results.find(
        (result): result is PromiseRejectedResult => result.status === "rejected"
      );
      setReadinessErrors([
        `${errors.join(", ")} request failed: ${describeApiError(firstRejected?.reason)}`,
      ]);
    }
    setReadinessLoading(false);
  }, []);

  useEffect(() => {
    void loadReadiness();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadReadiness]);

  const selectRole = (roleId: RoleId) => {
    if (submitting) return;
    setSelectedRole(roleId);
    setEmail(ROLES[roleId].email);
    setPasskey(DEMO_PASSKEY);
    setError(null);
    setToast(null);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("role", roleId);
      if (nextPath) params.set("next", nextPath);
      else params.delete("next");
      window.history.replaceState(null, "", `/login?${params.toString()}`);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setToast(null);

    if (!isRoleId(selectedRole)) {
      setError("Select a valid portal role.");
      return;
    }
    const profile = ROLES[selectedRole];
    if (!email.trim()) {
      setError("Enter the role email address.");
      return;
    }
    if (email.trim().toLowerCase() !== profile.email.toLowerCase()) {
      setError(`The email must match ${profile.email} for this role.`);
      return;
    }
    if (!passkey) {
      setError("Enter the demo passkey.");
      return;
    }

    setSubmitting(true);
    try {
      await delay(650);
      const result = await loginWithCredentials(email, passkey, selectedRole);
      if (!result.ok) {
        setError(result.error ?? "The demo session could not be created.");
        setSubmitting(false);
        return;
      }
      const destination = nextPath ?? profile.workspaceHref;
      setToast(`Demo session active. Opening ${profile.shortName}...`);
      await delay(350);
      router.push(destination);
    } catch {
      setError("The demo session could not be created. Try again.");
      setSubmitting(false);
    }
  };

  const profile = ROLES[selectedRole];
  const temperatureValue =
    metrics?.temperature ??
    (typeof health?.calibration_temperature === "number"
      ? health.calibration_temperature
      : null);
  const temperatureConfirmed =
    typeof metrics?.temperature === "number" &&
    Math.abs(metrics.temperature - 0.5794) < 5e-4
      ? true
      : typeof health?.calibration_temperature === "number" &&
        Math.abs(health.calibration_temperature - 0.5794) < 5e-4;
  const gapConfirmed = gap !== null && gap.n_tiles > 0;

  const readinessChecks: Array<{
    label: string;
    status: "ok" | "warn" | "loading";
    tag: string;
    detail: string;
  }> = [
    {
      label: "ResNet50 ONNX Runtime",
      status: readinessLoading
        ? "loading"
        : health?.onnx_ready
          ? "ok"
          : "warn",
      tag: readinessLoading
        ? "CHECKING"
        : health?.onnx_ready
          ? "READY"
          : health
            ? "NOT READY"
            : "UNAVAILABLE",
      detail: health
        ? `Artifact present: ${health.onnx_ready ? "yes" : "no"} · mode ${health.runtime_mode}`
        : "No health response from /api/health",
    },
    {
      label: "Temperature Calibration T=0.5794",
      status: readinessLoading
        ? "loading"
        : temperatureConfirmed
          ? "ok"
          : "warn",
      tag: readinessLoading
        ? "CHECKING"
        : temperatureConfirmed
          ? "CONFIRMED"
          : "NOT CONFIRMED",
      detail:
        temperatureValue !== null
          ? `Fitted T = ${temperatureValue.toFixed(4)}`
          : "No temperature value in API payloads",
    },
    {
      label: "Hansen GFC Gap Index",
      status: readinessLoading ? "loading" : gapConfirmed ? "ok" : "warn",
      tag: readinessLoading
        ? "CHECKING"
        : gapConfirmed
          ? "READY"
          : "UNAVAILABLE",
      detail: gap
        ? `${gap.n_tiles} tiles · Q2 ${gap.quadrant_counts.Q2} · agreement ${(gap.metrics.agreement_rate * 100).toFixed(2)}%`
        : "No response from /api/v1/gap-analysis",
    },
  ];

  return (
    <main className="login-surface relative min-h-screen overflow-hidden bg-[#11181C] text-[#EEF2F0]">
      <div
        aria-hidden="true"
        className="scanlines-overlay pointer-events-none fixed inset-0 z-0"
      />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[1480px] flex-col px-4 py-5 sm:px-7 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 border border-white/10 bg-[#11181c]/20 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.11em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/45 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to overview
          </Link>
          <div className="flex items-center gap-2">
            <CanopyEmblem size={26} className="text-[#85B294]" />
            <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#A5B2AC]">
              CANOPY <span className="text-[#85B294]">{"//"}</span> GFW
            </span>
            <StatusBadge tone="demo" className="ml-1">
              Demo gateway
            </StatusBadge>
          </div>
        </header>

        <div className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:py-6">
          <section aria-labelledby="login-heading" className="min-w-0">
            <p className="telemetry-kicker mb-3 text-[#85B294]">
              [ CANOPY-GFW // SECURE ROLE GATEWAY ]
            </p>
            <h1
              id="login-heading"
              className="display-heading max-w-2xl text-4xl font-extrabold text-[#EEF2F0] sm:text-5xl xl:text-6xl"
            >
              One workspace for every forest decision.
            </h1>
            <p className="mt-4 max-w-xl font-mono text-[12px] leading-relaxed text-[#C2D5C9] sm:text-[13px]">
              Signed sessions carry model calibration metadata, spatial
              quadrant context and reproducible audit information.
            </p>

            <div className="mt-6 border border-white/[0.09] bg-[#1A2429]/85 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="telemetry-kicker text-[10px] text-[#76857F]">
                    MODEL READINESS
                  </p>
                  <p className="mt-1 text-[10px] text-[#76857F]">
                    Live checks from `/api/health`, `/api/v1/metrics` and
                    `/api/v1/gap-analysis`.
                  </p>
                </div>
                <StatusBadge
                  tone={
                    readinessLoading
                      ? "muted"
                      : readinessErrors.length > 0
                        ? "warn"
                        : "live"
                  }
                  dot
                >
                  {readinessLoading
                    ? "Probing API"
                    : readinessErrors.length > 0
                      ? "Partial data"
                      : "Live API"}
                </StatusBadge>
              </div>

              <div className="mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                <RadialGauge value={metrics?.accuracy ?? null} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#EEF2F0]">
                    EuroSAT Test Accuracy
                  </p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed text-[#76857F]">
                    {metrics
                      ? `${metrics.n_samples.toLocaleString("en-US")} holdout tiles · macro-F1 ${metrics.macro_f1.toFixed(4)} · κ ${metrics.cohen_kappa.toFixed(4)}`
                      : readinessLoading
                        ? "Loading metrics artifact..."
                        : "Metrics artifact unavailable. No fallback number is shown."}
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {readinessChecks.map((check) => (
                      <li
                        key={check.label}
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/[0.06] pt-1.5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              check.status === "ok"
                                ? "bg-[#85B294] shadow-[0_0_7px_rgba(133,178,148,0.75)]"
                                : check.status === "warn"
                                  ? "bg-[#D4A359]"
                                  : "animate-pulse bg-[#76857F] motion-reduce:animate-none"
                            }`}
                          />
                          <span className="min-w-0">
                            <span className="block font-mono text-[10px] font-bold text-[#A5B2AC]">
                              {check.label}
                            </span>
                            <span className="block font-mono text-[8px] leading-relaxed text-[#76857F]">
                              {check.detail}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[8px] font-bold uppercase tracking-[0.1em] ${
                            check.status === "ok"
                              ? "text-[#A5B2AC]"
                              : check.status === "warn"
                                ? "text-[#E0C08A]"
                                : "text-[#76857F]"
                          }`}
                        >
                          {check.tag}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {readinessErrors.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[#D4A359]/25 bg-[#D4A359]/[0.05] px-2.5 py-2 font-mono text-[9px] text-[#E0C08A]">
                      <span>{readinessErrors[0]}</span>
                      <button
                        type="button"
                        onClick={() => void loadReadiness()}
                        className="border border-[#D4A359]/40 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-[#EEF2F0] hover:bg-[#D4A359]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-white/[0.07] pt-3 font-mono text-[8px] font-bold uppercase tracking-[0.13em] text-[#76857F]">
                {STAGES.map((stage, index) => (
                  <span key={stage} className="inline-flex items-center gap-2">
                    <span>{stage}</span>
                    {index < STAGES.length - 1 && (
                      <span className="text-[#3C4742]" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 border-l-2 border-[#D4A359]/60 bg-[#D4A359]/[0.04] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#A5B2AC]">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4A359]" />
              <p>
                This is a frontend demonstration gateway. Demo credentials and
                browser-local sessions do not provide secure access control or
                server-side authentication.
              </p>
            </div>
          </section>

          <section
            aria-labelledby="role-selector-heading"
            className="min-w-0 border border-white/[0.1] bg-[#1A2429]/88 p-4 backdrop-blur-md sm:p-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="telemetry-kicker text-[10px] text-[#D4A359]">
                  [ SELECT OPERATIONAL ROLE ]
                </p>
                <h2
                  id="role-selector-heading"
                  className="mt-1 font-display text-xl font-bold uppercase tracking-[0.04em] text-[#EEF2F0]"
                >
                  Choose your workspace
                </h2>
              </div>
              <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                Demo profiles · localStorage session
              </span>
            </div>

            <div
              className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2"
              role="group"
              aria-label="Portal roles"
            >
              {ROLE_PREVIEW_ORDER.map((roleId, index) => {
                const role = ROLES[roleId];
                const active = selectedRole === roleId;
                return (
                  <button
                    key={roleId}
                    type="button"
                    onClick={() => selectRole(roleId)}
                    aria-pressed={active}
                    disabled={submitting}
                    className={`group relative flex flex-col border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] disabled:cursor-not-allowed disabled:opacity-60 ${
                      active
                        ? "bg-white/[0.055]"
                        : "border-white/[0.08] bg-white/[0.015] hover:border-white/25"
                    }`}
                    style={{
                      borderColor: active ? role.accent : undefined,
                      boxShadow: active
                        ? `inset 0 0 0 1px ${role.accent}33`
                        : undefined,
                    }}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className="flex h-7 w-7 items-center justify-center border"
                        style={{
                          borderColor: `${role.accent}55`,
                          backgroundColor: `${role.accent}12`,
                          color: role.accent,
                        }}
                      >
                        {ROLE_ICONS[roleId]}
                      </span>
                      {active ? (
                        <CheckCircle2
                          className="h-4 w-4"
                          style={{ color: role.accent }}
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="font-mono text-[9px] font-bold text-[#76857F]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                      )}
                    </span>
                    <span className="mt-2.5 font-mono text-[11px] font-bold leading-tight text-[#EEF2F0]">
                      {role.loginCardTitle}
                    </span>
                    <span className="mt-1 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#76857F]">
                      {role.loginCardSubtitle}
                    </span>
                    <span className="mt-2 font-mono text-[9px] font-medium normal-case tracking-normal text-[#76857F]">
                      {role.user}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
              <div
                className="border-l-2 px-3 py-2"
                style={{
                  borderLeftColor: profile.accent,
                  backgroundColor: `${profile.accent}0B`,
                }}
              >
                <p className="font-mono text-[10px] font-bold text-[#EEF2F0]">
                  {profile.displayName}
                </p>
                <p className="mt-0.5 font-mono text-[9px] leading-relaxed text-[#C2D5C9]">
                  {profile.description}
                </p>
              </div>

              <div>
                <label htmlFor="login-email" className="portal-label">
                  Role email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={submitting}
                  className="portal-field"
                  placeholder="role@canopy-gfw.org"
                  aria-describedby="login-email-hint"
                />
                <p
                  id="login-email-hint"
                  className="mt-1 font-mono text-[8px] leading-relaxed text-[#76857F]"
                >
                  Official demo identity: {profile.email}
                </p>
              </div>

              <div>
                <label htmlFor="login-passkey" className="portal-label">
                  Demo passkey
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#76857F]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-passkey"
                    name="passkey"
                    type="password"
                    autoComplete="current-password"
                    value={passkey}
                    onChange={(event) => setPasskey(event.target.value)}
                    disabled={submitting}
                    className="portal-field pl-9"
                    aria-describedby="login-passkey-hint"
                  />
                </div>
                <p
                  id="login-passkey-hint"
                  className="mt-1 font-mono text-[8px] leading-relaxed text-[#76857F]"
                >
                  The demonstration passkey is pre-filled and masked. No server
                  authentication check runs.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="border border-[#D46A4C]/40 bg-[#D46A4C]/[0.07] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#EBB8A8]"
                >
                  {error}
                </div>
              )}

              {nextPath && (
                <p className="border border-white/[0.07] bg-[#11181c]/20 px-3 py-2 font-mono text-[9px] text-[#C2D5C9]">
                  After sign-in: <span className="text-[#EEF2F0]">{nextPath}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="portal-btn-primary w-full py-3 text-[11px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
              >
                {submitting ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-3.5 animate-spin rounded-full border border-[#85B294]/30 border-t-[#85B294] motion-reduce:animate-none"
                    />
                    Authenticating session...
                  </>
                ) : (
                  <>
                    {profile.ctaLabel.replace(/\s*→$/, "")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>

              {submitting && (
                <p
                  role="status"
                  className="text-center font-mono text-[9px] uppercase tracking-[0.1em] text-[#76857F]"
                >
                  Authenticating session &amp; loading telemetry...
                </p>
              )}
            </form>

            <p className="mt-4 border-t border-white/[0.07] pt-3 font-mono text-[8px] leading-relaxed text-[#76857F]">
              Demo gateway only. Do not use real credentials or sensitive data.
              The session is stored under{" "}
              <code className="text-[#C2D5C9]">canopy_portal_session</code>.
            </p>
          </section>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-md items-start gap-2 border border-[#85B294]/45 bg-[#1A2429]/95 px-4 py-3 font-mono text-[10px] text-[#C9DDD1] shadow-[0_16px_40px_rgba(0,0,0,0.5)] sm:left-auto sm:right-6 sm:mx-0"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#85B294]" />
          <span>{toast}</span>
        </div>
      )}
    </main>
  );
}
