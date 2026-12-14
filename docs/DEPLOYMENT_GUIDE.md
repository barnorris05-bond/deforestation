# Deployment Guide — TERRA // GAP-NET (Vercel + Optional FastAPI Container)

This repository uses a **dual-mode hybrid architecture** so the Next.js 14 WebGL showcase deploys cleanly on **Vercel** with zero external dependencies while optionally connecting to a full **FastAPI + ONNX Runtime / PyTorch** backend for live multi-band GeoTIFF and Grad-CAM compute.

---

## 1. Architecture Overview

| Layer | Location | Hosting Target | Responsibilities |
| :--- | :--- | :--- | :--- |
| **WebGL Showcase + Vercel API Routes** | `showcase/` | **Vercel** (Root Directory: `showcase`) | Three.js / R3F 3D pipeline, HUD telemetry, `/api/health`, `/api/v1/metrics`, `/api/v1/gap-analysis`, `/api/v1/predict`, static `/data/api/*` & `/models/*.onnx` |
| **FastAPI Inference & Geospatial Backend** | `backend/` | **Docker** (Railway / Render / HF Spaces / Local) | Calibrated ONNX Runtime (`T = 0.5794`) + PyTorch Grad-CAM (`layer4[-1].conv3`), multi-band TIFF stretch, CORS & rate-limit headers |

> **Vercel 250 MB Serverless Limit Protection:** `showcase/vercel.json` configures `excludeFiles: "public/models/**"` on `src/app/api/**/*.ts` so the `93.63 MB` ONNX model is served directly via Vercel's static CDN without inflating Serverless Function bundles.

---

## 2. Regenerating ONNX & API Artifacts (Before Deploying)

Whenever you retrain or re-run `scripts/gap_analysis.py`, regenerate the calibrated ONNX model and precomputed JSON/GeoJSON bundles:

```bash
# 1. Export Temperature-Scaled ResNet50 (T = 0.5794) to ONNX (showcase/public/models/ + backend/artifacts/) and verify < 1e-5 parity
python scripts/export_onnx.py

# 2. Build verified JSON/GeoJSON telemetry and Grad-CAM overlays
python scripts/build_api_artifacts.py
```

Outputs are synced to both `showcase/public/data/api/` and `backend/artifacts/`.

Note: A root [`vercel.json`](../vercel.json) is also provided alongside [`showcase/vercel.json`](../showcase/vercel.json) so deploying either from the repository root or with `Root Directory: showcase` works cleanly.

---

## 3. Deploying Standalone to Vercel (Zero External Backend Required)

### Option A: Vercel CLI (`vercel --prod`)

1. Install and authenticate the Vercel CLI:
   ```bash
   npm install -g vercel
   vercel login
   ```
2. Deploy directly from the `showcase/` directory:
   ```bash
   cd showcase
   vercel
   ```
   When prompted:
   - **Set up and deploy?** `Y`
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `./` (already inside `showcase/`)
3. Promote to production:
   ```bash
   vercel --prod
   ```
4. Verify live endpoints on your deployed URL (`https://<your-app>.vercel.app`):
   ```bash
   curl https://<your-app>.vercel.app/api/health
   curl https://<your-app>.vercel.app/api/v1/metrics
   curl "https://<your-app>.vercel.app/api/v1/gap-analysis?quadrant=Q2"
   ```

### Option B: GitHub Auto-Deployments on Vercel

1. Push this repository to GitHub (`barnorris05-bond/deforestation`).
2. In the [Vercel Dashboard](https://vercel.com/new):
   - Import the GitHub repository.
   - Set **Root Directory** to `showcase`.
   - Keep **Framework Preset** as `Next.js` (`npm run build`).
   - Add Environment Variables (optional for standalone mode):
     - `NEXT_PUBLIC_API_URL` = *(leave blank for standalone Vercel mode, or set to your FastAPI URL such as `https://your-api.onrender.com`)*
     - `GEE_PROJECT_ID` = *(optional)*
3. Every push to `main` automatically triggers a preview/production build.

---

## 4. Optional: Deploying the Full FastAPI Backend (`backend/`)

Run locally with Uvicorn:

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Or build and run the slim multi-stage Docker container:

```bash
docker build -f backend/Dockerfile -t terra-gapnet-api .
docker run -p 8000:8000 \
  -e ALLOWED_ORIGINS="http://localhost:3000,https://your-app.vercel.app" \
  terra-gapnet-api
```

Once deployed (e.g., to Render, Railway, or Hugging Face Spaces), set `NEXT_PUBLIC_API_URL=https://<your-backend-host>` in Vercel Project Settings -> Environment Variables and redeploy.
