import { promises as fs } from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_QUADRANTS = new Set(["Q1", "Q2", "Q3", "Q4"]);

export async function GET(request: NextRequest) {
  const quadrantParam = request.nextUrl.searchParams.get("quadrant");
  const quadrant = quadrantParam ? quadrantParam.toUpperCase() : null;

  if (quadrant && !VALID_QUADRANTS.has(quadrant)) {
    return NextResponse.json(
      {
        error: "invalid_quadrant",
        detail: "quadrant query parameter must be one of Q1, Q2, Q3, Q4",
      },
      { status: 400 }
    );
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (apiUrl) {
    try {
      const qs = quadrant ? `?quadrant=${encodeURIComponent(quadrant)}` : "";
      const upstream = await fetch(`${apiUrl}/api/v1/gap-analysis${qs}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (upstream.ok) {
        const data = await upstream.json();
        return NextResponse.json(data, { status: 200 });
      }
    } catch {
      // Fall back to local precomputed artifacts
    }
  }

  try {
    const apiDir = path.join(process.cwd(), "public", "data", "api");
    const [summaryRaw, geojsonRaw] = await Promise.all([
      fs.readFile(path.join(apiDir, "gap_analysis_summary.json"), "utf-8"),
      fs.readFile(path.join(apiDir, "quadrants_sample.geojson"), "utf-8"),
    ]);

    const summary = JSON.parse(summaryRaw);
    let geojson = JSON.parse(geojsonRaw);

    if (quadrant) {
      const filteredFeatures = Array.isArray(geojson.features)
        ? geojson.features.filter(
            (f: { properties?: { gap_quadrant?: string } }) =>
              f?.properties?.gap_quadrant === quadrant
          )
        : [];
      geojson = {
        ...geojson,
        properties: {
          ...(geojson.properties ?? {}),
          quadrant_filter: quadrant,
          filtered_tiles: filteredFeatures.length,
        },
        features: filteredFeatures,
      };
    }

    return NextResponse.json(
      {
        ...summary,
        quadrant_filter: quadrant,
        geojson,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        error: "not_found",
        detail: "gap_analysis_summary.json or quadrants_sample.geojson not found",
      },
      { status: 404 }
    );
  }
}
