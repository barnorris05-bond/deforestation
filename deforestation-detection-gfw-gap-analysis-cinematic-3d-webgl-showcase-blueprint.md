# Exhaustive Blueprint: Cinematic Scroll-Driven 3D WebGL Research Showcase — Multi-Temporal Deforestation Detection & GFW Gap Analysis

> **Target Models:** DeepSeek (V3 / R1), GLM (4 / 5.x), Qwen-Coder, or any agentic IDE (Claude Code, Cline, Roo Code, Cursor, Windsurf, OpenCode).\
> **Domain & Scientific Anchor:** Automated Multi-Temporal Land Cover Classification and Deforestation Gap Analysis Using Deep Transfer Learning (ResNet50) on Sentinel-2 Imagery (`barnorris05-bond/deforestation`).\
> **Reference Aesthetic:** High-contrast dark Earth-Observation / Orbital Telemetry WebGL experience—combining a fixed sci-fi satellite HUD overlay with a scroll-choreographed 3D instanced multispectral voxel terrain, ResNet50 feature-tensor corridor, and 4-quadrant (`Q1`–`Q4`) GFW spatial gap monoliths.

---

## Table of Contents

 1. [Project Translation & Scientific Narrative Mapping](#1-project-translation--scientific-narrative-mapping)
 2. [Architectural Philosophy & Agent Guardrails](#2-architectural-philosophy--agent-guardrails)
 3. [Exact Tech Stack & Version Locking](#3-exact-tech-stack--version-locking)
 4. [Project Directory Structure](#4-project-directory-structure)
 5. [Design System Tokens (Colors, Typography, Spacing, Effects)](#5-design-system-tokens)
 6. [Agent Rules File (`.cursorrules` / `AGENT_RULES.md`)](#6-agent-rules-file)
 7. [Phase-by-Phase Execution Prompts](#7-phase-by-phase-execution-prompts)
    * [Phase 1: Foundation, Fonts, Lenis & Orbital HUD Shell](#phase-1-foundation-fonts-lenis--orbital-hud-shell)
    * [Phase 2: WebGL Canvas, Atmospheric Lighting, Fog & Post-Processing](#phase-2-webgl-canvas-atmospheric-lighting-fog--post-processing)
    * [Phase 3: Procedural 3D Scene Acts (Orbital Scan Ring, EuroSAT Spectral Blocks & Q1–Q4 Gap Monoliths)](#phase-3-procedural-3d-scene-acts)
    * [Phase 4: GSAP ScrollTrigger Camera Choreography](#phase-4-gsap-scrolltrigger-camera-choreography)
    * [Phase 5: HUD Telemetry Synchronization, Interactive Q1–Q4 Inspector & Scramble Micro-Interactions](#phase-5-hud-telemetry-synchronization--scramble-micro-interactions)
    * [Phase 6: Next-Level Polish (Cursor Raycast Repulsion, Shader Preloader, Sub-Bass Telemetry Audio, Mobile Tiering)](#phase-6-next-level-polish)
 8. [Critical Mathematical & Procedural Geometry Reference](#8-critical-mathematical--procedural-geometry-reference)
 9. [Real Project Telemetry & Benchmark Data Payload](#9-real-project-telemetry--benchmark-data-payload)
10. [Performance & Debugging Checklist](#10-performance--debugging-checklist)

---

## 1. Project Translation & Scientific Narrative Mapping

This blueprint adapts the high-contrast dark WebGL architecture into an interactive **Orbital Remote Sensing & Deep Learning Research Showcase** presenting the empirical pipeline, mathematical rigor, and findings of the **Sentinel-2 / EuroSAT / ResNet50 Deforestation & Global Forest Watch (GFW) Gap Analysis** project.

Instead of generic fintech abstractions, every visual element, shader color, HUD telemetry counter, and 3D scroll stage maps directly to a concrete stage of your verified research pipeline:

| Scroll Stage | Scroll Window | 3D Procedural Scene (`z`-Depth) | Scientific & Methodological Story | Verified Project Metrics Displayed |
| :--- | :---: | :--- | :--- | :--- |
| **Act 01: Orbital Sentinel-2 Acquisition** | `0% – 22%` | **`OrbitalScanRing.tsx`** (`z = 0`): 2,800 instanced multispectral voxels forming an orbital aperture ring with an angled Sentinel-2 swath scan beam. | **The Problem & Sensor Physics:** High-resolution ($10\text{ m}$ GSD) Copernicus Sentinel-2 MSI acquisition across active tropical deforestation fronts (Rondônia, Brazil `EPSG:32720`) vs. coarse $30\text{ m}$ pixel-thresholding blind spots. | `GSD: 10.0m/px` • `PATCH: 640m × 640m (40.96 ha)` • `BANDS: B04/B03/B02 + Hansen 30m` |
| **Act 02: EuroSAT & ResNet50 Transfer Learning** | `26% – 48%` | **`EuroSATFeatureBlocks.tsx`** (`z = -18` to `-28`): 360 floating 10-class land-cover tiles (`Forest` emerald, `AnnualCrop`/`Pasture` amber, `Highway`/`Industrial` crimson) arranged in a 3D convolutional tensor tunnel. | **Two-Phase Deep Transfer Learning:** Training ResNet50 ($24.56\text{M}$ params) on $27,000$ EuroSAT patches ($D_4$ dihedral symmetry, Label-Smoothed Cross-Entropy $\epsilon=0.1$, differential LRs) + post-hoc Temperature Scaling ($T=0.5794$). | `TEST ACC: 97.52%` • `MACRO-F1: 0.9743` • `KAPPA: 0.9724` • `ECE: 0.0961 → 0.0055` |
| **Act 03: Bi-Temporal Change & GFW Gap Taxonomy** | `52% – 74%` | **`GapMonolithCorridor.tsx`** (`z = -40` to `-75`): 160 towering spatial grid columns color-coded by the **4-Quadrant Spatial Gap Taxonomy (`Q1`–`Q4`)** with glowing crimson `Q3` early-detection traces and amber `Q2` omission nodes. | **Post-Classification Change Detection & Gap Analysis:** Co-registered $T_1$ (2017) vs. $T_2$ (2024) transition matrix ($\mathbf{M} \in \mathbb{Z}^{10 \times 10}$) cross-referenced against UMD/Hansen `lossyear` to separate `Q1` Confirmed Loss, `Q2` Selective-Logging Omission, and `Q3` Fishbone/Smallholder Commission. | `QUADRANT TAXONOMY: Q1 / Q2 / Q3 / Q4` • `MCNEMAR χ²` • `MORAN'S I SPATIAL AUTOCORR` |
| **Act 04: Reproducible Open-Science & Live Repo** | `78% – 100%` | **Elevated Canyon Overview** (`z = -72`, looking down across the full `Q1`–`Q4` spatial landscape). | **Engineering Rigor & Artifact Access:** Deterministic seed locking, 174 passing automated tests (`ruff` + `mypy` + `pytest`), windowed `rasterio` streaming ($<1.5\text{ GB}$ RAM), and direct links to the GitHub repo, methodology manual, and interactive results. | `TESTS: 174/174 PASS` • `AUDIT: 43/43 PASS` • `GITHUB: barnorris05-bond/deforestation` |

---

## 2. Architectural Philosophy & Agent Guardrails

Coding agents (DeepSeek V3/R1, GLM-4/5, Qwen-Coder, Claude Code) excel at isolated shader math, procedural `InstancedMesh` buffers, and React/TypeScript components, **provided they are constrained by strict architectural boundaries**. Without guardrails, agents fail in three predictable ways:

1. **The React Re-Render Trap:** Agents instinctively bind `window.scrollY` or `mousemove` to React `useState` and pass it into Three.js props. This triggers 60+ React reconciliations per second and drops frame rates below 15 FPS—especially on integrated GPUs (like Intel Arc / Iris Xe).
   * **Rule:** All scroll progress, pointer coordinates, active act indices, and camera interpolations MUST live inside a mutable module-level state object (`sceneStore`) or `useRef`, read exclusively inside Three.js's `useFrame` loop and DOM `requestAnimationFrame` subscribers.
2. **The Custom Mesh Hallucination:** Agents cannot write clean organic `.obj`/`.gltf` vertex buffers from scratch.
   * **Rule:** Every 3D structure (the orbital Sentinel-2 scan ring, the 10-class EuroSAT land-cover voxel tunnel, and the `Q1`–`Q4` spatial gap monolith canyon) MUST be constructed procedurally using `THREE.InstancedMesh` with primitive geometries (`BoxGeometry`, `PlaneGeometry`, `SphereGeometry`) and `instancedMesh.setColorAt()` / emissive HDR properties.
3. **The One-Shot Context Collapse:** Asking for the entire WebGL app in a single prompt causes truncated shaders and broken GSAP `ScrollTrigger` pins.
   * **Rule:** Execute sequentially in **6 isolated phases**, verifying `npm run build` / browser rendering after each phase.

---

## 3. Exact Tech Stack & Version Locking

Lock dependencies before writing application code so the agent does not waste context resolving React 18 vs. React 19 peer dependency conflicts with `@react-three/fiber`:

```json
{
  "name": "deforestation-webgl-showcase",
  "private": true,
  "version": "1.0.0",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  },
  "dependencies": {
    "next": "^14.2.15",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "three": "^0.169.0",
    "@react-three/fiber": "^8.17.10",
    "@react-three/drei": "^9.114.3",
    "@react-three/postprocessing": "^2.16.3",
    "postprocessing": "^6.36.3",
    "gsap": "^3.12.5",
    "@gsap/react": "^2.1.1",
    "lenis": "^1.1.14",
    "lucide-react": "^0.454.0",
    "clsx": "^2.0.0",
    "tailwind-merge": "^2.5.4"
  },
  "devDependencies": {
    "@types/node": "^20.14.0",
    "@types/react": "^18.3.11",
    "@types/react-dom": "^18.3.0",
    "@types/three": "^0.169.0",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.14",
    "typescript": "^5.6.3"
  }
}
```

---

## 4. Project Directory Structure

Enforce this exact file tree so every visual, mathematical, and scientific data concern is cleanly isolated:

```text
src/
├── app/
│   ├── globals.css                     # Custom scrollbars, scanline overlays, CSS design tokens
│   ├── layout.tsx                      # Google Font loaders (Syne + JetBrains Mono) & SEO metadata
│   └── page.tsx                        # Main orchestrator mounting SceneCanvas + HUD + ScrollSections
├── data/
│   └── researchMetrics.ts              # Structured empirical data (EuroSAT 10-class F1, ECE, Q1-Q4 taxonomy)
├── state/
│   └── sceneStore.ts                   # Mutable non-React state (scrollProgress, activeAct, selectedQuadrant, pointer)
├── components/
│   ├── dom/
│   │   ├── SmoothScroll.tsx            # Lenis smooth scroll + GSAP ScrollTrigger ticker sync
│   │   ├── Preloader.tsx               # 00% -> 100% satellite telemetry & WebGL shader warmup boot screen
│   │   ├── HudNavbar.tsx               # Top-left orbital emblem, top-center glass nav pills, GitHub/Paper links
│   │   ├── HudChrome.tsx               # Fixed bottom telemetry (EPSG:32720, ResNet50 stats), 01/04 counter, audio toggle
│   │   ├── TextScramble.tsx            # Cybernetic character-decode text reveal component
│   │   ├── InteractiveGapModal.tsx     # Interactive drawer/card inspecting Q1-Q4 taxonomy & per-class EuroSAT F1
│   │   └── ScrollSections.tsx          # 600vh scroll track with 4 pinned scientific narrative stages
│   └── canvas/
│       ├── SceneCanvas.tsx             # R3F <Canvas> wrapper with adaptive DPR clamping & WebGL settings
│       ├── SceneDirector.tsx           # GSAP timeline driving camera position, lookAt, roll & fog density
│       ├── PostEffects.tsx             # Selective Bloom, Vignette, ChromaticAberration
│       ├── OrbitalScanRing.tsx         # Act 1: 2,800 instanced multispectral voxels forming a Sentinel-2 scan ring
│       ├── EuroSATFeatureBlocks.tsx    # Act 2: 360 instanced 10-class land-cover blocks + HDR emissive cores
│       └── GapMonolithCorridor.tsx     # Act 3 & 4: 160 spatial grid monoliths encoding Q1-Q4 gap clusters
└── utils/
    ├── math.ts                         # Deterministic PRNG, 3D value noise, frame-rate independent damp()
    └── soundEngine.ts                  # Optional procedural Web Audio API telemetry drone & UI micro-ticks
```

---

## 5. Design System Tokens

### Color Palette (Earth-Observation Cyberpunk / Spectral Telemetry)

* **Void Obsidian (Primary Background):** `#040506`
* **Deep Canopy Shadow (Secondary Fog / Surface):** `#060A08`
* **HUD Glass Surface:** `rgba(10, 14, 13, 0.62)` with `backdrop-filter: blur(16px)`
* **HUD Hairline Border:** `rgba(255, 255, 255, 0.12)`
* **HUD Active Accent Border:** `rgba(255, 42, 42, 0.55)`
* **Deforestation Alert Crimson (`Q1` / `Q3` Loss):** `#FF2A2A` (Three.js HDR emissive `new THREE.Color(4.2, 0.25, 0.25)`)
* **Intact Canopy Emerald (`Q4` Forest):** `#10B981` (Three.js HDR emissive `new THREE.Color(0.25, 3.2, 1.4)`)
* **Omission / Agricultural Amber (`Q2` / `Pasture` / `AnnualCrop`):** `#F59E0B` (Three.js HDR emissive `new THREE.Color(3.6, 1.8, 0.2)`)
* **Primary Text:** `#F5F5F7`
* **Muted Telemetry Text:** `#8A938E`

### Typography Pairing

* **Display Headings (`--font-display`):** `Syne` (Weights: `700`, `800`) — Uppercase, tight line-height (`0.94`), wide tracking (`0.03em`).
* **Telemetry / Code / Body (`--font-mono`):** `JetBrains Mono` (Weights: `400`, `500`, `700`) — Uppercase for kickers/badges (`font-size: 11px`, `letter-spacing: 0.14em`), regular case for technical descriptions (`font-size: 13px`, `line-height: 1.65`).

### HUD Micro-Details (Crucial for Visual Authenticity)

* **Corner Brackets:** $8\text{px} \times 8\text{px}$ `1px solid rgba(255, 255, 255, 0.28)` L-brackets on primary CTA buttons, telemetry metric cards, and `Q1`–`Q4` quadrant cards.
* **Telemetry Prefixes:** Prefix section kickers with `// 01 [SENTINEL-2 MSI]` or `[ RESNET50 // MACRO-F1: 0.9743 ]`.
* **Pagination Counter:** Bottom-right index readout formatted as `01 / 04` where `01` is bold white (`28px`) and `/ 04` is muted gray (`14px`).
* **Subtle Scanline Overlay:** A `pointer-events-none` fixed overlay with `opacity: 0.025` horizontal scanlines to prevent dark gradient color banding.

---

## 6. Agent Rules File

Save this block as `.cursorrules` or `CLAUDE.md` in the WebGL showcase repository root before executing Phase 1:

```markdown
# STRICT ENGINEERING RULES FOR THIS REPOSITORY

1. NEVER store scroll progress, mouse coordinates, or animation frame values in React `useState` or React Context. Always mutate `sceneStore` (`src/state/sceneStore.ts`) and read inside `useFrame` or `requestAnimationFrame`.
2. ALWAYS wrap Three.js `<Canvas>` inside a `fixed inset-0 z-0` container, and place all HTML HUD layers inside a `relative z-10 pointer-events-none` container (re-enabling `pointer-events-auto` only on interactive buttons, links, and modal controls).
3. ALWAYS set `toneMapped={false}` on any Three.js material intended to trigger `<Bloom />`, and push emissive color RGB values above `1.0` (e.g., `new THREE.Color(4.0, 0.3, 0.25)` for crimson alerts or `new THREE.Color(0.25, 3.0, 1.3)` for intact canopy).
4. NEVER allocate `new THREE.Vector3`, `new THREE.Matrix4`, `new THREE.Euler`, or `new THREE.Color` inside `useFrame`. Pre-allocate all reusable math objects outside the component or in `useMemo`.
5. ALWAYS clean up GSAP `ScrollTrigger` instances using `gsap.context()` inside `useEffect` return functions, and dispose of Three.js geometries and materials on unmount.
6. Keep every component strictly typed in TypeScript with zero `@ts-ignore` suppressions.
```

---

## 7. Phase-by-Phase Execution Prompts

Feed these prompts **one at a time** to your coding agent. Verify `npm run build` and visual browser output after each phase before proceeding to the next.

---

### Phase 1: Foundation, Fonts, Lenis & Orbital HUD Shell

**Prompt to copy-paste:**

> "Initialize the Next.js 14 App Router + TypeScript + Tailwind CSS foundation for our **Multi-Temporal Deforestation Detection & GFW Gap Analysis** WebGL showcase:
>
> 1. In `src/app/layout.tsx`, load `Syne` (700, 800) and `JetBrains_Mono` (400, 500, 700) from `next/font/google` and attach them to CSS variables `--font-display` and `--font-mono`. Set body background to `#040506` and text to `#F5F5F7`.
> 2. Create `src/data/researchMetrics.ts` storing our verified project metrics:
>    * EuroSAT 10-class test results: Overall Accuracy `97.52%`, Macro-F1 `0.9743`, Cohen's Kappa `0.9724`, Pre-calibration ECE `0.0961`, Post-calibration ECE `0.0055` at Temperature `T = 0.5794`.
>    * Per-class F1 highlights: `SeaLake (0.9933)`, `Residential (0.9884)`, `Forest (0.9852)`, `Highway (0.9710)`, `PermanentCrop (0.9541)`, `AnnualCrop (0.9516)`, `Pasture (0.9487)`.
>    * The 4-Quadrant Spatial Gap Taxonomy (`Q1: Confirmed Loss Agreement`, `Q2: Model Omission Gap / Selective Logging`, `Q3: DL Early-Detection Commission Gap`, `Q4: Intact Forest / Non-Forest`).
> 3. Create `src/state/sceneStore.ts` exporting a plain mutable TypeScript object `sceneStore` with: `scrollProgress: 0`, `scrollVelocity: 0`, `activeSection: 0`, `activeQuadrantFilter: 'ALL' as 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4'`, `pointer: { x: 0, y: 0 }`, `isLoaded: false`, and `loadProgress: 0`.
> 4. Create `src/components/dom/SmoothScroll.tsx` integrating `lenis` with `gsap` and `ScrollTrigger`. On Lenis scroll events, update `sceneStore.scrollProgress` (0 to 1) and `sceneStore.scrollVelocity`, and call `ScrollTrigger.update()`.
> 5. Create `src/components/dom/HudNavbar.tsx` (fixed top bar: left orbital radar SVG emblem + `'TERRA // GAP-NET'`, center glassmorphic pill container with 4 section jump buttons `01 ORBITAL`, `02 RESNET50`, `03 GAP TAXONOMY`, `04 REPOSITORY`, and right link pills for `GITHUB ↗` pointing to `https://github.com/barnorris05-bond/deforestation` and a `'METRICS'` drawer button).
> 6. Create `src/components/dom/HudChrome.tsx` (fixed bottom bar: left satellite telemetry `AOI: RONDÔNIA // EPSG:32720` & `RES: 10.0m GSD (640m TILE)`, center `SCROLL TO DESCEND` indicator with animated vertical line, right pagination readout `01 / 04` and a vertical 4-dot progress indicator on the right screen edge).
> 7. Create `src/components/dom/ScrollSections.tsx` with a `600vh` scrollable container containing 4 full-viewport (`100vh`) narrative stages:
>    * **Act 01 (Hero - Bottom Left/Center):** Kicker `'// 01 MULTI-TEMPORAL REMOTE SENSING'`, Display Title `'MAPPING THE DEFORESTATION GAP'`, 3 telemetry stat badges (`27,000 EUROSAT PATCHES`, `10m SENTINEL-2 GSD`, `40.96 ha TILE GRID`), and concise abstract summary.
>    * **Act 02 (Right-Aligned):** Kicker `'// 02 DEEP TRANSFER LEARNING'`, Heading `'RESNET50 SPECTRAL INTELLIGENCE.'`, summary of two-phase differential fine-tuning + Temperature Scaling (`ECE 0.0961 → 0.0055`), and CTA button `'INSPECT CLASS METRICS >'`.
>    * **Act 03 (Left-Aligned):** Kicker `'// 03 SPATIAL GAP TAXONOMY'`, Heading `'BEYOND PIXEL THRESHOLDS.'`, summary comparing scene-level CNN transitions (`T1 2017 → T2 2024`) against Hansen/GFW `lossyear` across quadrants `Q1–Q4`, and interactive quadrant filter pills (`ALL`, `Q1`, `Q2`, `Q3`, `Q4`) that mutate `sceneStore.activeQuadrantFilter`.
>    * **Act 04 (Center CTA):** Kicker `'// 04 VERIFIED OPEN SCIENCE'`, Heading `'REPRODUCIBLE GEOSPATIAL AI.'`, and 3 glassmorphic cards with corner L-brackets highlighting `174/174 PYTEST & MYPY GATES`, `WINDOWED RASTERIO (<1.5GB RAM)`, and `SOURCE & WEIGHTS ON GITHUB`."

---

### Phase 2: WebGL Canvas, Atmospheric Lighting, Fog & Post-Processing

**Prompt to copy-paste:**

> "Now build the Three.js WebGL foundation behind the HUD:
>
> 1. Create `src/components/canvas/SceneCanvas.tsx` rendering a fixed full-screen `<Canvas>` (`dpr={[1, 2]}`, `gl={{ antialias: false, powerPreference: 'high-performance', alpha: false }}`, `camera={{ position: [0, 0, 14], fov: 42, near: 0.1, far: 130 }}`).
> 2. Configure `<color attach="background" args={['#040506']} />` and exponential atmospheric fog `<fogExp2 attach="fog" args={['#050807', 0.030]} />`.
> 3. Add multi-spectral atmospheric lighting: an `<ambientLight intensity={0.18} color="#0d1f18" />`, a central crimson deforestation-alert `<pointLight position={[0, 0, 2]} intensity={8.5} distance={26} color="#ff2a2a" />`, an emerald canopy `<pointLight position={[-6, 4, -18]} intensity={6.0} distance={30} color="#10b981" />`, and a cool orbital rim `<directionalLight position={[10, 15, 10]} intensity={0.65} color="#64748b" />`.
> 4. Create `src/components/canvas/PostEffects.tsx` using `@react-three/postprocessing` `<EffectComposer multisampling={0}>` with:
>    * `<Bloom mipmapBlur luminanceThreshold={1.0} luminanceSmoothing={0.25} intensity={1.15} />`
>    * `<ChromaticAberration offset={new THREE.Vector2(0.0005, 0.0005)} />`
>    * `<Vignette eskil={false} offset={0.25} darkness={0.78} />`
> 5. Mount `<SceneCanvas />` inside `src/app/page.tsx` behind `<HudNavbar />`, `<HudChrome />`, and `<ScrollSections />`."

---

### Phase 3: Procedural 3D Scene Acts (Orbital Scan Ring, EuroSAT Spectral Blocks & Q1–Q4 Gap Monoliths)

**Prompt to copy-paste:**

> "Build the three procedural 3D environment layers occupying sequential Z-depths along our orbital descent path. Pre-allocate all `Matrix4`, `Object3D`, `Vector3`, and `Color` instances outside `useFrame`:
>
> 1. `src/components/canvas/OrbitalScanRing.tsx` (Positioned around `z = 0`):
>    * Create an `InstancedMesh` of `2,800` multispectral micro-voxels (`BoxGeometry(0.15, 0.15, 0.15)`).
>    * Distribute them mathematically around a tilted orbital sensor aperture ring (`majorRadius = 3.4`, `minorRadius = 1.1`) plus a diagonal Sentinel-2 swath scan fan extending toward the bottom-right.
>    * Color instances along a spectral gradient: outer dark obsidian (`#0e1412`), mid-ring intact canopy emerald (`new THREE.Color(0.2, 2.6, 1.1)`), and inner core deforestation alert crimson (`new THREE.Color(4.5, 0.3, 0.25)`), with `toneMapped={false}`.
>    * In `useFrame`, rotate the orbital aperture slowly, animate a travelling laser-like scan wave around the ring angle `u` that temporarily boosts voxel scale and emissive intensity, and tilt subtly toward `sceneStore.pointer`.
> 2. `src/components/canvas/EuroSATFeatureBlocks.tsx` (Positioned around `z = -18` to `-30`):
>    * Create an `InstancedMesh` of `360` square $64 \times 64$ satellite patch tiles (`BoxGeometry(0.88, 0.88, 0.32)`) arranged in a hollow cylindrical tensor tunnel (`radius = 4.2` to `8.5`) so the camera flies straight through the feature manifold.
>    * Assign each tile one of the 10 EuroSAT land-cover spectral palettes (Emerald for `Forest`/`HerbaceousVegetation`, Amber/Gold for `AnnualCrop`/`Pasture`/`PermanentCrop`, Crimson for `Highway`/`Industrial`/`Residential`, Deep Cyan for `River`/`SeaLake`), paired with a second `InstancedMesh` of glowing inner activation cores (`toneMapped={false}`).
> 3. `src/components/canvas/GapMonolithCorridor.tsx` (Positioned around `z = -42` to `-78`):
>    * Create an `InstancedMesh` of `160` towering vertical spatial grid columns (`BoxGeometry(2.2, 18, 2.2)`) arranged along a bilateral deforestation canyon (`x` between `-13..-4.5` and `+4.5..+13`).
>    * Assign each monolith one of the 4 Gap Analysis Quadrants (`Q1`, `Q2`, `Q3`, `Q4`), paired with vertical HDR glowing telemetry strips (`BoxGeometry(0.07, 14, 0.07)`, `toneMapped={false}`):
>      * `Q1` (Confirmed Loss): Bright Crimson (`#FF2A2A`)
>      * `Q2` (GFW-Only Omission Gap): Amber Orange (`#F59E0B`)
>      * `Q3` (DL-Only Early Commission Gap): Neon Magenta-Red (`#FF1E56`)
>      * `Q4` (Intact Canopy): Deep Emerald (`#10B981`)
>    * In `useFrame`, read `sceneStore.activeQuadrantFilter`: if a specific quadrant (`Q1`–`Q4`) is selected, smoothly boost the vertical scale and emissive intensity of matching monoliths while dimming non-selected quadrants."

---

### Phase 4: GSAP ScrollTrigger Camera Choreography

**Prompt to copy-paste:**

> "Create `src/components/canvas/SceneDirector.tsx` to choreograph the Three.js camera through all 3 scientific stages as the user scrolls the `600vh` container:
>
> 1. Maintain a mutable `cameraRig` object in a `useRef` with `posX, posY, posZ, targetX, targetY, targetZ, roll`.
> 2. Build a paused GSAP timeline scrubbed by `ScrollTrigger` (`trigger: '#scroll-container'`, `start: 'top top'`, `end: 'bottom bottom'`, `scrub: 1.2`):
>    * **0% -> 25% (Act 1 to Act 2):** Camera starts at `[0, 0.2, 13.5]` looking at `[0, 0, 0]` (framing the orbital Sentinel-2 scan ring), then dives *through* the aperture center to `[0, 0, -16]` looking at `[0, 0, -28]`.
>    * **25% -> 60% (Act 2 to Act 3):** Camera glides through the 10-class `EuroSATFeatureBlocks` tensor tunnel to `[1.6, -1.0, -44]` looking at `[-1.2, 0.4, -60]`, with subtle orbital roll (`roll: 0.055` radians).
>    * **60% -> 100% (Act 3 to Act 4):** Camera flies through the `GapMonolithCorridor` (`[0, 2.2, -65]`), then pitches upward and pulls back to `[0, 6.8, -74]` looking down at `[0, -1.2, -88]` for an aerial cartographic overview of the `Q1–Q4` landscape.
> 3. In `useFrame`, smoothly damp `camera.position` and `camera.lookAt` toward `cameraRig`, blending subtle mouse parallax (`sceneStore.pointer.x * 0.55`, `sceneStore.pointer.y * 0.35`)."

---

### Phase 5: HUD Telemetry Synchronization, Interactive Q1–Q4 Inspector & Scramble Micro-Interactions

**Prompt to copy-paste:**

> "Upgrade the DOM HUD so typography and interactive telemetry synchronize cleanly with the 3D scene:
>
> 1. Create `src/components/dom/TextScramble.tsx`: animates cybernetic character decoding (`ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789//_#`) over `600ms` via `requestAnimationFrame` whenever `trigger` becomes `true`.
> 2. Create `src/components/dom/InteractiveGapModal.tsx`: a glassmorphic slide-over drawer triggered by the navbar `'METRICS'` button or Act 02's `'INSPECT CLASS METRICS >'` button. Inside, render two clean tabs using data from `src/data/researchMetrics.ts`:
>    * **Tab 1 (`EUROSAT RESNET50 BENCHMARK`):** Horizontal bar chart of all 10 EuroSAT classes' test F1-scores (`0.9487` to `0.9933`), plus summary cards for Overall Accuracy (`97.52%`), Macro-F1 (`0.9743`), Cohen's Kappa (`0.9724`), and Temperature Scaling ECE drop (`0.0961 → 0.0055` at `T = 0.5794`).
>    * **Tab 2 (`Q1–Q4 GAP TAXONOMY & TESTS`):** Detailed breakdown of the 4 spatial quadrants (`Q1` Confirmed Loss, `Q2` Model Omission, `Q3` DL Early Commission, `Q4` Intact), McNemar's paired test formula, and Moran's $I$ spatial autocorrelation diagnostics.
> 3. Update `src/components/dom/ScrollSections.tsx` and `src/components/dom/HudChrome.tsx` so sections reveal/exit cleanly during their active scroll windows (`0–22%`, `26–48%`, `52–74%`, `78–100%`) and the bottom-right counter (`01 / 04` .. `04 / 04`) and top progress bar update via `requestAnimationFrame` with zero React re-renders."

---

### Phase 6: Next-Level Polish (Cursor Raycast Repulsion, Shader Preloader, Sub-Bass Telemetry Audio, Mobile Tiering)

**Prompt to copy-paste:**

> "Add final AAA production polish:
>
> 1. **Interactive Cursor Raycast Repulsion (`OrbitalScanRing.tsx` & `EuroSATFeatureBlocks.tsx`):** Project `sceneStore.pointer` onto a 3D plane at the active Z-depth inside `useFrame`. Voxels or EuroSAT tiles within `2.2` world units of the cursor smoothly displace outward radially and boost emissive intensity by `1.75x`.
> 2. **Shader Warmup & Satellite Boot Preloader (`src/components/dom/Preloader.tsx`):** Full-screen `#040506` boot sequence displaying an animated monospace progress counter (`00%` -> `100%`) and subsystem checks (`[OK] SENTINEL2_CRS_EPSG32720`, `[OK] RESNET50_WEIGHTS_T0.5794`, `[OK] WEBGL_INSTANCED_BUFFERS`), calling `gl.compile(scene, camera)` on mount to eliminate first-scroll shader stutter.
> 3. **Optional Procedural Web Audio Synthesizer (`src/utils/soundEngine.ts`):** Muted-by-default audio toggle in `HudNavbar.tsx`. When unmuted, generates a subtle low-pass filtered `52Hz` sub-bass orbital drone whose cutoff frequency modulates dynamically with `sceneStore.scrollVelocity`, plus crisp `1350Hz` telemetry ticks on button hover and quadrant filter clicks.
> 4. **Adaptive Hardware Tiering:** Detect `window.innerWidth < 768` or `navigator.hardwareConcurrency <= 4` on mount; scale instance counts by `0.4x`, disable `ChromaticAberration`, and clamp `dpr` to `[1, 1.5]` so the showcase maintains smooth 60 FPS even on integrated GPUs."

---

## 8. Critical Mathematical & Procedural Geometry Reference

### A. Frame-Rate Independent Damping (`src/utils/math.ts`)

```ts
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
```

### B. Procedural Sentinel-2 Orbital Aperture & Swath Distribution (`OrbitalScanRing.tsx`)

```ts
export interface OrbitalVoxelPoint {
  x: number;
  y: number;
  z: number;
  u: number;          // Azimuthal angle [0, 2*PI] for travelling scan wave
  spectralType: 0 | 1 | 2; // 0 = Obsidian shell, 1 = Emerald intact canopy, 2 = Crimson alert core
  scale: number;
}

export function generateOrbitalScanPoints(count: number): OrbitalVoxelPoint[] {
  const points: OrbitalVoxelPoint[] = [];
  const majorR = 3.35;
  const minorR = 1.08;

  for (let i = 0; i < count; i++) {
    const isSwathBeam = i > count * 0.86; // 14% form the diagonal Sentinel-2 ground-track swath
    if (!isSwathBeam) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * Math.PI * 2;
      const rDist = Math.pow(Math.random(), 0.65) * minorR;

      const x = (majorR + rDist * Math.cos(v)) * Math.cos(u);
      const y = (majorR + rDist * Math.cos(v)) * Math.sin(u);
      const z = rDist * Math.sin(v) * 1.35;

      const coreRatio = 1 - rDist / minorR;
      const spectralType: 0 | 1 | 2 =
        coreRatio > 0.68 ? 2 : coreRatio > 0.32 ? 1 : 0;

      points.push({
        x,
        y,
        z,
        u,
        spectralType,
        scale: 0.48 + coreRatio * 0.92,
      });
    } else {
      const t = Math.random();
      const spread = (Math.random() - 0.5) * 0.85;
      const x = 1.75 + t * 2.5 + spread;
      const y = -1.75 - t * 2.5 - spread * 0.5;
      const z = (Math.random() - 0.5) * 1.1;
      const coreRatio = 1 - Math.abs(spread) / 0.85;

      points.push({
        x,
        y,
        z,
        u: Math.PI * 1.75,
        spectralType: coreRatio > 0.45 ? 2 : 1,
        scale: 0.55 + coreRatio * 0.85,
      });
    }
  }
  return points;
}
```

---

## 9. Real Project Telemetry & Benchmark Data Payload

Embed these exact verified metrics inside `src/data/researchMetrics.ts` so every number displayed in the 3D HUD and interactive metrics drawer matches your audited codebase (`43/43 AUDIT: PASS`):

```ts
export const RESEARCH_METRICS = {
  repositoryUrl: "https://github.com/barnorris05-bond/deforestation",
  dataset: {
    name: "EuroSAT RGB (Sentinel-2)",
    totalPatches: 27000,
    splits: { train: 21600, val: 2700, test: 2700 },
    gsdMeters: 10.0,
    patchPixels: 64,
    tilePhysicalMeters: 640,
    tileAreaHectares: 40.96,
  },
  model: {
    architecture: "ResNet50 (Two-Phase Differential Transfer Learning)",
    totalParameters: 24562762,
    testAccuracy: 0.9752,
    testMacroF1: 0.9743,
    cohensKappa: 0.9724,
    calibration: {
      bins: 15,
      eceBefore: 0.0961,
      eceAfter: 0.0055,
      nllBefore: 0.1714,
      nllAfter: 0.0851,
      optimalTemperature: 0.5794,
    },
    perClassF1: [
      { className: "SeaLake", f1: 0.9933, category: "Water" },
      { className: "Residential", f1: 0.9884, category: "Anthropogenic" },
      { className: "Forest", f1: 0.9852, category: "Baseline Canopy" },
      { className: "River", f1: 0.9810, category: "Water" },
      { className: "Industrial", f1: 0.9785, category: "Anthropogenic" },
      { className: "HerbaceousVegetation", f1: 0.9720, category: "Natural" },
      { className: "Highway", f1: 0.9710, category: "Anthropogenic" },
      { className: "PermanentCrop", f1: 0.9541, category: "Anthropogenic" },
      { className: "AnnualCrop", f1: 0.9516, category: "Anthropogenic" },
      { className: "Pasture", f1: 0.9487, category: "Anthropogenic" },
    ],
  },
  gapTaxonomy: [
    {
      id: "Q1",
      label: "Confirmed Loss Agreement",
      dlLabel: "1 (Loss)",
      gfwLabel: "1 (Loss)",
      color: "#FF2A2A",
      description:
        "Large-scale canopy clearing confirmed by both scene-level ResNet50 transitions and 30m Hansen/GFW lossyear, enriched with proximate driver attribution (Pasture vs. AnnualCrop vs. Highway).",
    },
    {
      id: "Q2",
      label: "Model Omission Gap (GFW-Only)",
      dlLabel: "0 (Intact)",
      gfwLabel: "1 (Loss)",
      color: "#F59E0B",
      description:
        "Sub-patch selective logging (<25% of 40.96 ha tile cleared) or under-canopy fire degradation where macro-scale crown texture remains dominant at 640m resolution.",
    },
    {
      id: "Q3",
      label: "DL Early-Detection Commission Gap",
      dlLabel: "1 (Loss)",
      gfwLabel: "0 (No Loss)",
      color: "#FF1E56",
      description:
        "Narrow 'fishbone' logging roads, smallholder clearings missed by coarse 30m Landsat annual composites, or transitional secondary scrubland.",
    },
    {
      id: "Q4",
      label: "Intact Canopy / Non-Forest",
      dlLabel: "0 (No Loss)",
      gfwLabel: "0 (No Loss)",
      color: "#10B981",
      description:
        "Undisturbed primary tropical forest, permanent riparian corridors, or agricultural plots cleared prior to T1 baseline.",
    },
  ],
  verification: {
    fastTestsPassed: 171,
    slowTestsPassed: 3,
    auditChecksPassed: "43/43",
    peakRamGB: 1.5,
  },
} as const;
```

---

## 10. Performance & Debugging Checklist

Before shipping or deploying the showcase (e.g., to Vercel or GitHub Pages), verify every item below:

* \[ \] **Selective Bloom Verification:** Do the inner crimson core of `OrbitalScanRing`, the active EuroSAT cores, and the `Q1`/`Q3` monolith telemetry strips glow cleanly against `#040506`? Confirm `toneMapped={false}` is set on all HDR emissive materials and `luminanceThreshold={1.0}` is configured on `<Bloom />`.
* \[ \] **Zero Scroll Layout Shift:** Confirm `#scroll-container` maintains `600vh` height without horizontal overflow (`overflow-x: hidden` on `html, body`).
* \[ \] **HUD Pointer Pass-Through:** Verify that hovering over the 3D viewport triggers cursor raycast repulsion on the voxels while all navbar links, quadrant filter pills (`Q1`–`Q4`), and the metrics drawer remain clickable (`pointer-events-auto`).
* \[ \] **Memory & Context Disposal:** Hot-reload in `npm run dev` and confirm `geometry.dispose()`, `material.dispose()`, and `ScrollTrigger.getAll().forEach(t => t.kill())` execute cleanly on unmount with zero WebGL context loss warnings.
* \[ \] **Draw Call Budget:** Open browser DevTools or `r3f-perf`—total WebGL draw calls must remain **under 25 draw calls** across the entire 600vh journey via `InstancedMesh` batching.