import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

export interface MetricCardProps {
  label: string;
  value: string;
  delta?: number;
  goodWhen?: "up" | "down";
  spark?: number[];
  loading?: boolean;
  onClick?: () => void;
}

function Sparkline({ points }: { points: number[] }) {
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const d = points
    .map((v, i) => `${i ? "L" : "M"}${(i / (points.length - 1)) * 100},${22 - ((v - min) / span) * 20}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-2 h-6 w-full text-sw-accent" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function MetricCard({ label, value, delta, goodWhen = "up", spark, loading, onClick }: MetricCardProps) {
  if (loading) return <div aria-busy="true" className="h-28 animate-pulse rounded-lg border border-sw-line bg-sw-surface" />;
  const Icon = !delta ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const good = !!delta && (delta > 0) === (goodWhen === "up");
  const tone = !delta ? "text-sw-muted" : good ? "text-sw-accent" : "text-sw-alert";
  const body = (
    <>
      <span className="block text-xs uppercase tracking-wide text-sw-muted">{label}</span>
      <span className="mt-1 block font-mono text-2xl">{value}</span>
      {delta !== undefined && (
        <span className={`flex items-center gap-1 text-xs ${tone}`}>
          <Icon className="h-3 w-3" aria-hidden />
          {delta > 0 ? "+" : ""}{delta.toFixed(1)}%
        </span>
      )}
      {spark && spark.length > 1 && <Sparkline points={spark} />}
    </>
  );
  const frame = "block w-full rounded-lg border border-sw-line bg-sw-surface p-4 text-left";
  return onClick
    ? <button type="button" onClick={onClick} className={`${frame} hover:border-sw-active`}>{body}</button>
    : <div className={frame}>{body}</div>;
}
