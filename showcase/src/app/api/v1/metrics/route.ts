import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (apiUrl) {
    try {
      const upstream = await fetch(`${apiUrl}/api/v1/metrics`, {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (upstream.ok) {
        const data = await upstream.json();
        return NextResponse.json(data, { status: 200 });
      }
    } catch {
      // Fall back to precomputed static artifacts
    }
  }

  try {
    const filePath = path.join(
      process.cwd(),
      "public",
      "data",
      "api",
      "metrics_summary.json"
    );
    const raw = await fs.readFile(filePath, "utf-8");
    return NextResponse.json(JSON.parse(raw), {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "not_found", detail: "metrics_summary.json artifact not found" },
      { status: 404 }
    );
  }
}
