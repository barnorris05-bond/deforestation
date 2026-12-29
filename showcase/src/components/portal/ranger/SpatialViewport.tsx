"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Minus,
  Plus,
} from "lucide-react";
import {
  QUADRANT_META,
  QUADRANT_ORDER,
  STATUS_META,
} from "@/lib/portalData";
import type { PortalAlert } from "@/types/alerts";
import type {
  GapFeature,
  GapFeatureCollection,
  QuadrantFilter,
  QuadrantId,
} from "@/types/gapAnalysis";

interface SpatialViewportProps {
  collection: GapFeatureCollection | null;
  alerts: PortalAlert[];
  selectedFeatureId: string | null;
  selectedAlertId: string | null;
  onSelectFeature: (feature: GapFeature) => void;
  onSelectAlert: (alert: PortalAlert) => void;
}

const WIDTH = 800;
const HEIGHT = 520;
const PADDING = 42;

interface ParsedFeature {
  key: string;
  feature: GapFeature;
  quad: QuadrantId;
  center: [number, number];
  points: Array<[number, number]>;
}

function parseFeatures(collection: GapFeatureCollection | null): {
  valid: ParsedFeature[];
  skipped: number;
} {
  if (!collection) return { valid: [], skipped: 0 };
  const valid: ParsedFeature[] = [];
  let skipped = 0;
  collection.features.forEach((feature, index) => {
    if (!feature || feature.type !== "Feature") {
      skipped += 1;
      return;
    }
    const props = feature.properties;
    if (!props || !QUADRANT_ORDER.includes(props.gap_quadrant)) {
      skipped += 1;
      return;
    }
    const geometry = feature.geometry;
    if (
      !geometry ||
      geometry.type !== "Polygon" ||
      !Array.isArray(geometry.coordinates) ||
      !Array.isArray(geometry.coordinates[0]) ||
      geometry.coordinates[0].length < 3
    ) {
      skipped += 1;
      return;
    }
    const ring = geometry.coordinates[0];
    const points: Array<[number, number]> = [];
    for (const point of ring) {
      if (
        !Array.isArray(point) ||
        point.length < 2 ||
        typeof point[0] !== "number" ||
        typeof point[1] !== "number" ||
        !Number.isFinite(point[0]) ||
        !Number.isFinite(point[1])
      ) {
        skipped += 1;
        return;
      }
      points.push([point[0], point[1]]);
    }
    const center: [number, number] =
      Array.isArray(props.center) &&
      props.center.length === 2 &&
      props.center.every((value) => typeof value === "number" && Number.isFinite(value))
        ? [props.center[0], props.center[1]]
        : [points[0][0], points[0][1]];
    valid.push({
      key: `feature-${feature.id ?? index}`,
      feature,
      quad: props.gap_quadrant,
      center,
      points,
    });
  });
  return { valid, skipped };
}

function hasAlertCoordinates(
  alert: PortalAlert
): alert is PortalAlert & { lat: number; lon: number } {
  return (
    typeof alert.lat === "number" &&
    Number.isFinite(alert.lat) &&
    typeof alert.lon === "number" &&
    Number.isFinite(alert.lon) &&
    Math.abs(alert.lat) <= 90 &&
    Math.abs(alert.lon) <= 180
  );
}

function keyboardActivate(event: React.KeyboardEvent, action: () => void): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
}

export default function SpatialViewport({
  collection,
  alerts,
  selectedFeatureId,
  selectedAlertId,
  onSelectFeature,
  onSelectAlert,
}: SpatialViewportProps) {
  const [filter, setFilter] = useState<QuadrantFilter>("ALL");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const parsed = useMemo(() => parseFeatures(collection), [collection]);

  const projection = useMemo(() => {
    const lonValues: number[] = [];
    const latValues: number[] = [];
    for (const item of parsed.valid) {
      for (const [lon, lat] of item.points) {
        lonValues.push(lon);
        latValues.push(lat);
      }
    }
    const plottedAlerts = alerts.filter(hasAlertCoordinates);
    for (const alert of plottedAlerts) {
      lonValues.push(alert.lon);
      latValues.push(alert.lat);
    }
    if (lonValues.length === 0 || latValues.length === 0) return null;

    let minLon = Math.min(...lonValues);
    let maxLon = Math.max(...lonValues);
    let minLat = Math.min(...latValues);
    let maxLat = Math.max(...latValues);
    if (maxLon - minLon < 1e-7) {
      minLon -= 0.0005;
      maxLon += 0.0005;
    }
    if (maxLat - minLat < 1e-7) {
      minLat -= 0.0005;
      maxLat += 0.0005;
    }

    const midLat = (minLat + maxLat) / 2;
    const lonFactor = Math.max(0.01, Math.cos((midLat * Math.PI) / 180));
    const lonSpan = (maxLon - minLon) * lonFactor;
    const latSpan = maxLat - minLat;
    const scale = Math.min(
      (WIDTH - PADDING * 2) / lonSpan,
      (HEIGHT - PADDING * 2) / latSpan
    );
    const drawWidth = lonSpan * scale;
    const drawHeight = latSpan * scale;
    const offsetX = (WIDTH - drawWidth) / 2;
    const offsetY = (HEIGHT - drawHeight) / 2;

    const project = (lon: number, lat: number): [number, number] => [
      offsetX + (lon - minLon) * lonFactor * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    const projectedFeatures = parsed.valid.map((item) => ({
      ...item,
      projectedPoints: item.points.map(([lon, lat]) => project(lon, lat)),
      projectedCenter: project(item.center[0], item.center[1]),
    }));
    const projectedAlerts = plottedAlerts.map((alert) => ({
      alert,
      point: project(alert.lon, alert.lat),
    }));

    return {
      minLon,
      maxLon,
      minLat,
      maxLat,
      project,
      projectedFeatures,
      projectedAlerts,
    };
  }, [alerts, parsed.valid]);

  const unplottedAlerts = alerts.filter((alert) => !hasAlertCoordinates(alert));
  const visibleFeatures =
    projection?.projectedFeatures.filter(
      (item) => filter === "ALL" || item.quad === filter
    ) ?? [];
  const visibleAlerts =
    projection?.projectedAlerts.filter(
      ({ alert }) => filter === "ALL" || alert.quadrant === filter
    ) ?? [];

  const filterCounts = useMemo(() => {
    const counts: Record<QuadrantFilter, number> = {
      ALL: parsed.valid.length + alerts.length,
      Q1: 0,
      Q2: 0,
      Q3: 0,
      Q4: 0,
    };
    for (const item of parsed.valid) counts[item.quad] += 1;
    for (const alert of alerts) counts[alert.quadrant] += 1;
    return counts;
  }, [alerts, parsed.valid]);

  const adjustZoom = (next: number) => {
    const clamped = Math.max(1, Math.min(6, next));
    setZoom(clamped);
    const maxPanX = (WIDTH / 2) * (1 - 1 / clamped);
    const maxPanY = (HEIGHT / 2) * (1 - 1 / clamped);
    setPan((current) => ({
      x: Math.max(-maxPanX, Math.min(maxPanX, current.x)),
      y: Math.max(-maxPanY, Math.min(maxPanY, current.y)),
    }));
  };

  const panBy = (dx: number, dy: number) => {
    const maxPanX = (WIDTH / 2) * (1 - 1 / zoom);
    const maxPanY = (HEIGHT / 2) * (1 - 1 / zoom);
    setPan((current) => ({
      x: Math.max(-maxPanX, Math.min(maxPanX, current.x + dx / zoom)),
      y: Math.max(-maxPanY, Math.min(maxPanY, current.y + dy / zoom)),
    }));
  };

  const fitData = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const centerX = WIDTH / 2 + pan.x;
  const centerY = HEIGHT / 2 + pan.y;
  const transform = `translate(${WIDTH / 2} ${HEIGHT / 2}) scale(${zoom}) translate(${-centerX} ${-centerY})`;

  const activeFilterLabel =
    filter === "ALL" ? "all quadrants" : `quadrant ${filter}`;

  const summary =
    projection === null
      ? "No valid coordinates to plot."
      : `Tile coordinate viewport with ${visibleFeatures.length} GeoJSON features and ${visibleAlerts.length} dispatched alerts for ${activeFilterLabel}.`;

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Filter viewport by quadrant"
        >
          {(["ALL", ...QUADRANT_ORDER] as QuadrantFilter[]).map((item) => {
            const active = filter === item;
            const color =
              item === "ALL" ? "#E6EAE8" : QUADRANT_META[item].color;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                aria-pressed={active}
                className={`border px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.09em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B] ${
                  active
                    ? "bg-white/[0.08]"
                    : "border-white/10 text-[#6C7974] hover:border-white/25 hover:text-[#E6EAE8]"
                }`}
                style={
                  active
                    ? { borderColor: color, color }
                    : undefined
                }
              >
                {item}
                <span className="ml-1 text-[8px] text-[#6C7974]">
                  {filterCounts[item]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Viewport controls">
          <button
            type="button"
            onClick={() => panBy(0, 80)}
            aria-label="Pan up"
            disabled={zoom <= 1}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => panBy(0, -80)}
            aria-label="Pan down"
            disabled={zoom <= 1}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => panBy(80, 0)}
            aria-label="Pan left"
            disabled={zoom <= 1}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => panBy(-80, 0)}
            aria-label="Pan right"
            disabled={zoom <= 1}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-5 w-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={() => adjustZoom(zoom / 1.4)}
            aria-label="Zoom out"
            disabled={zoom <= 1}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[34px] text-center font-mono text-[9px] font-bold text-[#CFD8D4]">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(zoom * 1.4)}
            aria-label="Zoom in"
            disabled={zoom >= 6}
            className="flex h-7 w-7 items-center justify-center border border-white/10 text-[#CFD8D4] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fitData}
            className="inline-flex h-7 items-center gap-1 border border-white/10 px-2 font-mono text-[8px] font-bold uppercase tracking-[0.08em] text-[#CFD8D4] hover:border-[#7DA88B]/40 hover:text-[#7DA88B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden border border-white/[0.1] bg-[#0F1417]">
        <div className="pointer-events-none absolute left-2 top-2 z-10 border border-white/10 bg-[#0F1417]/85 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[#6C7974]">
          OGC:CRS84 longitude / latitude · not a basemap
        </div>

        {!projection ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-2 px-4 text-center sm:h-[420px]">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#CFD8D4]">
              No valid spatial features
            </p>
            <p className="max-w-md font-mono text-[10px] leading-relaxed text-[#6C7974]">
              The GeoJSON file did not provide polygon coordinates or geolocated
              alerts. Check the data source before field verification.
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full touch-pan-y select-none"
            role="group"
            aria-label={summary}
            preserveAspectRatio="xMidYMid meet"
          >
            <title>{summary}</title>
            <rect
              x="0"
              y="0"
              width={WIDTH}
              height={HEIGHT}
              fill="#0F1417"
            />
            <g transform={transform}>
              {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                const lon = projection.minLon + (projection.maxLon - projection.minLon) * tick;
                const lat = projection.minLat + (projection.maxLat - projection.minLat) * tick;
                const pLon = projection.project(lon, projection.minLat);
                const pLat = projection.project(projection.minLon, lat);
                return (
                  <g key={tick}>
                    <line
                      x1={pLon[0]}
                      y1={0}
                      x2={pLon[0]}
                      y2={HEIGHT}
                      stroke="rgba(255,255,255,0.075)"
                      strokeWidth="0.7"
                      strokeDasharray="3 5"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={0}
                      y1={pLat[1]}
                      x2={WIDTH}
                      y2={pLat[1]}
                      stroke="rgba(255,255,255,0.075)"
                      strokeWidth="0.7"
                      strokeDasharray="3 5"
                      vectorEffect="non-scaling-stroke"
                    />
                    {zoom <= 2.2 && (
                      <>
                        <text
                          x={pLon[0] + 4 / zoom}
                          y={HEIGHT - 9 / zoom}
                          className="fill-[#6C7974] font-mono"
                          fontSize={8.5 / zoom}
                        >
                          {lon.toFixed(3)}°
                        </text>
                        <text
                          x={9 / zoom}
                          y={pLat[1] - 4 / zoom}
                          className="fill-[#6C7974] font-mono"
                          fontSize={8.5 / zoom}
                        >
                          {lat.toFixed(3)}°
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              <line
                x1={centerX}
                y1={0}
                x2={centerX}
                y2={HEIGHT}
                stroke="rgba(125,168,139,0.26)"
                strokeWidth="0.8"
                strokeDasharray="8 5"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={0}
                y1={centerY}
                x2={WIDTH}
                y2={centerY}
                stroke="rgba(125,168,139,0.26)"
                strokeWidth="0.8"
                strokeDasharray="8 5"
                vectorEffect="non-scaling-stroke"
              />

              {visibleFeatures.map((item) => {
                const meta = QUADRANT_META[item.quad];
                const selected = selectedFeatureId === String(item.feature.id);
                const points = item.projectedPoints
                  .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
                  .join(" ");
                const [cx, cy] = item.projectedCenter;
                return (
                  <g key={item.key}>
                    <polygon
                      points={points}
                      fill={meta.color}
                      fillOpacity={selected ? 0.34 : 0.11}
                      stroke={selected ? "#E6EAE8" : meta.color}
                      strokeOpacity={selected ? 1 : 0.65}
                      strokeWidth={selected ? 1.8 : 0.8}
                      vectorEffect="non-scaling-stroke"
                      tabIndex={0}
                      role="button"
                      aria-label={`GeoJSON tile ${item.feature.id ?? ""}, quadrant ${item.quad}, T1 ${item.feature.properties.class_T1}, T2 ${item.feature.properties.class_T2}`}
                      onClick={() => onSelectFeature(item.feature)}
                      onKeyDown={(event) =>
                        keyboardActivate(event, () => onSelectFeature(item.feature))
                      }
                      className="cursor-pointer outline-none transition-[fill-opacity] hover:fill-opacity-30 focus-visible:outline-none"
                    />
                    <rect
                      x={cx - 2.4 / zoom}
                      y={cy - 2.4 / zoom}
                      width={4.8 / zoom}
                      height={4.8 / zoom}
                      fill={selected ? "#E6EAE8" : meta.color}
                      stroke="#0F1417"
                      strokeWidth={0.7 / zoom}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}

              {visibleAlerts.map(({ alert, point }) => {
                const selected = selectedAlertId === alert.id;
                const status = STATUS_META[alert.status];
                const quad = QUADRANT_META[alert.quadrant];
                const [x, y] = point;
                const size = 4.6 / zoom;
                return (
                  <g
                    key={alert.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Dispatched alert ${alert.id}, tile ${alert.tileId}, quadrant ${alert.quadrant}, status ${alert.status}, assigned to ${alert.assignedOfficer}`}
                    onClick={() => onSelectAlert(alert)}
                    onKeyDown={(event) =>
                      keyboardActivate(event, () => onSelectAlert(alert))
                    }
                    className="cursor-pointer outline-none"
                  >
                    {selected && (
                      <circle
                        cx={x}
                        cy={y}
                        r={9.5 / zoom}
                        fill="none"
                        stroke="#E6EAE8"
                        strokeWidth={1.4 / zoom}
                      />
                    )}
                    <rect
                      x={x - size}
                      y={y - size}
                      width={size * 2}
                      height={size * 2}
                      transform={`rotate(45 ${x} ${y})`}
                      fill={quad.color}
                      stroke={status.color}
                      strokeWidth={1.5 / zoom}
                    />
                    <circle cx={x} cy={y} r={1.3 / zoom} fill="#0F1417" />
                  </g>
                );
              })}
            </g>

            {visibleFeatures.length === 0 && visibleAlerts.length === 0 && (
              <text
                x={WIDTH / 2}
                y={HEIGHT / 2}
                textAnchor="middle"
                className="fill-[#6C7974] font-mono text-[11px]"
              >
                No features or alerts match this filter.
              </text>
            )}
          </svg>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[8px] uppercase tracking-[0.07em] text-[#6C7974]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 border border-[#7DA88B]/70 bg-[#7DA88B]/20" />
          GeoJSON tile
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rotate-45 border border-[#D4A359] bg-[#D4A359]" />
          Dispatched alert (diamond)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-px w-4 border-t border-dashed border-[#7DA88B]/50" />
          Crosshair
        </span>
        {parsed.skipped > 0 && (
          <span className="text-[#E0C08A]">
            {parsed.skipped} invalid feature{parsed.skipped === 1 ? "" : "s"} skipped
          </span>
        )}
        {unplottedAlerts.length > 0 && (
          <span className="text-[#E0C08A]">
            {unplottedAlerts.length} alert{unplottedAlerts.length === 1 ? "" : "s"} lack coordinates and are not plotted
          </span>
        )}
      </div>
    </div>
  );
}
