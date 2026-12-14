import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (apiUrl) {
    try {
      const upstream = await fetch(`${apiUrl}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (upstream.ok) {
        const data = await upstream.json();
        return NextResponse.json(
          { ...data, proxy_target: apiUrl },
          { status: 200 }
        );
      }
    } catch {
      // Fall through to standalone Vercel artifact health check
    }
  }

  const dataDir = path.join(process.cwd(), "public", "data", "api");
  const modelPath = path.join(
    process.cwd(),
    "public",
    "models",
    "resnet50_eurosat_calibrated.onnx"
  );

  const artifacts = [
    "metrics_summary.json",
    "gap_analysis_summary.json",
    "quadrants_sample.geojson",
    "gradcam_samples.json",
  ];

  const timestamps: Record<string, string | null> = {};
  for (const name of artifacts) {
    try {
      const stat = await fs.stat(path.join(dataDir, name));
      timestamps[name] = stat.mtime.toISOString();
    } catch {
      timestamps[name] = null;
    }
  }

  let onnxStaticAvailable = false;
  try {
    await fs.access(modelPath);
    onnxStaticAvailable = true;
  } catch {
    onnxStaticAvailable = false;
  }

  const artifactsReady = Object.values(timestamps).every((v) => v !== null);

  return NextResponse.json({
    status: artifactsReady ? "ok" : "degraded",
    runtime_mode: "vercel_standalone_artifacts",
    onnx_ready: onnxStaticAvailable,
    pytorch_ready: false,
    calibration_temperature: 0.5794,
    artifacts_ready: artifactsReady,
    artifact_timestamps: timestamps,
    gee_project_configured: Boolean(process.env.GEE_PROJECT_ID),
  });
}
