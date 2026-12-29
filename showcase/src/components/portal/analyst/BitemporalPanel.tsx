import EmptyState from "@/components/portal/EmptyState";
import StatusBadge from "@/components/portal/StatusBadge";

export interface BitemporalView {
  badgeText: string;
  badgeTone: "live" | "demo" | "warn";
  isFallback: boolean;
  t1Class: string | null;
  t2Class: string | null;
  confT1: number | null;
  confT2: number | null;
  forestProbT1: number | null;
  forestProbT2: number | null;
  forestDelta: number | null;
  ndviDelta: number | null;
  hansenStatus: string | null;
  resultLabel: string;
  resultDetail: string;
  resultColor: string;
  caveat: string;
  runtimeBackend?: string | null;
  transitionScore?: number | null;
  changeCategory?: string | null;
  spectralL1Delta?: number | null;
  t1Image?: string | null;
  t2Image?: string | null;
  t1Caption?: string;
  t2Caption?: string;
}

interface BitemporalPanelProps {
  view: BitemporalView | null;
  emptyMessage: string;
}

function fixedOrUnavailable(
  value: number | null | undefined,
  digits = 4
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "Not available";
  }
  return value.toFixed(digits);
}

function signedOrUnavailable(
  value: number | null | undefined,
  digits = 4
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "Not available";
  }
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

export default function BitemporalPanel({
  view,
  emptyMessage,
}: BitemporalPanelProps) {
  if (!view) {
    return (
      <EmptyState
        title="No bi-temporal comparison"
        message={emptyMessage}
      />
    );
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={view.badgeTone}>{view.badgeText}</StatusBadge>
        {view.runtimeBackend && (
          <StatusBadge tone={view.isFallback ? "warn" : "live"}>
            backend: {view.runtimeBackend}
          </StatusBadge>
        )}
      </div>

      {(view.t1Image || view.t2Image) && (
        <div className="grid grid-cols-2 gap-2">
          <figure className="min-w-0 border border-white/[0.08] bg-[#11181c]/30 p-2">
            {view.t1Image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={view.t1Image}
                alt={view.t1Caption ?? "T1 baseline image"}
                className="aspect-square w-full border border-white/[0.06] object-contain"
              />
            )}
            <figcaption className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
              {view.t1Caption ?? "T1 baseline"}
            </figcaption>
          </figure>
          <figure className="min-w-0 border border-white/[0.08] bg-[#11181c]/30 p-2">
            {view.t2Image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={view.t2Image}
                alt={view.t2Caption ?? "T2 target image"}
                className="aspect-square w-full border border-white/[0.06] object-contain"
              />
            )}
            <figcaption className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
              {view.t2Caption ?? "T2 target"}
            </figcaption>
          </figure>
        </div>
      )}

      <div
        className="border p-3"
        style={{
          borderColor: `${view.resultColor}66`,
          backgroundColor: `${view.resultColor}0D`,
        }}
      >
        <p
          className="font-display text-lg font-bold uppercase tracking-[0.04em] sm:text-xl"
          style={{ color: view.resultColor }}
        >
          {view.resultLabel}
        </p>
        <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-[#A5B2AC]">
          {view.resultDetail}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 border border-white/[0.08] bg-[#11181c]/20 p-3 font-mono text-[10px] sm:grid-cols-4">
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            T1 baseline class
          </dt>
          <dd className="mt-0.5 break-words font-bold text-[#EEF2F0]">
            {view.t1Class ?? "Not available"}
          </dd>
          <dd className="mt-0.5 text-[8px] text-[#76857F]">
            conf {view.confT1 !== null ? `${(view.confT1 * 100).toFixed(2)}%` : "not supplied"}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            T2 target class
          </dt>
          <dd className="mt-0.5 break-words font-bold text-[#EEF2F0]">
            {view.t2Class ?? "Not available"}
          </dd>
          <dd className="mt-0.5 text-[8px] text-[#76857F]">
            conf {view.confT2 !== null ? `${(view.confT2 * 100).toFixed(2)}%` : "not supplied"}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            P(Forest) T1
          </dt>
          <dd className="mt-0.5 text-[#A5B2AC]">
            {view.forestProbT1 !== null
              ? `${(view.forestProbT1 * 100).toFixed(2)}%`
              : "Not returned"}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            P(Forest) T2
          </dt>
          <dd className="mt-0.5 text-[#A5B2AC]">
            {view.forestProbT2 !== null
              ? `${(view.forestProbT2 * 100).toFixed(2)}%`
              : "Not returned"}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Forest probability delta
          </dt>
          <dd className="mt-0.5 text-[#A5B2AC]">
            {signedOrUnavailable(view.forestDelta)}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            NDVI delta
          </dt>
          <dd className="mt-0.5 text-[#E0C08A]">
            {signedOrUnavailable(view.ndviDelta, 3)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Hansen GFC lossyear status
          </dt>
          <dd className="mt-0.5 break-words text-[#E0C08A]">
            {view.hansenStatus ?? "Not available"}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Change score
          </dt>
          <dd className="mt-0.5 text-[#A5B2AC]">
            {fixedOrUnavailable(view.transitionScore)}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Spectral L1 delta
          </dt>
          <dd className="mt-0.5 text-[#A5B2AC]">
            {fixedOrUnavailable(view.spectralL1Delta)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Change category
          </dt>
          <dd className="mt-0.5 break-words text-[#A5B2AC]">
            {view.changeCategory ?? "Not available"}
          </dd>
        </div>
      </dl>

      <p className="border-l-2 border-[#D4A359]/50 bg-[#D4A359]/[0.04] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#A5B2AC]">
        {view.caveat}
      </p>
    </div>
  );
}
