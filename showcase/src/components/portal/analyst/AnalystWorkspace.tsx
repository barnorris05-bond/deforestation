"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  Send,
  Upload,
  X,
} from "lucide-react";
import BitemporalPanel, {
  type BitemporalView,
} from "@/components/portal/analyst/BitemporalPanel";
import GradcamViewer from "@/components/portal/analyst/GradcamViewer";
import EmptyState from "@/components/portal/EmptyState";
import ErrorState from "@/components/portal/ErrorState";
import LoadingState from "@/components/portal/LoadingState";
import Modal from "@/components/portal/Modal";
import SectionHeader from "@/components/portal/SectionHeader";
import StatusBadge from "@/components/portal/StatusBadge";
import ProbabilityBars from "@/components/portal/charts/ProbabilityBars";
import {
  ApiError,
  getJson,
  postFormData,
} from "@/lib/apiClient";
import {
  getProbabilityRows,
  makeAlertId,
} from "@/lib/analytics";
import {
  ANALYST_VERDICTS,
  OFFICER_OPTIONS,
  QUADRANT_META,
  formatPercent,
} from "@/lib/portalData";
import { hasPermission } from "@/lib/permissions";
import { useOperationalState } from "@/lib/useOperationalState";
import { usePortalAuth } from "@/state/portalAuth";
import {
  describeApiError,
  validateBiTemporalPrediction,
  validateGradcamPayload,
  validateMetrics,
  validatePatchPrediction,
} from "@/lib/validation";
import type { AnalystVerdictCode } from "@/types/alerts";
import type { MetricsSummary } from "@/types/metrics";
import {
  ANTHROPOGENIC_CLASSES,
  EUROSAT_CLASSES,
  type BiTemporalPrediction,
  type GradcamSample,
  type GradcamSamplesPayload,
  type PatchPrediction,
} from "@/types/prediction";

const DEFAULT_TEMPERATURE = 0.579399;
const MAX_TOTAL_UPLOAD_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

type SelectionMode = "sample" | "scenario" | "upload" | "bitemporal-upload";
type UploadKind = "single" | "pair";
type TemperatureMode = "calibrated" | "raw";
type Side = "t1" | "t2";

interface ScenarioPreset {
  id: string;
  title: string;
  transition: string;
  t1SampleId: string;
  t2SampleId: string;
  description: string;
}

const SCENARIOS: readonly ScenarioPreset[] = [
  {
    id: "amazonia-frontier",
    title: "Amazonia Frontier",
    transition: "Forest → AnnualCrop",
    t1SampleId: "Forest_6",
    t2SampleId: "AnnualCrop_1658",
    description:
      "Demo composition: a Forest sample as T1 and an AnnualCrop sample as T2.",
  },
  {
    id: "peri-urban-expansion",
    title: "Peri-Urban Expansion",
    transition: "Forest → Industrial",
    t1SampleId: "Forest_6",
    t2SampleId: "Industrial_723",
    description:
      "Demo composition: a Forest sample as T1 and an Industrial sample as T2.",
  },
  {
    id: "intact-canopy",
    title: "Intact Canopy",
    transition: "Forest → Forest",
    t1SampleId: "Forest_6",
    t2SampleId: "Forest_6",
    description:
      "Demo composition: the Forest sample is used on both sides of the comparison.",
  },
  {
    id: "agricultural-rotation",
    title: "Agricultural Rotation",
    transition: "Pasture → AnnualCrop",
    t1SampleId: "Pasture_1582",
    t2SampleId: "AnnualCrop_1658",
    description:
      "Demo composition: a Pasture sample as T1 and an AnnualCrop sample as T2.",
  },
];

interface VerdictEvidence {
  tileId: string;
  t1Class: string;
  t2Class: string;
  confidence: number | null;
  sourceLabel: string;
  hansenStatus: string;
}

interface PendingDispatch {
  evidence: VerdictEvidence;
  verdict: AnalystVerdictCode;
  notes: string;
  officer: string;
  alertId: string;
}

interface ViewerNotice {
  tone: "info" | "warn";
  text: string;
}

function runtimeIsFallback(backend: string | null | undefined): boolean {
  return Boolean(backend && backend.toLowerCase().includes("fallback"));
}

function validateUploadFile(file: File): string | null {
  const dot = file.name.lastIndexOf(".");
  const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return `Unsupported file type for "${file.name}". Use PNG, JPG or JPEG.`;
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return `Unsupported MIME type "${file.type}" for "${file.name}". Use image/png or image/jpeg.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_TOTAL_UPLOAD_BYTES) {
    return `"${file.name}" is larger than the 4 MB total upload limit.`;
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The preview is not a data URL."));
    };
    reader.onerror = () => reject(new Error("The preview could not be read."));
    reader.readAsDataURL(file);
  });
}

function fileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AnalystWorkspace({
  initialTileId,
}: {
  initialTileId: string | null;
}) {
  const { session } = usePortalAuth();
  const canRunPredictions = hasPermission(session?.roleId, "run_predictions");
  const { state, dispatchAlert } = useOperationalState();

  const [samplesPayload, setSamplesPayload] =
    useState<GradcamSamplesPayload | null>(null);
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const [mode, setMode] = useState<SelectionMode>("sample");
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(
    null
  );
  const [viewerNotice, setViewerNotice] = useState<ViewerNotice | null>(null);

  const [uploadKind, setUploadKind] = useState<UploadKind>("single");
  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [pairT1, setPairT1] = useState<File | null>(null);
  const [pairT2, setPairT2] = useState<File | null>(null);
  const [singlePreview, setSinglePreview] = useState<string | null>(null);
  const [t1Preview, setT1Preview] = useState<string | null>(null);
  const [t2Preview, setT2Preview] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [predicting, setPredicting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [singlePrediction, setSinglePrediction] =
    useState<PatchPrediction | null>(null);
  const [bitemporalPrediction, setBitemporalPrediction] =
    useState<BiTemporalPrediction | null>(null);
  const [viewSide, setViewSide] = useState<Side>("t2");

  const [temperatureMode, setTemperatureMode] =
    useState<TemperatureMode>("calibrated");
  const [verdict, setVerdict] = useState<AnalystVerdictCode | null>(null);
  const [verdictNotes, setVerdictNotes] = useState("");
  const [verdictOfficer, setVerdictOfficer] = useState("Unassigned");
  const [pendingDispatch, setPendingDispatch] =
    useState<PendingDispatch | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const initialTileHandledRef = useRef(false);

  const loadSamples = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setSamplesLoading(true);
    setSamplesError(null);
    setMetricsError(null);
    const [samplesResult, metricsResult] = await Promise.allSettled([
      getJson("/data/api/gradcam_samples.json", {
        validate: validateGradcamPayload,
        timeoutMs: 9000,
      }),
      getJson("/api/v1/metrics", {
        validate: validateMetrics,
        timeoutMs: 8000,
      }),
    ]);
    if (requestId !== requestIdRef.current) return;
    if (samplesResult.status === "fulfilled") {
      setSamplesPayload(samplesResult.value);
    } else {
      setSamplesPayload(null);
      setSamplesError(describeApiError(samplesResult.reason));
    }
    if (metricsResult.status === "fulfilled") {
      setMetrics(metricsResult.value);
    } else {
      setMetrics(null);
      setMetricsError(describeApiError(metricsResult.reason));
    }
    setSamplesLoading(false);
  }, []);

  useEffect(() => {
    void loadSamples();
    return () => {
      requestIdRef.current += 1;
      abortRef.current?.abort();
    };
  }, [loadSamples]);

  useEffect(() => {
    if (!samplesPayload) return;
    const samples = samplesPayload.samples;
    if (!initialTileHandledRef.current) {
      initialTileHandledRef.current = true;
      if (initialTileId) {
        const match = samples.find(
          (sample) =>
            sample.id === initialTileId || sample.filename === initialTileId
        );
        if (match) {
          setMode("sample");
          setSelectedScenarioId(null);
          setSelectedSampleId(match.id);
          setViewerNotice({
            tone: "info",
            text: `Loaded tile ${match.id} from Command Center.`,
          });
          return;
        }
        setSelectedSampleId(samples[0]?.id ?? null);
        setViewerNotice({
          tone: "warn",
          text: `Tile "${initialTileId}" was requested from Command Center, but it is not in the static Grad-CAM sample set. Choose a sample, a demo scenario or upload a patch.`,
        });
        return;
      }
      setSelectedSampleId(samples[0]?.id ?? null);
      return;
    }
    if (!selectedSampleId || !samples.some((sample) => sample.id === selectedSampleId)) {
      setSelectedSampleId(samples[0]?.id ?? null);
    }
  }, [initialTileId, samplesPayload, selectedSampleId]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 7000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const samples = useMemo(
    () => samplesPayload?.samples ?? [],
    [samplesPayload]
  );
  const selectedSample =
    samples.find((sample) => sample.id === selectedSampleId) ??
    samples[0] ??
    null;
  const selectedScenario =
    SCENARIOS.find((scenario) => scenario.id === selectedScenarioId) ?? null;
  const scenarioT1 = selectedScenario
    ? samples.find((sample) => sample.id === selectedScenario.t1SampleId) ?? null
    : null;
  const scenarioT2 = selectedScenario
    ? samples.find((sample) => sample.id === selectedScenario.t2SampleId) ?? null
    : null;
  const activeSampleForViewer =
    mode === "scenario" ? scenarioT2 ?? selectedSample : selectedSample;

  const resetVerdictDraft = () => {
    setVerdict(null);
    setVerdictNotes("");
    setPendingDispatch(null);
    setDispatchError(null);
  };

  const selectSample = (sample: GradcamSample) => {
    if (predicting) return;
    setMode("sample");
    setSelectedSampleId(sample.id);
    setSelectedScenarioId(null);
    setViewerNotice(null);
    setTemperatureMode("calibrated");
    resetVerdictDraft();
  };

  const selectScenario = (scenario: ScenarioPreset) => {
    if (predicting) return;
    const t1 = samples.find((sample) => sample.id === scenario.t1SampleId);
    const t2 = samples.find((sample) => sample.id === scenario.t2SampleId);
    if (!t1 || !t2) {
      setViewerNotice({
        tone: "warn",
        text: "The samples for this demo scenario are not loaded.",
      });
      return;
    }
    setMode("scenario");
    setSelectedScenarioId(scenario.id);
    setSelectedSampleId(scenario.t2SampleId);
    setViewerNotice({
      tone: "info",
      text: `Demo scenario "${scenario.title}" selected. It uses independent sample patches, not a co-registered T1/T2 pair.`,
    });
    setTemperatureMode("calibrated");
    resetVerdictDraft();
  };

  const acceptSingleFile = async (file: File) => {
    const validation = validateUploadFile(file);
    if (validation) {
      setUploadError(validation);
      setUploadNotice(null);
      return;
    }
    try {
      const preview = await readFileAsDataUrl(file);
      setSingleFile(file);
      setSinglePreview(preview);
      setSinglePrediction(null);
      setBitemporalPrediction(null);
      setMode("upload");
      setViewerNotice(null);
      setUploadError(null);
      setUploadNotice(null);
      setTemperatureMode("calibrated");
      resetVerdictDraft();
    } catch {
      setUploadError("The image preview could not be read. Choose another file.");
    }
  };

  const acceptPairSlot = async (slot: Side, file: File) => {
    const validation = validateUploadFile(file);
    if (validation) {
      setUploadError(validation);
      setUploadNotice(null);
      return;
    }
    const other = slot === "t1" ? pairT2 : pairT1;
    if (other && other.size + file.size > MAX_TOTAL_UPLOAD_BYTES) {
      setUploadError(
        "The T1 and T2 files together exceed the 4 MB total upload limit."
      );
      setUploadNotice(null);
      return;
    }
    try {
      const preview = await readFileAsDataUrl(file);
      if (slot === "t1") {
        setPairT1(file);
        setT1Preview(preview);
      } else {
        setPairT2(file);
        setT2Preview(preview);
      }
      setSinglePrediction(null);
      setBitemporalPrediction(null);
      if (other) {
        setMode("bitemporal-upload");
        setViewSide("t2");
      }
      setViewerNotice(null);
      setUploadError(null);
      setUploadNotice(null);
      setTemperatureMode("calibrated");
      resetVerdictDraft();
    } catch {
      setUploadError("The image preview could not be read. Choose another file.");
    }
  };

  const acceptPairFiles = async (t1: File, t2: File) => {
    const firstError = validateUploadFile(t1) ?? validateUploadFile(t2);
    if (firstError) {
      setUploadError(firstError);
      setUploadNotice(null);
      return;
    }
    if (t1.size + t2.size > MAX_TOTAL_UPLOAD_BYTES) {
      setUploadError(
        "The T1 and T2 files together exceed the 4 MB total upload limit."
      );
      setUploadNotice(null);
      return;
    }
    try {
      const [preview1, preview2] = await Promise.all([
        readFileAsDataUrl(t1),
        readFileAsDataUrl(t2),
      ]);
      setPairT1(t1);
      setPairT2(t2);
      setT1Preview(preview1);
      setT2Preview(preview2);
      setSinglePrediction(null);
      setBitemporalPrediction(null);
      setMode("bitemporal-upload");
      setViewSide("t2");
      setViewerNotice(null);
      setUploadError(null);
      setUploadNotice(null);
      setTemperatureMode("calibrated");
      resetVerdictDraft();
    } catch {
      setUploadError("The image previews could not be read. Choose other files.");
    }
  };

  const clearSingleFile = () => {
    if (predicting) return;
    setSingleFile(null);
    setSinglePreview(null);
    setSinglePrediction(null);
    setUploadError(null);
    setUploadNotice(null);
    resetVerdictDraft();
    if (mode === "upload") {
      setMode("sample");
      setViewerNotice(null);
    }
  };

  const clearPairSlot = (slot: Side) => {
    if (predicting) return;
    if (slot === "t1") {
      setPairT1(null);
      setT1Preview(null);
    } else {
      setPairT2(null);
      setT2Preview(null);
    }
    setBitemporalPrediction(null);
    setUploadError(null);
    setUploadNotice(null);
    resetVerdictDraft();
    if (mode === "bitemporal-upload") {
      setMode("sample");
      setViewerNotice(null);
    }
  };

  const handleSingleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) void acceptSingleFile(file);
  };

  const handlePairInput = (slot: Side) => (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) void acceptPairSlot(slot, file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (predicting) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length === 0) return;
    if (uploadKind === "single") {
      void acceptSingleFile(files[0]);
      return;
    }
    if (files.length >= 2) {
      void acceptPairFiles(files[0], files[1]);
      return;
    }
    const slot: Side = !pairT1 ? "t1" : !pairT2 ? "t2" : "t1";
    void acceptPairSlot(slot, files[0]);
  };

  const switchUploadKind = (kind: UploadKind) => {
    if (predicting) return;
    setUploadKind(kind);
    setUploadError(null);
    setUploadNotice(null);
  };

  const handlePredict = async () => {
    if (predicting) return;
    if (!canRunPredictions) {
      setUploadError("Your active role lacks run_predictions permission.");
      return;
    }
    const single = uploadKind === "single";
    if (single && !singleFile) {
      setUploadError("Choose a PNG or JPEG patch first.");
      return;
    }
    if (!single && (!pairT1 || !pairT2)) {
      setUploadError("Choose both a T1 baseline image and a T2 target image.");
      return;
    }
    const totalBytes = single
      ? singleFile?.size ?? 0
      : (pairT1?.size ?? 0) + (pairT2?.size ?? 0);
    if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
      setUploadError(
        "The upload exceeds the 4 MB total limit. Choose smaller files."
      );
      return;
    }

    setUploadError(null);
    setUploadNotice(null);
    setDispatchError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setPredicting(true);
    try {
      const form = new FormData();
      if (single && singleFile) {
        form.append("file", singleFile);
        const result = await postFormData<PatchPrediction>(
          "/api/v1/predict",
          form,
          {
            signal: controller.signal,
            timeoutMs: 30000,
            validate: validatePatchPrediction,
          }
        );
        setSinglePrediction(result);
        setBitemporalPrediction(null);
        setMode("upload");
        setTemperatureMode("calibrated");
        resetVerdictDraft();
        setUploadNotice(
          result.is_demo_fallback || runtimeIsFallback(result.runtime_backend)
            ? "Fallback distribution returned. Read the warning above the result before using it."
            : `Prediction completed with live backend "${result.runtime_backend}".`
        );
      } else if (pairT1 && pairT2) {
        form.append("t1_file", pairT1);
        form.append("t2_file", pairT2);
        const result = await postFormData<BiTemporalPrediction>(
          "/api/v1/predict",
          form,
          {
            signal: controller.signal,
            timeoutMs: 30000,
            validate: validateBiTemporalPrediction,
          }
        );
        setBitemporalPrediction(result);
        setSinglePrediction(null);
        setMode("bitemporal-upload");
        setViewSide("t2");
        setTemperatureMode("calibrated");
        resetVerdictDraft();
        setUploadNotice(
          result.is_demo_fallback || runtimeIsFallback(result.runtime_backend)
            ? "Fallback distribution returned. Read the warning above the result before using it."
            : `Bi-temporal prediction completed with live backend "${result.runtime_backend}".`
        );
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.message === "The request was cancelled."
      ) {
        setUploadNotice(
          "Prediction request cancelled. No result was recorded."
        );
      } else {
        setUploadError(
          `${describeApiError(error)} No result was recorded.`
        );
      }
    } finally {
      setPredicting(false);
      abortRef.current = null;
    }
  };

  const cancelPrediction = () => {
    abortRef.current?.abort();
  };

  // ---- Derived viewer state -------------------------------------------------
  let baseImage: string | null = null;
  let overlayImage: string | null = null;
  let viewerKey = "";
  let leftLabel = "RGB TILE";
  let rightLabel = "GRAD-CAM OVERLAY";
  let overlayNote = "";
  let rightUnavailableMessage =
    "No Grad-CAM overlay is available for this selection.";
  let leftMeta = "";
  let viewerBadgeText = "No selection";
  let viewerBadgeTone: "static" | "live" | "warn" | "muted" = "muted";

  if (mode === "sample" || mode === "scenario") {
    baseImage = activeSampleForViewer?.original_png_b64 ?? null;
    overlayImage = activeSampleForViewer?.gradcam_overlay_b64 ?? null;
    viewerKey = `sample-${activeSampleForViewer?.id ?? "none"}-${mode === "scenario" ? selectedScenarioId ?? "scenario" : "sample"}`;
    leftLabel =
      mode === "scenario" ? "RGB · T2 TARGET SAMPLE" : "RGB · SAMPLE PATCH";
    rightLabel = "GRAD-CAM OVERLAY";
    leftMeta = activeSampleForViewer
      ? `${activeSampleForViewer.filename} · ${activeSampleForViewer.image_size || "?"}px · predicted ${activeSampleForViewer.predicted_class}`
      : "";
    overlayNote = overlayImage
      ? `Precomputed Grad-CAM from the static sample artifact. Target layer ${activeSampleForViewer?.target_layer ?? samplesPayload?.target_layer ?? "not reported"}. Overlay opacity fades the heatmap over the RGB tile.`
      : "This sample has no Grad-CAM overlay. No activation map is invented.";
    rightUnavailableMessage =
      "The static sample payload has no Grad-CAM overlay for this tile.";
    viewerBadgeText = mode === "scenario" ? "Demo scenario" : "Static artifact";
    viewerBadgeTone = mode === "scenario" ? "warn" : "static";
  } else if (mode === "upload") {
    const fallback = runtimeIsFallback(singlePrediction?.runtime_backend);
    baseImage = singlePreview;
    overlayImage = singlePrediction?.gradcam_overlay_b64 ?? null;
    viewerKey = `upload-${singleFile?.name ?? "file"}-${singleFile?.size ?? 0}-${singlePrediction ? "done" : "pre"}`;
    leftLabel = "RGB · UPLOADED PATCH";
    leftMeta = singleFile
      ? `${singleFile.name} · ${fileSizeLabel(singleFile.size)}${singlePrediction ? ` · predicted ${singlePrediction.predicted_class}` : " · not yet predicted"}`
      : "";
    if (!singlePrediction) {
      rightLabel = "GRAD-CAM OVERLAY";
      overlayNote =
        "Run prediction to request an inference result. Grad-CAM is shown only if the API returns an overlay.";
      rightUnavailableMessage =
        "Run a prediction first. Grad-CAM appears only if the API returns an overlay.";
      viewerBadgeText = "Preview only";
      viewerBadgeTone = "muted";
    } else if (fallback) {
      rightLabel = overlayImage
        ? "SAMPLE GRAD-CAM (FALLBACK)"
        : "GRAD-CAM OVERLAY";
      overlayNote = overlayImage
        ? "Fallback overlay: this heatmap is a static sample overlay matched to the predicted class by the standalone demo route. It was not computed for this upload and does not explain this image."
        : "The standalone fallback did not return an overlay for this patch.";
      rightUnavailableMessage =
        "The standalone fallback returned no Grad-CAM overlay.";
      viewerBadgeText = "Demo fallback";
      viewerBadgeTone = "warn";
    } else {
      rightLabel = "GRAD-CAM OVERLAY";
      overlayNote = overlayImage
        ? "Grad-CAM overlay returned by the live prediction backend for this patch."
        : "The live prediction backend did not return a Grad-CAM overlay for this patch.";
      rightUnavailableMessage =
        "The prediction response did not include a Grad-CAM overlay.";
      viewerBadgeText = `Live inference · ${singlePrediction.runtime_backend}`;
      viewerBadgeTone = "live";
    }
  } else {
    const fallback = runtimeIsFallback(bitemporalPrediction?.runtime_backend);
    baseImage = viewSide === "t1" ? t1Preview : t2Preview;
    overlayImage = null;
    viewerKey = `pair-${pairT1?.name ?? "t1"}-${pairT2?.name ?? "t2"}-${viewSide}-${bitemporalPrediction ? "done" : "pre"}`;
    leftLabel =
      viewSide === "t1" ? "RGB · T1 BASELINE" : "RGB · T2 TARGET";
    leftMeta =
      viewSide === "t1"
        ? pairT1
          ? `${pairT1.name} · ${fileSizeLabel(pairT1.size)}`
          : ""
        : pairT2
          ? `${pairT2.name} · ${fileSizeLabel(pairT2.size)}`
          : "";
    rightLabel = "GRAD-CAM OVERLAY";
    overlayNote =
      "The /api/v1/predict pair response contains class transition information only. No activation map is returned for either side of the pair.";
    rightUnavailableMessage =
      "The bi-temporal prediction response returns no Grad-CAM overlay. Use a single patch upload or a static sample for Grad-CAM evidence.";
    viewerBadgeText = bitemporalPrediction
      ? fallback
        ? "Demo fallback"
        : `Live inference · ${bitemporalPrediction.runtime_backend}`
      : "Preview only";
    viewerBadgeTone = bitemporalPrediction
      ? fallback
        ? "warn"
        : "live"
      : "muted";
  }

  // ---- Derived classification and probability state -----------------------
  let topClass: string | null = null;
  let topConfidence: number | null = null;
  let probabilityMap: Record<string, number> | null = null;
  let probabilityScope = "no active prediction";

  if (mode === "sample" && activeSampleForViewer) {
    topClass = activeSampleForViewer.predicted_class;
    topConfidence = activeSampleForViewer.calibrated_confidence;
    probabilityMap = {
      [activeSampleForViewer.predicted_class]:
        activeSampleForViewer.calibrated_confidence,
    };
    probabilityScope = "static sample";
  } else if (mode === "scenario" && scenarioT2) {
    topClass = scenarioT2.predicted_class;
    topConfidence = scenarioT2.calibrated_confidence;
    probabilityMap = {
      [scenarioT2.predicted_class]: scenarioT2.calibrated_confidence,
    };
    probabilityScope = "demo scenario T2 sample";
  } else if (mode === "upload" && singlePrediction) {
    topClass = singlePrediction.predicted_class;
    topConfidence = singlePrediction.calibrated_confidence;
    probabilityMap = singlePrediction.probabilities;
    probabilityScope = runtimeIsFallback(singlePrediction.runtime_backend)
      ? "uploaded patch (demo fallback)"
      : "uploaded patch (live inference)";
  } else if (mode === "bitemporal-upload" && bitemporalPrediction) {
    topClass = bitemporalPrediction.class_t2;
    topConfidence = bitemporalPrediction.confidence_t2;
    probabilityMap = Object.fromEntries(
      bitemporalPrediction.top3_t2.map((item) => [
        item.class_name,
        item.probability,
      ])
    );
    probabilityScope = "bi-temporal T2 target (top 3 only)";
  }

  const probabilityBreakdown = useMemo(
    () => getProbabilityRows(probabilityMap, EUROSAT_CLASSES),
    [probabilityMap]
  );

  const calibratedTemperature =
    metrics?.temperature ??
    samplesPayload?.temperature ??
    singlePrediction?.temperature ??
    bitemporalPrediction?.temperature ??
    DEFAULT_TEMPERATURE;
  const rawModeRequested = temperatureMode === "raw";
  const probabilityCaption = rawModeRequested
    ? `Raw T=1.0000 mode requested, but the available API payloads return no raw logits. Bars stay at the calibrated T=${calibratedTemperature.toFixed(4)} output.`
    : probabilityBreakdown.normalized
      ? `Complete 10-class distribution for the ${probabilityScope}, renormalized to sum to 1.000.`
      : probabilityMap
        ? `Partial distribution for the ${probabilityScope}: only the returned class probabilities are shown. Missing classes are not invented.`
        : undefined;

  // ---- Derived bi-temporal view -------------------------------------------
  let bitemporalView: BitemporalView | null = null;
  let bitemporalEmptyMessage =
    "Select a demo scenario or run a T1/T2 upload prediction to view a bi-temporal comparison.";

  if (mode === "bitemporal-upload") {
    if (bitemporalPrediction) {
      const fallback =
        bitemporalPrediction.is_demo_fallback === true ||
        runtimeIsFallback(bitemporalPrediction.runtime_backend);
      const detected = bitemporalPrediction.deforestation_detected;
      bitemporalView = {
        badgeText: fallback ? "DEMO FALLBACK" : "LIVE BI-TEMPORAL INFERENCE",
        badgeTone: fallback ? "warn" : "live",
        isFallback: fallback,
        t1Class: bitemporalPrediction.class_t1,
        t2Class: bitemporalPrediction.class_t2,
        confT1: bitemporalPrediction.confidence_t1,
        confT2: bitemporalPrediction.confidence_t2,
        forestProbT1: null,
        forestProbT2: null,
        forestDelta: bitemporalPrediction.forest_prob_delta,
        ndviDelta: null,
        hansenStatus: "Not available from /api/v1/predict",
        resultLabel: fallback
          ? "DEMO FALLBACK OUTPUT"
          : detected
            ? "DEFORESTATION DETECTED"
            : "STABLE CANOPY",
        resultDetail: fallback
          ? `Fallback flag: ${detected ? "deforestation detected" : "no deforestation flag"} · transition ${bitemporalPrediction.transition_label}. This is not model inference and cannot support a real clearing claim.`
          : `${bitemporalPrediction.transition_label} · change score ${bitemporalPrediction.deforestation_change_score.toFixed(3)} · category ${bitemporalPrediction.change_category}.`,
        resultColor: fallback ? "#D4A359" : detected ? "#D46A4C" : "#85B294",
        caveat: fallback
          ? "Fallback distribution only: the endpoint had no FastAPI upstream and generated placeholder probabilities from file bytes. It is not model evidence."
          : "The prediction API returns class transitions and a forest-probability delta, but no absolute P(Forest) values, NDVI delta or Hansen lossyear. A single RGB classification alone does not prove deforestation.",
        runtimeBackend: bitemporalPrediction.runtime_backend,
        transitionScore: bitemporalPrediction.deforestation_change_score,
        changeCategory: bitemporalPrediction.change_category,
        spectralL1Delta: bitemporalPrediction.spectral_l1_delta,
        t1Image: t1Preview,
        t2Image: t2Preview,
        t1Caption: `T1 baseline · ${pairT1?.name ?? "uploaded file"}`,
        t2Caption: `T2 target · ${pairT2?.name ?? "uploaded file"}`,
      };
    } else {
      bitemporalEmptyMessage =
        "T1 and T2 files are loaded. Run prediction to compute the transition flag.";
    }
  } else if (mode === "scenario" && selectedScenario && scenarioT1 && scenarioT2) {
    const t1Class = scenarioT1.predicted_class;
    const t2Class = scenarioT2.predicted_class;
    const detected = t1Class === "Forest" && ANTHROPOGENIC_CLASSES.has(t2Class);
    const stable = t1Class === "Forest" && t2Class === "Forest";
    bitemporalView = {
      badgeText: "DEMO SCENARIO",
      badgeTone: "demo",
      isFallback: false,
      t1Class,
      t2Class,
      confT1: scenarioT1.calibrated_confidence,
      confT2: scenarioT2.calibrated_confidence,
      forestProbT1: null,
      forestProbT2: null,
      forestDelta: null,
      ndviDelta: null,
      hansenStatus: "Not available in the static sample artifact",
      resultLabel: detected
        ? "DEFORESTATION DETECTED"
        : stable
          ? "STABLE CANOPY"
          : "NON-FOREST TRANSITION",
      resultDetail: `${t1Class} → ${t2Class} · target sample confidence ${(scenarioT2.calibrated_confidence * 100).toFixed(2)}% · demo scenario only.`,
      resultColor: detected ? "#D46A4C" : stable ? "#85B294" : "#D4A359",
      caveat:
        "Synthetic demonstration scenario composed from two independent EuroSAT test patches. The images are not a co-registered T1/T2 pair. NDVI delta and Hansen lossyear are unavailable, and this scenario is not evidence of real clearing.",
      transitionScore: null,
      changeCategory: null,
      spectralL1Delta: null,
      t1Image: scenarioT1.original_png_b64,
      t2Image: scenarioT2.original_png_b64,
      t1Caption: `T1 sample ${scenarioT1.id} · ${t1Class}`,
      t2Caption: `T2 sample ${scenarioT2.id} · ${t2Class}`,
    };
  } else if (mode === "sample") {
    bitemporalEmptyMessage =
      "Single-patch sample mode has no T1/T2 pair. Select a demo scenario or upload a co-registered pair to view a bi-temporal comparison.";
  } else if (mode === "upload") {
    bitemporalEmptyMessage =
      "Single-patch upload mode produces a classification only. Upload a T1/T2 pair for a bi-temporal comparison.";
  }

  // ---- Derived verdict evidence ------------------------------------------
  let evidence: VerdictEvidence | null = null;
  let evidenceBlockReason: string | null = null;

  if (mode === "sample" && activeSampleForViewer) {
    evidence = {
      tileId: `sample:${activeSampleForViewer.id}`,
      t1Class: "Not available (single patch)",
      t2Class: activeSampleForViewer.predicted_class,
      confidence: activeSampleForViewer.calibrated_confidence,
      sourceLabel: "Analyst Lab · static Grad-CAM sample",
      hansenStatus: "Not available in the static sample artifact",
    };
  } else if (mode === "scenario" && selectedScenario && scenarioT1 && scenarioT2) {
    evidence = {
      tileId: `scenario:${selectedScenario.id}:${scenarioT1.id}:${scenarioT2.id}`,
      t1Class: scenarioT1.predicted_class,
      t2Class: scenarioT2.predicted_class,
      confidence: scenarioT2.calibrated_confidence,
      sourceLabel: `Analyst Lab · demo scenario ${selectedScenario.title}`,
      hansenStatus: "Not available (demo scenario)",
    };
  } else if (mode === "upload" && singlePrediction) {
    if (
      singlePrediction.is_demo_fallback === true ||
      runtimeIsFallback(singlePrediction.runtime_backend)
    ) {
      evidenceBlockReason =
        "Verdict dispatch is disabled for a demo fallback distribution. Connect a live FastAPI backend, or use a static sample or demo scenario.";
    } else {
      evidence = {
        tileId: `upload:${singleFile?.name ?? "patch"}:${singleFile?.size ?? 0}:${singleFile?.lastModified ?? 0}`,
        t1Class: "Not available (single patch)",
        t2Class: singlePrediction.predicted_class,
        confidence: singlePrediction.calibrated_confidence,
        sourceLabel: "Analyst Lab · uploaded single patch (live inference)",
        hansenStatus: "Not available from /api/v1/predict",
      };
    }
  } else if (mode === "bitemporal-upload" && bitemporalPrediction) {
    if (
      bitemporalPrediction.is_demo_fallback === true ||
      runtimeIsFallback(bitemporalPrediction.runtime_backend)
    ) {
      evidenceBlockReason =
        "Verdict dispatch is disabled for a demo fallback distribution. Connect a live FastAPI backend, or use a static sample or demo scenario.";
    } else {
      evidence = {
        tileId: `upload-pair:${pairT1?.name ?? "t1"}:${pairT1?.size ?? 0}:${pairT1?.lastModified ?? 0}:${pairT2?.name ?? "t2"}:${pairT2?.size ?? 0}:${pairT2?.lastModified ?? 0}`,
        t1Class: bitemporalPrediction.class_t1,
        t2Class: bitemporalPrediction.class_t2,
        confidence: bitemporalPrediction.confidence_t2,
        sourceLabel: "Analyst Lab · uploaded T1/T2 pair (live inference)",
        hansenStatus: "Not available from /api/v1/predict",
      };
    }
  } else if (mode === "sample" || mode === "scenario") {
    evidenceBlockReason =
      "Sample imagery is not loaded yet. Retry the sample request to enable a verdict.";
  } else if (mode === "upload") {
    evidenceBlockReason =
      "Run prediction on the uploaded patch to enable a verdict.";
  } else {
    evidenceBlockReason =
      "Run prediction on the uploaded T1/T2 pair to enable a verdict.";
  }

  const prospectiveAlertId =
    evidence && verdict ? makeAlertId(evidence.tileId, verdict) : null;
  const existingAlert = prospectiveAlertId
    ? state.dispatchedAlerts.find((alert) => alert.id === prospectiveAlertId) ??
      null
    : null;

  const openReview = () => {
    if (!evidence || !verdict || existingAlert) return;
    setDispatchError(null);
    setPendingDispatch({
      evidence,
      verdict,
      notes: verdictNotes.trim(),
      officer: verdictOfficer,
      alertId: makeAlertId(evidence.tileId, verdict),
    });
  };

  const closeReview = () => {
    setPendingDispatch(null);
    setDispatchError(null);
  };

  const confirmVerdictDispatch = () => {
    if (!pendingDispatch) return;
    const result = dispatchAlert({
      id: pendingDispatch.alertId,
      tileId: pendingDispatch.evidence.tileId,
      quadrant: pendingDispatch.verdict,
      lat: null,
      lon: null,
      t1Class: pendingDispatch.evidence.t1Class,
      t2Class: pendingDispatch.evidence.t2Class,
      confidence: pendingDispatch.evidence.confidence,
      ndviDelta: null,
      hansenStatus: pendingDispatch.evidence.hansenStatus,
      analystVerdict: pendingDispatch.verdict,
      technicalNotes: pendingDispatch.notes,
      assignedOfficer: pendingDispatch.officer,
      dispatchNotes: "Dispatched from Analyst Lab verdict.",
      source: "analyst-lab",
      sourceLabel: pendingDispatch.evidence.sourceLabel,
    });
    if (!result.ok) {
      if (result.reason === "duplicate") {
        setDispatchError(
          `An alert with ID ${result.alert?.id ?? pendingDispatch.alertId} already exists. Duplicate dispatch is blocked.`
        );
      } else if (result.reason === "storage") {
        setDispatchError(
          "Browser storage is unavailable. The alert was not saved."
        );
      } else {
        setDispatchError(
          "The alert record is incomplete. The verdict was not dispatched."
        );
      }
      return;
    }
    setFeedback(
      `Alert ${result.alert?.id ?? pendingDispatch.alertId} dispatched to ${result.alert?.assignedOfficer ?? pendingDispatch.officer}. It is now visible in Forest Command and Field Verification.`
    );
    setPendingDispatch(null);
    setDispatchError(null);
    setVerdict(null);
    setVerdictNotes("");
    setVerdictOfficer("Unassigned");
  };

  const canPredict =
    uploadKind === "single"
      ? singleFile !== null
      : pairT1 !== null && pairT2 !== null;

  const singleFallback = Boolean(
    singlePrediction &&
      (singlePrediction.is_demo_fallback === true ||
        runtimeIsFallback(singlePrediction.runtime_backend))
  );
  const bitemporalFallback = Boolean(
    bitemporalPrediction &&
      (bitemporalPrediction.is_demo_fallback === true ||
        runtimeIsFallback(bitemporalPrediction.runtime_backend))
  );

  return (
    <div className="space-y-5">
      <SectionHeader
        kicker="REMOTE SENSING ANALYST // PATCH LAB"
        title="Patch & Grad-CAM Lab"
        description="Inspect real EuroSAT Grad-CAM samples, run patch or pair uploads through /api/v1/predict, compare calibrated and raw temperature modes, and dispatch Q1–Q3 analyst verdicts into the shared alert lifecycle."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone="static">Grad-CAM artifact</StatusBadge>
            <StatusBadge tone="demo">Verdicts: local demo</StatusBadge>
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <aside className="min-w-0 space-y-4 xl:col-span-3">
          <section className="portal-panel p-4">
            <SectionHeader
              id="patch-selection-heading"
              kicker="SAMPLE QUEUE"
              title="Grad-CAM samples"
              description="Five real EuroSAT test patches with precomputed Grad-CAM from layer4[-1].conv3."
            />
            {samplesLoading ? (
              <div className="mt-3">
                <LoadingState compact message="Loading sample queue..." />
              </div>
            ) : samplesError ? (
              <div className="mt-3">
                <ErrorState
                  compact
                  message={`Sample artifact unavailable: ${samplesError}`}
                  onRetry={() => void loadSamples()}
                />
              </div>
            ) : !samplesPayload ? (
              <div className="mt-3">
                <EmptyState
                  title="No samples loaded"
                  message="The Grad-CAM sample artifact returned no usable samples."
                />
              </div>
            ) : (
              <ul className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-1">
                {samplesPayload.samples.map((sample) => {
                  const active =
                    mode === "sample" && selectedSampleId === sample.id;
                  const hasCam = Boolean(sample.gradcam_overlay_b64);
                  return (
                    <li key={sample.id}>
                      <button
                        type="button"
                        onClick={() => selectSample(sample)}
                        aria-pressed={active}
                        disabled={predicting}
                        className={`flex w-full items-start gap-2.5 border p-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? "border-[#85B294]/55 bg-[#85B294]/[0.06]"
                            : "border-white/[0.08] bg-[#11181c]/20 hover:border-white/25"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sample.original_png_b64}
                          alt={`${sample.true_class} EuroSAT sample ${sample.id}`}
                          className="h-12 w-12 shrink-0 border border-white/10 object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center justify-between gap-1">
                            <span className="break-all font-mono text-[10px] font-bold text-[#EEF2F0]">
                              {sample.id}
                            </span>
                            <span
                              className={`font-mono text-[8px] font-bold uppercase tracking-[0.08em] ${
                                hasCam ? "text-[#A5B2AC]" : "text-[#E0C08A]"
                              }`}
                            >
                              {hasCam ? "Grad-CAM" : "No Grad-CAM"}
                            </span>
                          </span>
                          <span className="mt-1 block break-words font-mono text-[9px] text-[#C2D5C9]">
                            pred {sample.predicted_class} ·{" "}
                            {(sample.calibrated_confidence * 100).toFixed(2)}%
                          </span>
                          <span className="mt-0.5 block font-mono text-[8px] text-[#76857F]">
                            true {sample.true_class} · {sample.filename}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="portal-panel p-4">
            <SectionHeader
              kicker="DEMO PRESETS"
              title="Scenario presets"
              description="Synthetic compositions from independent sample patches. They are demo presets, not observed T1/T2 pairs."
            />
            <div className="mt-3 space-y-2">
              {SCENARIOS.map((scenario) => {
                const active =
                  mode === "scenario" && selectedScenarioId === scenario.id;
                const available =
                  !samplesLoading &&
                  Boolean(samples.find((s) => s.id === scenario.t1SampleId)) &&
                  Boolean(samples.find((s) => s.id === scenario.t2SampleId));
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => selectScenario(scenario)}
                    aria-pressed={active}
                    disabled={!available || predicting}
                    className={`w-full border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] disabled:cursor-not-allowed disabled:opacity-45 ${
                      active
                        ? "border-[#D4A359]/60 bg-[#D4A359]/[0.07]"
                        : "border-white/[0.08] bg-[#11181c]/20 hover:border-white/25"
                    }`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-bold text-[#EEF2F0]">
                        {scenario.title}
                      </span>
                      <StatusBadge tone="demo">Demo</StatusBadge>
                    </span>
                    <span className="mt-1 block font-mono text-[9px] font-bold text-[#E0C08A]">
                      {scenario.transition}
                    </span>
                    <span className="mt-1 block font-mono text-[8px] leading-relaxed text-[#76857F]">
                      {scenario.description}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 border-t border-white/[0.07] pt-2.5 font-mono text-[8px] leading-relaxed text-[#76857F]">
              Scenarios reuse the real sample images and calibrated sample
              confidences. They do not add forest probabilities, NDVI or Hansen
              lossyear fields.
            </p>
          </section>
        </aside>

        <section
          aria-labelledby="evidence-heading"
          className="portal-panel min-w-0 p-4 xl:col-span-6"
        >
          <SectionHeader
            id="evidence-heading"
            kicker="VISUAL EVIDENCE"
            title="RGB and Grad-CAM viewer"
            description="Left: RGB patch. Right: activation overlay. Static sample overlays are precomputed. Fallback overlays are labelled and do not explain the uploaded image."
            action={
              <StatusBadge tone={viewerBadgeTone}>{viewerBadgeText}</StatusBadge>
            }
          />

          {viewerNotice && (
            <div
              role="status"
              className={`mt-3 flex items-start justify-between gap-2 border px-3 py-2 font-mono text-[9px] leading-relaxed ${
                viewerNotice.tone === "warn"
                  ? "border-[#D4A359]/35 bg-[#D4A359]/[0.05] text-[#E0C08A]"
                  : "border-[#8FA3AD]/30 bg-[#8FA3AD]/[0.05] text-[#BCCAC4]"
              }`}
            >
              <span>{viewerNotice.text}</span>
              <button
                type="button"
                onClick={() => setViewerNotice(null)}
                aria-label="Dismiss viewer notice"
                className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {mode === "scenario" && selectedScenario && (
            <div className="mt-3 border-l-2 border-[#D4A359]/65 bg-[#D4A359]/[0.045] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#A8B2AC]">
              <span className="font-bold text-[#E0C08A]">
                DEMO PRESET · {selectedScenario.title}
              </span>{" "}
              · {selectedScenario.transition}. The viewer shows the T2 target
              sample. The comparison panel shows both independent samples.
            </div>
          )}

          <div className="mt-3">
            {samplesLoading && !baseImage ? (
              <LoadingState message="Loading sample imagery..." />
            ) : !baseImage ? (
              <EmptyState
                title="No image selected"
                message={
                  samplesError
                    ? "The static sample artifact could not be loaded. Use Retry in the sample queue, or upload a patch."
                    : "Select a sample, choose a demo scenario or upload a patch."
                }
              />
            ) : (
              <>
                <GradcamViewer
                  key={viewerKey}
                  baseImage={baseImage}
                  baseAlt={
                    mode === "sample" || mode === "scenario"
                      ? `${activeSampleForViewer?.true_class ?? "EuroSAT"} RGB tile ${activeSampleForViewer?.id ?? ""}`
                      : mode === "upload"
                        ? `Uploaded patch ${singleFile?.name ?? ""}`
                        : `Uploaded T1/T2 pair, ${viewSide.toUpperCase()} side`
                  }
                  overlayImage={overlayImage}
                  leftLabel={leftLabel}
                  rightLabel={rightLabel}
                  overlayNote={overlayNote}
                  rightUnavailableMessage={rightUnavailableMessage}
                  side={mode === "bitemporal-upload" ? viewSide : null}
                  onSideChange={
                    mode === "bitemporal-upload" ? setViewSide : undefined
                  }
                  leftMeta={leftMeta}
                />

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border border-white/[0.08] bg-[#11181c]/20 p-3 font-mono text-[9px] sm:grid-cols-4">
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      {mode === "sample" || mode === "scenario"
                        ? "Sample tile"
                        : mode === "upload"
                          ? "Uploaded file"
                          : "T1 / T2 files"}
                    </dt>
                    <dd className="mt-0.5 break-all text-[#A5B2AC]">
                      {mode === "sample" && activeSampleForViewer
                        ? activeSampleForViewer.id
                        : mode === "scenario" && selectedScenario
                          ? `${scenarioT1?.id ?? "?"} → ${scenarioT2?.id ?? "?"}`
                          : mode === "upload"
                            ? singleFile?.name ?? "—"
                            : `${pairT1?.name ?? "—"} / ${pairT2?.name ?? "—"}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Prediction
                    </dt>
                    <dd className="mt-0.5 break-words text-[#A5B2AC]">
                      {singlePrediction && mode === "upload"
                        ? singlePrediction.predicted_class
                        : bitemporalPrediction && mode === "bitemporal-upload"
                          ? bitemporalPrediction.transition_label
                          : activeSampleForViewer
                            ? activeSampleForViewer.predicted_class
                            : "Not yet run"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Confidence
                    </dt>
                    <dd className="mt-0.5 text-[#A5B2AC]">
                      {topConfidence !== null
                        ? `${(topConfidence * 100).toFixed(2)}%`
                        : "Not available"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Evidence source
                    </dt>
                    <dd className="mt-0.5 break-words text-[#A5B2AC]">
                      {mode === "sample" || mode === "scenario"
                        ? "Static sample artifact"
                        : mode === "upload"
                          ? singlePrediction
                            ? runtimeIsFallback(singlePrediction.runtime_backend)
                              ? "Demo fallback"
                              : `Live · ${singlePrediction.runtime_backend}`
                            : "No prediction yet"
                          : bitemporalPrediction
                            ? runtimeIsFallback(
                                bitemporalPrediction.runtime_backend
                              )
                              ? "Demo fallback"
                              : `Live · ${bitemporalPrediction.runtime_backend}`
                            : "No prediction yet"}
                    </dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        </section>

        <aside className="min-w-0 space-y-4 xl:col-span-3">
          <section className="portal-panel p-4">
            <SectionHeader
              kicker="CALIBRATION CONTROL"
              title="Temperature scaling"
              description="Calibrated probabilities use T = 0.5794. Raw T = 1.0000 needs raw logits."
            />
            <div
              className="mt-3 grid grid-cols-2 gap-2"
              role="group"
              aria-label="Select temperature mode"
            >
              <button
                type="button"
                onClick={() => setTemperatureMode("calibrated")}
                aria-pressed={temperatureMode === "calibrated"}
                className={`border px-2.5 py-2 text-left font-mono text-[9px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                  temperatureMode === "calibrated"
                    ? "border-[#85B294]/55 bg-[#85B294]/[0.08] text-[#A5B2AC]"
                    : "border-white/10 text-[#76857F] hover:border-white/25"
                }`}
              >
                <span className="block font-bold uppercase tracking-[0.08em]">
                  Calibrated
                </span>
                <span className="mt-0.5 block text-[8px] normal-case tracking-normal">
                  T = {calibratedTemperature.toFixed(4)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTemperatureMode("raw")}
                aria-pressed={temperatureMode === "raw"}
                className={`border px-2.5 py-2 text-left font-mono text-[9px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                  temperatureMode === "raw"
                    ? "border-[#D4A359]/55 bg-[#D4A359]/[0.08] text-[#E0C08A]"
                    : "border-white/10 text-[#76857F] hover:border-white/25"
                }`}
              >
                <span className="block font-bold uppercase tracking-[0.08em]">
                  Raw
                </span>
                <span className="mt-0.5 block text-[8px] normal-case tracking-normal">
                  T = 1.0000
                </span>
              </button>
            </div>

            {rawModeRequested && (
              <div
                role="status"
                className="mt-3 border border-[#D4A359]/35 bg-[#D4A359]/[0.05] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#E0C08A]"
              >
                Raw mode requested. The API payloads in this workspace contain
                no raw logits, so raw probabilities cannot be reconstructed.
                The bars stay at the calibrated output and no calibration gain
                is claimed.
              </div>
            )}

            <dl className="mt-3 space-y-2 border-t border-white/[0.07] pt-3 font-mono text-[10px]">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                  Selected temperature
                </dt>
                <dd className="text-right font-bold text-[#EEF2F0]">
                  {rawModeRequested
                    ? "T = 1.0000 (unavailable)"
                    : `T = ${calibratedTemperature.toFixed(4)} (calibrated)`}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                  Top predicted class
                </dt>
                <dd className="break-all text-right font-bold text-[#EEF2F0]">
                  {topClass ?? "No prediction"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                  Confidence
                </dt>
                <dd className="text-right font-bold text-[#EEF2F0]">
                  {rawModeRequested
                    ? "Not available (no raw logits)"
                    : topConfidence !== null
                      ? `${(topConfidence * 100).toFixed(2)}%`
                      : "Not available"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                  Confidence delta
                </dt>
                <dd className="text-right text-[#E0C08A]">
                  Not computable (no raw logits)
                </dd>
              </div>
            </dl>

            <p className="mt-3 border-t border-white/[0.07] pt-2.5 font-mono text-[9px] leading-relaxed text-[#76857F]">
              {metrics
                ? `Dataset test ECE ${metrics.ece_before.toFixed(4)} → ${metrics.ece_after.toFixed(4)} at T = ${metrics.temperature.toFixed(4)} (n = ${metrics.n_samples.toLocaleString("en-US")}). This is a dataset evaluation result, not recalculated from one image.`
                : samplesLoading
                  ? "Loading dataset calibration context from /api/v1/metrics..."
                  : metricsError
                    ? "Dataset calibration metrics are unavailable. No dataset ECE value is shown."
                    : "Dataset calibration metrics are unavailable."}
            </p>
          </section>

          <section className="portal-panel p-4">
            <SectionHeader
              kicker="PROBABILITY BREAKDOWN"
              title="EuroSAT class distribution"
              description={`Scope: ${probabilityScope}.`}
            />
            <div className="mt-3">
              {probabilityMap ? (
                <ProbabilityBars
                  rows={probabilityBreakdown.rows}
                  normalized={probabilityBreakdown.normalized}
                  caption={probabilityCaption}
                />
              ) : (
                <EmptyState
                  title="No probabilities yet"
                  message="Select a sample, choose a demo scenario or run an upload prediction to view class probabilities."
                />
              )}
            </div>
          </section>
        </aside>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <section
          aria-labelledby="inference-heading"
          className="portal-panel min-w-0 p-4 xl:col-span-6"
        >
          <SectionHeader
            id="inference-heading"
            kicker="INFERENCE INPUT"
            title="Satellite patch upload"
            description={`Send a single patch as "file" or a pair as "t1_file" and "t2_file" to POST /api/v1/predict. Client accepts PNG, JPG and JPEG only, with a 4 MB total limit.`}
            action={
              <StatusBadge tone={predicting ? "warn" : "muted"}>
                {predicting ? "Request in flight" : "Multipart upload"}
              </StatusBadge>
            }
          />

          <div
            className="mt-3 inline-flex border border-white/12"
            role="group"
            aria-label="Upload mode"
          >
            {(
              [
                { id: "single", label: "Single patch" },
                { id: "pair", label: "T1 + T2 pair" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchUploadKind(item.id)}
                aria-pressed={uploadKind === item.id}
                disabled={predicting}
                className={`px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] disabled:cursor-not-allowed disabled:opacity-50 ${
                  uploadKind === item.id
                    ? "bg-[#85B294]/[0.1] text-[#A5B2AC]"
                    : "text-[#76857F] hover:text-[#EEF2F0]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!predicting) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`mt-3 border border-dashed p-4 transition-colors ${
              dragActive
                ? "border-[#85B294]/65 bg-[#85B294]/[0.055]"
                : "border-white/15 bg-[#11181c]/20"
            }`}
          >
            <div className="flex flex-col items-center gap-1.5 text-center">
              <FileImage
                className="h-5 w-5 text-[#76857F]"
                aria-hidden="true"
              />
              <p className="font-mono text-[10px] font-bold text-[#A5B2AC]">
                {uploadKind === "single"
                  ? "Drag and drop one PNG/JPG patch here"
                  : "Drag and drop a T1 + T2 pair here"}
              </p>
              <p className="max-w-md font-mono text-[9px] leading-relaxed text-[#76857F]">
                {uploadKind === "single"
                  ? "Or choose a file. The request uses FormData field 'file'."
                  : "Or choose both files. The request uses FormData fields 't1_file' and 't2_file'."}{" "}
                Limit 4 MB total for the Vercel request limit.
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {uploadKind === "single" ? (
                <label
                  htmlFor="analyst-single-file"
                  className="portal-btn-secondary cursor-pointer text-[9px] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#85B294]"
                >
                  Choose patch
                  <input
                    id="analyst-single-file"
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    className="sr-only"
                    onChange={handleSingleInput}
                    disabled={predicting}
                  />
                </label>
              ) : (
                <>
                  <label
                    htmlFor="analyst-t1-file"
                    className="portal-btn-secondary cursor-pointer text-[9px] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#85B294]"
                  >
                    Choose T1 baseline
                    <input
                      id="analyst-t1-file"
                      type="file"
                      accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                      className="sr-only"
                      onChange={handlePairInput("t1")}
                      disabled={predicting}
                    />
                  </label>
                  <label
                    htmlFor="analyst-t2-file"
                    className="portal-btn-secondary cursor-pointer text-[9px] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#85B294]"
                  >
                    Choose T2 target
                    <input
                      id="analyst-t2-file"
                      type="file"
                      accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                      className="sr-only"
                      onChange={handlePairInput("t2")}
                      disabled={predicting}
                    />
                  </label>
                </>
              )}
            </div>

            {(singleFile || pairT1 || pairT2) && (
              <ul className="mt-3 space-y-1.5">
                {singleFile && (
                  <li className="flex items-center justify-between gap-2 border border-white/[0.08] bg-[#11181c]/30 px-2.5 py-2 font-mono text-[9px] text-[#A5B2AC]">
                    <span className="flex min-w-0 items-center gap-2">
                      {singlePreview && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={singlePreview}
                          alt=""
                          aria-hidden="true"
                          className="h-8 w-8 shrink-0 border border-white/10 object-cover"
                        />
                      )}
                      <span className="min-w-0 break-all">
                        {singleFile.name} · {fileSizeLabel(singleFile.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={clearSingleFile}
                      disabled={predicting}
                      aria-label={`Remove ${singleFile.name}`}
                      className="shrink-0 border border-white/10 p-1 text-[#76857F] hover:border-[#D46A4C]/50 hover:text-[#E39A84] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                )}
                {pairT1 && (
                  <li className="flex items-center justify-between gap-2 border border-white/[0.08] bg-[#11181c]/30 px-2.5 py-2 font-mono text-[9px] text-[#A5B2AC]">
                    <span className="flex min-w-0 items-center gap-2">
                      {t1Preview && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={t1Preview}
                          alt=""
                          aria-hidden="true"
                          className="h-8 w-8 shrink-0 border border-white/10 object-cover"
                        />
                      )}
                      <span className="min-w-0 break-all">
                        T1 · {pairT1.name} · {fileSizeLabel(pairT1.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => clearPairSlot("t1")}
                      disabled={predicting}
                      aria-label={`Remove T1 file ${pairT1.name}`}
                      className="shrink-0 border border-white/10 p-1 text-[#76857F] hover:border-[#D46A4C]/50 hover:text-[#E39A84] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                )}
                {pairT2 && (
                  <li className="flex items-center justify-between gap-2 border border-white/[0.08] bg-[#11181c]/30 px-2.5 py-2 font-mono text-[9px] text-[#A5B2AC]">
                    <span className="flex min-w-0 items-center gap-2">
                      {t2Preview && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={t2Preview}
                          alt=""
                          aria-hidden="true"
                          className="h-8 w-8 shrink-0 border border-white/10 object-cover"
                        />
                      )}
                      <span className="min-w-0 break-all">
                        T2 · {pairT2.name} · {fileSizeLabel(pairT2.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => clearPairSlot("t2")}
                      disabled={predicting}
                      aria-label={`Remove T2 file ${pairT2.name}`}
                      className="shrink-0 border border-white/10 p-1 text-[#76857F] hover:border-[#D46A4C]/50 hover:text-[#E39A84] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>

          {uploadError && (
            <div
              role="alert"
              className="mt-3 border border-[#D46A4C]/40 bg-[#D46A4C]/[0.07] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#EBB8A8]"
            >
              {uploadError}
            </div>
          )}

          {predicting && (
            <div
              role="status"
              className="mt-3 border border-[#8FA3AD]/30 bg-[#8FA3AD]/[0.05] px-3 py-2.5 font-mono text-[9px] text-[#BCCAC4]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold uppercase tracking-[0.1em]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 animate-spin rounded-full border border-[#8FA3AD]/30 border-t-[#8FA3AD] motion-reduce:animate-none"
                  />
                  Uploading and waiting for inference...
                </span>
                <button
                  type="button"
                  onClick={cancelPrediction}
                  className="border border-white/15 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.08em] text-[#A5B2AC] hover:border-[#D46A4C]/50 hover:text-[#E39A84] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  Cancel request
                </button>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden bg-white/10">
                <div className="h-full w-1/3 animate-pulse bg-[#8FA3AD] motion-reduce:animate-none" />
              </div>
              <p className="mt-2 text-[8px] leading-relaxed text-[#76857F]">
                Fetch does not expose upload progress events. The request stays
                in flight until the API response, cancellation or timeout
                arrives.
              </p>
            </div>
          )}

          {uploadNotice && (
            <p
              role="status"
              className="mt-3 border border-white/[0.08] bg-[#11181c]/25 px-3 py-2 font-mono text-[9px] leading-relaxed text-[#C2D5C9]"
            >
              {uploadNotice}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePredict()}
              disabled={!canPredict || predicting}
              className="portal-btn-primary text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
            >
              <Upload className="h-3.5 w-3.5" />
              {predicting
                ? "Running prediction..."
                : uploadKind === "single"
                  ? "Run patch prediction"
                  : "Run T1/T2 prediction"}
            </button>
            {!canPredict && (
              <span className="font-mono text-[8px] text-[#76857F]">
                {uploadKind === "single"
                  ? "Choose a PNG/JPG patch to enable prediction."
                  : "Choose both T1 and T2 to enable prediction."}
              </span>
            )}
          </div>

          {mode === "upload" && singlePrediction && (
            <div className="mt-4 border-t border-white/[0.08] pt-3">
              {singleFallback ? (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 border border-[#D4A359]/45 bg-[#D4A359]/[0.07] p-3 font-mono text-[10px] leading-relaxed text-[#EAD3AE]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4A359]" />
                  <div>
                    <p className="font-bold uppercase tracking-[0.08em]">
                      Demo fallback distribution — not model inference
                    </p>
                    <p className="mt-1">
                      The API returned runtime_backend &quot;
                      {singlePrediction.runtime_backend}&quot;. No FastAPI
                      backend is configured, so the route produced a placeholder
                      distribution from file bytes. Verdict dispatch is disabled
                      for this result. Set NEXT_PUBLIC_API_URL to use the real
                      ONNX/PyTorch backend.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <StatusBadge tone="live" dot>
                    Live inference · {singlePrediction.runtime_backend}
                  </StatusBadge>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 font-mono text-[10px] sm:grid-cols-4">
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Predicted class
                  </dt>
                  <dd className="mt-0.5 break-words font-bold text-[#EEF2F0]">
                    {singlePrediction.predicted_class}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Calibrated confidence
                  </dt>
                  <dd className="mt-0.5 font-bold text-[#EEF2F0]">
                    {formatPercent(singlePrediction.calibrated_confidence)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    P(Forest)
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {formatPercent(singlePrediction.forest_probability)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    P(Anthropogenic)
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {formatPercent(singlePrediction.anthropogenic_probability)}
                  </dd>
                </div>
              </dl>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {singlePrediction.top3.map((item) => (
                  <span
                    key={item.class_name}
                    className="border border-white/10 bg-[#11181c]/25 px-2 py-1 font-mono text-[8px] text-[#A5B2AC]"
                  >
                    {item.class_name}{" "}
                    <span className="font-bold text-[#EEF2F0]">
                      {(item.probability * 100).toFixed(2)}%
                    </span>
                  </span>
                ))}
              </div>
              <p className="mt-2 font-mono text-[8px] leading-relaxed text-[#76857F]">
                Temperature {singlePrediction.temperature.toFixed(4)} · backend{" "}
                {singlePrediction.runtime_backend}
                {singlePrediction.is_demo_fallback ? " · demo fallback flag set" : ""}
              </p>
            </div>
          )}

          {mode === "bitemporal-upload" && bitemporalPrediction && (
            <div className="mt-4 border-t border-white/[0.08] pt-3">
              {bitemporalFallback ? (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 border border-[#D4A359]/45 bg-[#D4A359]/[0.07] p-3 font-mono text-[10px] leading-relaxed text-[#EAD3AE]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4A359]" />
                  <div>
                    <p className="font-bold uppercase tracking-[0.08em]">
                      Demo fallback distribution — not model inference
                    </p>
                    <p className="mt-1">
                      The API returned runtime_backend &quot;
                      {bitemporalPrediction.runtime_backend}&quot;. The
                      transition flag and scores below are placeholder output,
                      not model evidence. Verdict dispatch is disabled. Set
                      NEXT_PUBLIC_API_URL for the real backend.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <StatusBadge tone="live" dot>
                    Live inference · {bitemporalPrediction.runtime_backend}
                  </StatusBadge>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 font-mono text-[10px] sm:grid-cols-3">
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Transition
                  </dt>
                  <dd className="mt-0.5 break-words font-bold text-[#EEF2F0]">
                    {bitemporalPrediction.transition_label}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    {bitemporalFallback ? "Fallback flag" : "Deforestation flag"}
                  </dt>
                  <dd className="mt-0.5 break-words font-bold text-[#EEF2F0]">
                    {bitemporalFallback
                      ? bitemporalPrediction.deforestation_detected
                        ? "Flagged (demo only)"
                        : "Not flagged (demo only)"
                      : bitemporalPrediction.deforestation_detected
                        ? "DETECTED"
                        : "NOT DETECTED"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Change score
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {bitemporalPrediction.deforestation_change_score.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Forest probability delta
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {bitemporalPrediction.forest_prob_delta >= 0 ? "+" : ""}
                    {bitemporalPrediction.forest_prob_delta.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Confidence delta
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {bitemporalPrediction.confidence_delta >= 0 ? "+" : ""}
                    {bitemporalPrediction.confidence_delta.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    Spectral L1 delta
                  </dt>
                  <dd className="mt-0.5 text-[#A5B2AC]">
                    {bitemporalPrediction.spectral_l1_delta.toFixed(4)}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 font-mono text-[8px] leading-relaxed text-[#76857F]">
                Category {bitemporalPrediction.change_category} · temperature{" "}
                {bitemporalPrediction.temperature.toFixed(4)} · backend{" "}
                {bitemporalPrediction.runtime_backend}
              </p>
            </div>
          )}
        </section>

        <section
          aria-labelledby="bitemporal-heading"
          className="portal-panel min-w-0 p-4 xl:col-span-6"
        >
          <SectionHeader
            id="bitemporal-heading"
            kicker="BI-TEMPORAL COMPARISON"
            title="T1 baseline vs T2 target"
            description="Shown for a demo scenario or a T1/T2 upload result. NDVI and Hansen lossyear appear only when the source supplies them."
            action={
              bitemporalView ? (
                <StatusBadge tone={bitemporalView.badgeTone}>
                  {bitemporalView.badgeText}
                </StatusBadge>
              ) : (
                <StatusBadge tone="muted">No pair selected</StatusBadge>
              )
            }
          />
          <div className="mt-3">
            <BitemporalPanel
              view={bitemporalView}
              emptyMessage={bitemporalEmptyMessage}
            />
          </div>
        </section>
      </div>

      <section
        aria-labelledby="verdict-heading"
        className="portal-panel min-w-0 p-4"
      >
        <SectionHeader
          id="verdict-heading"
          kicker="ANALYST VERDICT"
          title="Review and dispatch"
          description="Attach a Q1–Q3 analyst verdict, notes and an optional field officer. Confirmed verdicts become browser-local alerts and appear immediately in Forest Command and Field Verification."
          action={
            <StatusBadge tone={existingAlert ? "ok" : "demo"}>
              {existingAlert ? "Already dispatched" : "Local demo state"}
            </StatusBadge>
          }
        />

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            {evidence ? (
              <div className="h-full border border-white/[0.08] bg-[#11181c]/20 p-3">
                <p className="telemetry-kicker mb-2 text-[#76857F]">
                  SELECTED EVIDENCE
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 font-mono text-[10px]">
                  <div className="col-span-2">
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Tile / evidence key
                    </dt>
                    <dd className="mt-0.5 break-all text-[#A5B2AC]">
                      {evidence.tileId}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Source
                    </dt>
                    <dd className="mt-0.5 break-words text-[#A5B2AC]">
                      {evidence.sourceLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      T1 class
                    </dt>
                    <dd className="mt-0.5 break-words text-[#EEF2F0]">
                      {evidence.t1Class}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      T2 class
                    </dt>
                    <dd className="mt-0.5 break-words text-[#EEF2F0]">
                      {evidence.t2Class}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Confidence
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {evidence.confidence !== null
                        ? `${(evidence.confidence * 100).toFixed(2)}%`
                        : "Not available"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      NDVI delta
                    </dt>
                    <dd className="mt-0.5 text-[#E0C08A]">Not supplied</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Hansen GFC status
                    </dt>
                    <dd className="mt-0.5 break-words text-[#E0C08A]">
                      {evidence.hansenStatus}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                      Stable alert ID
                    </dt>
                    <dd className="mt-0.5 break-all text-[#A5B2AC]">
                      {prospectiveAlertId ??
                        "Select a verdict below to preview the stable ID."}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <EmptyState
                title="Verdict locked"
                message={
                  evidenceBlockReason ??
                  "Load sample or prediction evidence to enable a verdict."
                }
              />
            )}
          </div>

          <div className="min-w-0">
            {evidence ? (
              <div className="space-y-3">
                <fieldset>
                  <legend className="portal-label">Analyst verdict</legend>
                  <div className="space-y-1.5">
                    {ANALYST_VERDICTS.map((option) => {
                      const active = verdict === option.code;
                      return (
                        <label
                          key={option.code}
                          className={`flex cursor-pointer items-start gap-2 border p-2.5 transition-colors ${
                            active ? "bg-white/[0.05]" : "bg-[#11181c]/20 hover:border-white/25"
                          }`}
                          style={{
                            borderColor: active ? option.color : "rgba(255,255,255,0.08)",
                          }}
                        >
                          <input
                            type="radio"
                            name="analyst-verdict"
                            value={option.code}
                            checked={active}
                            onChange={() => {
                              setVerdict(option.code);
                              setDispatchError(null);
                            }}
                            className="mt-0.5 accent-[#85B294]"
                          />
                          <span className="min-w-0">
                            <span
                              className="block font-mono text-[10px] font-bold"
                              style={{ color: option.color }}
                            >
                              {option.title}
                            </span>
                            <span className="mt-0.5 block font-mono text-[9px] leading-relaxed text-[#76857F]">
                              {option.description}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="analyst-notes" className="portal-label">
                    Technical notes (optional)
                  </label>
                  <textarea
                    id="analyst-notes"
                    value={verdictNotes}
                    onChange={(event) => setVerdictNotes(event.target.value)}
                    maxLength={600}
                    rows={3}
                    className="portal-field resize-y"
                    placeholder="Evidence, uncertainty, tile context or follow-up request..."
                  />
                </div>

                <div>
                  <label htmlFor="analyst-officer" className="portal-label">
                    Assign field officer (optional)
                  </label>
                  <select
                    id="analyst-officer"
                    value={verdictOfficer}
                    onChange={(event) => setVerdictOfficer(event.target.value)}
                    className="portal-field"
                  >
                    {OFFICER_OPTIONS.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                {existingAlert && (
                  <div
                    role="status"
                    className="border border-[#85B294]/35 bg-[#85B294]/[0.05] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#C9DDD1]"
                  >
                    This verdict is already dispatched as{" "}
                    <span className="break-all font-bold">
                      {existingAlert.id}
                    </span>{" "}
                    ({existingAlert.status}). Duplicate dispatch is blocked.
                    Choose another verdict or inspect it in Forest Command or
                    Field Verification.
                  </div>
                )}

                <button
                  type="button"
                  onClick={openReview}
                  disabled={!verdict || Boolean(existingAlert)}
                  className="portal-btn-primary w-full text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Review verdict &amp; dispatch
                </button>
                <p className="font-mono text-[8px] leading-relaxed text-[#76857F]">
                  Dispatch creates a browser-local alert only. It is not a
                  server record and does not create a real field assignment.
                </p>
              </div>
            ) : (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 border border-dashed border-white/12 bg-[#11181c]/20 p-5 text-center">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#76857F]">
                  Verdict form unavailable
                </p>
                <p className="max-w-sm font-mono text-[9px] leading-relaxed text-[#76857F]">
                  {evidenceBlockReason ??
                    "Load evidence to choose a verdict and dispatch it."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <Modal
        open={pendingDispatch !== null}
        onClose={closeReview}
        title="Confirm analyst verdict and dispatch"
        kicker="ANALYST LAB // VERDICT DISPATCH"
        size="lg"
        footer={
          pendingDispatch ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[8px] leading-relaxed text-[#76857F]">
                Shared browser state only. Duplicate IDs are blocked.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={closeReview}
                  className="portal-btn-secondary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmVerdictDispatch}
                  className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  Confirm dispatch
                  <Send className="h-3 w-3" />
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {pendingDispatch && (
          <div className="space-y-3">
            <div className="border border-white/[0.08] bg-[#11181c]/25 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-[11px] font-bold text-[#EEF2F0]">
                  {pendingDispatch.alertId}
                </span>
                <StatusBadge
                  tone="warn"
                  className="border-opacity-70"
                >
                  New alert
                </StatusBadge>
                <StatusBadge tone="demo">Browser-local demo state</StatusBadge>
              </div>
              <p className="mt-2 font-mono text-[10px] leading-relaxed text-[#C2D5C9]">
                {pendingDispatch.evidence.t1Class} →{" "}
                {pendingDispatch.evidence.t2Class} ·{" "}
                {
                  QUADRANT_META[pendingDispatch.verdict].label
                }{" "}
                · {pendingDispatch.evidence.sourceLabel}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[10px] sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Evidence / tile key
                </dt>
                <dd className="mt-0.5 break-all text-[#EEF2F0]">
                  {pendingDispatch.evidence.tileId}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Verdict
                </dt>
                <dd className="mt-0.5 text-[#EEF2F0]">
                  {pendingDispatch.verdict} ·{" "}
                  {QUADRANT_META[pendingDispatch.verdict].shortLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Confidence
                </dt>
                <dd className="mt-0.5 text-[#EEF2F0]">
                  {pendingDispatch.evidence.confidence !== null
                    ? `${(pendingDispatch.evidence.confidence * 100).toFixed(2)}%`
                    : "Not available"}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Assigned officer
                </dt>
                <dd className="mt-0.5 text-[#EEF2F0]">
                  {pendingDispatch.officer}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  NDVI delta
                </dt>
                <dd className="mt-0.5 text-[#E0C08A]">Not supplied</dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Hansen GFC status
                </dt>
                <dd className="mt-0.5 break-words text-[#E0C08A]">
                  {pendingDispatch.evidence.hansenStatus}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Coordinates
                </dt>
                <dd className="mt-0.5 text-[#E0C08A]">
                  Not supplied by Analyst Lab
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Technical notes
                </dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-[#C2D5C9]">
                  {pendingDispatch.notes || "No technical notes."}
                </dd>
              </div>
            </dl>

            {dispatchError && (
              <div
                role="alert"
                className="border border-[#D46A4C]/40 bg-[#D46A4C]/[0.07] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#EBB8A8]"
              >
                {dispatchError}
              </div>
            )}
          </div>
        )}
      </Modal>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-md items-start gap-2 border border-[#85B294]/45 bg-[#1A2429]/95 px-4 py-3 font-mono text-[10px] text-[#C9DDD1] shadow-[0_16px_40px_rgba(0,0,0,0.5)] sm:left-auto sm:right-5 sm:mx-0"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#85B294]" />
          <span className="flex-1">{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss confirmation"
            className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
