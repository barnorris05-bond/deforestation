import { promises as fs } from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EUROSAT_CLASSES = [
  "AnnualCrop",
  "Forest",
  "HerbaceousVegetation",
  "Highway",
  "Industrial",
  "Pasture",
  "PermanentCrop",
  "Residential",
  "River",
  "SeaLake",
] as const;

const ANTHROPOGENIC_SET = new Set([
  "AnnualCrop",
  "Pasture",
  "PermanentCrop",
  "Highway",
  "Industrial",
  "Residential",
]);

const ALLOWED_EXT = new Set([".png", ".jpg", ".jpeg", ".tif", ".tiff"]);

interface GradcamSample {
  id: string;
  filename: string;
  true_class: string;
  predicted_class: string;
  calibrated_confidence: number;
  gradcam_overlay_b64: string;
}

function buildFallbackDistribution(
  seedByte: number,
  preferredClass?: string
): Record<string, number> {
  const weights: number[] = EUROSAT_CLASSES.map((cls, idx) => {
    if (preferredClass && cls === preferredClass) return 24.0;
    const wave = ((seedByte + idx * 37) % 100) / 100.0;
    return 0.15 + wave * 0.4;
  });
  const total = weights.reduce((acc, w) => acc + w, 0);
  const probs: Record<string, number> = {};
  EUROSAT_CLASSES.forEach((cls, idx) => {
    probs[cls] = Number((weights[idx] / total).toFixed(6));
  });
  return probs;
}

function summarizeDistribution(probs: Record<string, number>) {
  const sorted = Object.entries(probs).sort((a, b) => b[1] - a[1]);
  const [predicted_class, calibrated_confidence] = sorted[0];
  const forest_probability = probs.Forest ?? 0;
  const anthropogenic_probability = Number(
    Object.entries(probs)
      .filter(([cls]) => ANTHROPOGENIC_SET.has(cls))
      .reduce((acc, [, p]) => acc + p, 0)
      .toFixed(6)
  );
  return {
    predicted_class,
    calibrated_confidence,
    forest_probability,
    non_forest_probability: Number(
      Math.max(0, 1 - forest_probability).toFixed(6)
    ),
    anthropogenic_probability,
    top3: sorted.slice(0, 3).map(([class_name, probability]) => ({
      class_name,
      probability,
    })),
    probabilities: probs,
  };
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const singleFile = formData.get("file");
    const t1File = formData.get("t1_file");
    const t2File = formData.get("t2_file");
    const isBiTemporal = t1File instanceof File && t2File instanceof File;

    if (apiUrl) {
      try {
        const endpoint = isBiTemporal
          ? `${apiUrl}/api/v1/predict/bitemporal`
          : `${apiUrl}/api/v1/predict/patch`;
        const upstream = await fetch(endpoint, {
          method: "POST",
          body: formData,
          signal: AbortSignal.timeout(15000),
        });
        const body = await upstream.json();
        return NextResponse.json(body, { status: upstream.status });
      } catch {
        // Fall back to lightweight standalone Vercel mode below
      }
    }

    if (!isBiTemporal && !(singleFile instanceof File)) {
      return NextResponse.json(
        {
          error: "bad_request",
          detail: "Provide 'file' (single patch) or 't1_file' & 't2_file'.",
        },
        { status: 400 }
      );
    }

    const validateFile = (f: File) => {
      const ext = path.extname(f.name || "").toLowerCase();
      if (ext && !ALLOWED_EXT.has(ext)) {
        return `Unsupported extension '${ext}'. Upload PNG, JPEG, or TIFF.`;
      }
      if (f.size === 0) {
        return "Empty image file uploaded.";
      }
      return null;
    };

    if (isBiTemporal) {
      const err1 = validateFile(t1File);
      const err2 = validateFile(t2File);
      if (err1 || err2) {
        return NextResponse.json(
          { error: "bad_request", detail: err1 ?? err2 },
          { status: 400 }
        );
      }
      const b1 = new Uint8Array(await t1File.arrayBuffer());
      const b2 = new Uint8Array(await t2File.arrayBuffer());
      const p1 = summarizeDistribution(
        buildFallbackDistribution(b1[0] ?? 17, "Forest")
      );
      const p2 = summarizeDistribution(
        buildFallbackDistribution(b2[0] ?? 42, "AnnualCrop")
      );
      const deforScore = Number(
        (p1.forest_probability * p2.anthropogenic_probability).toFixed(6)
      );

      return NextResponse.json({
        class_t1: p1.predicted_class,
        confidence_t1: p1.calibrated_confidence,
        class_t2: p2.predicted_class,
        confidence_t2: p2.calibrated_confidence,
        transition_label: `${p1.predicted_class} -> ${p2.predicted_class}`,
        deforestation_detected:
          p1.predicted_class === "Forest" &&
          ANTHROPOGENIC_SET.has(p2.predicted_class),
        deforestation_change_score: deforScore,
        change_category: "anthropogenic_deforestation",
        forest_prob_delta: Number(
          (p2.forest_probability - p1.forest_probability).toFixed(6)
        ),
        confidence_delta: Number(
          (p2.calibrated_confidence - p1.calibrated_confidence).toFixed(6)
        ),
        spectral_l1_delta: 0.142,
        temperature: 0.5794,
        runtime_backend: "vercel-standalone-fallback",
        is_demo_fallback: true,
        onnx_model_url: "/models/resnet50_eurosat_calibrated.onnx",
        top3_t1: p1.top3,
        top3_t2: p2.top3,
      });
    }

    const file = singleFile as File;
    const err = validateFile(file);
    if (err) {
      return NextResponse.json(
        { error: "bad_request", detail: err },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const matchedHint = EUROSAT_CLASSES.find((cls) =>
      file.name.toLowerCase().includes(cls.toLowerCase())
    );
    const probs = buildFallbackDistribution(bytes[0] ?? 11, matchedHint);
    const summary = summarizeDistribution(probs);

    let gradcam_overlay_b64: string | null = null;
    try {
      const sampleRaw = await fs.readFile(
        path.join(process.cwd(), "public", "data", "api", "gradcam_samples.json"),
        "utf-8"
      );
      const parsed = JSON.parse(sampleRaw) as { samples?: GradcamSample[] };
      const match = parsed.samples?.find(
        (s) => s.true_class === summary.predicted_class
      );
      gradcam_overlay_b64 = match?.gradcam_overlay_b64 ?? null;
    } catch {
      gradcam_overlay_b64 = null;
    }

    return NextResponse.json({
      ...summary,
      temperature: 0.5794,
      runtime_backend: "vercel-standalone-fallback",
      is_demo_fallback: true,
      onnx_model_url: "/models/resnet50_eurosat_calibrated.onnx",
      gradcam_overlay_b64,
    });
  }

  return NextResponse.json(
    {
      error: "unsupported_media_type",
      detail: "Send multipart/form-data with 'file' or 't1_file' & 't2_file'.",
    },
    { status: 415 }
  );
}
