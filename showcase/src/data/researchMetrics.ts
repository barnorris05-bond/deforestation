export type QuadrantId = "Q1" | "Q2" | "Q3" | "Q4";
export type QuadrantFilter = "ALL" | QuadrantId;

export interface EuroSATClassMetric {
  label: number;
  className: string;
  precision: number;
  recall: number;
  f1: number;
  iou: number;
  support: number;
  category: "Baseline Canopy" | "Natural" | "Anthropogenic" | "Water";
  spectralGroup: "emerald" | "amber" | "crimson" | "cyan";
}

export interface GapQuadrantInfo {
  id: QuadrantId;
  shortLabel: string;
  label: string;
  dlLabel: string;
  gfwLabel: string;
  color: string;
  description: string;
  scientificNote: string;
}

export const RESEARCH_METRICS = {
  repositoryUrl: "https://github.com/barnorris05-bond/deforestation",
  aoi: {
    region: "Rondônia, Brazil",
    crs: "EPSG:32720",
    t1Year: 2017,
    t2Year: 2024,
    sensor: "Copernicus Sentinel-2 MSI",
    benchmark: "UMD / Hansen GFC v1.12 lossyear",
  },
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
      {
        label: 9,
        className: "SeaLake",
        precision: 0.9933,
        recall: 0.9933,
        f1: 0.9933,
        iou: 0.9868,
        support: 300,
        category: "Water",
        spectralGroup: "cyan",
      },
      {
        label: 7,
        className: "Residential",
        precision: 0.9803,
        recall: 0.9967,
        f1: 0.9884,
        iou: 0.9771,
        support: 300,
        category: "Anthropogenic",
        spectralGroup: "crimson",
      },
      {
        label: 1,
        className: "Forest",
        precision: 0.9834,
        recall: 0.99,
        f1: 0.9867,
        iou: 0.9738,
        support: 300,
        category: "Baseline Canopy",
        spectralGroup: "emerald",
      },
      {
        label: 8,
        className: "River",
        precision: 0.9802,
        recall: 0.992,
        f1: 0.9861,
        iou: 0.9725,
        support: 250,
        category: "Water",
        spectralGroup: "cyan",
      },
      {
        label: 4,
        className: "Industrial",
        precision: 0.9919,
        recall: 0.976,
        f1: 0.9839,
        iou: 0.9683,
        support: 250,
        category: "Anthropogenic",
        spectralGroup: "crimson",
      },
      {
        label: 3,
        className: "Highway",
        precision: 0.9878,
        recall: 0.972,
        f1: 0.9798,
        iou: 0.9605,
        support: 250,
        category: "Anthropogenic",
        spectralGroup: "crimson",
      },
      {
        label: 2,
        className: "HerbaceousVegetation",
        precision: 0.9578,
        recall: 0.9833,
        f1: 0.9704,
        iou: 0.9425,
        support: 300,
        category: "Natural",
        spectralGroup: "emerald",
      },
      {
        label: 6,
        className: "PermanentCrop",
        precision: 0.9522,
        recall: 0.956,
        f1: 0.9541,
        iou: 0.9122,
        support: 250,
        category: "Anthropogenic",
        spectralGroup: "amber",
      },
      {
        label: 0,
        className: "AnnualCrop",
        precision: 0.9532,
        recall: 0.95,
        f1: 0.9516,
        iou: 0.9076,
        support: 300,
        category: "Anthropogenic",
        spectralGroup: "amber",
      },
      {
        label: 5,
        className: "Pasture",
        precision: 0.9737,
        recall: 0.925,
        f1: 0.9487,
        iou: 0.9024,
        support: 200,
        category: "Anthropogenic",
        spectralGroup: "amber",
      },
    ] as EuroSATClassMetric[],
  },
  gapTaxonomy: [
    {
      id: "Q1",
      shortLabel: "CONFIRMED LOSS",
      label: "Confirmed Loss Agreement",
      dlLabel: "1 (Loss)",
      gfwLabel: "1 (Loss)",
      color: "#F43F5E",
      description:
        "Large-scale canopy clearing confirmed by both scene-level ResNet50 transitions and 30m Hansen/GFW lossyear, enriched with proximate driver attribution (Pasture vs. AnnualCrop vs. Highway).",
      scientificNote:
        "DL transition Forest(T1) -> Anthropogenic(T2) corroborated by Hansen lossyear >= 2018 pixel density.",
    },
    {
      id: "Q2",
      shortLabel: "OMISSION GAP",
      label: "Model Omission Gap (GFW-Only)",
      dlLabel: "0 (Intact)",
      gfwLabel: "1 (Loss)",
      color: "#FB7185",
      description:
        "Sub-patch selective logging (<25% of 40.96 ha tile cleared) or under-canopy fire degradation where macro-scale crown texture remains dominant at 640m resolution.",
      scientificNote:
        "Highlights the scale-gap between 30m pixel change flags and 64x64 scene-level texture classification.",
    },
    {
      id: "Q3",
      shortLabel: "EARLY COMMISSION",
      label: "DL Early-Detection Commission Gap",
      dlLabel: "1 (Loss)",
      gfwLabel: "0 (No Loss)",
      color: "#F59E0B",
      description:
        "Narrow 'fishbone' logging roads, smallholder clearings missed by coarse 30m Landsat annual composites, or transitional secondary scrubland.",
      scientificNote:
        "Captures structural canopy fragmentation at 10m Sentinel-2 GSD prior to GFW annual threshold confirmation.",
    },
    {
      id: "Q4",
      shortLabel: "INTACT CANOPY",
      label: "Intact Canopy / Non-Forest",
      dlLabel: "0 (No Loss)",
      gfwLabel: "0 (No Loss)",
      color: "#10B981",
      description:
        "Undisturbed primary tropical forest, permanent riparian corridors, or agricultural plots cleared prior to T1 baseline.",
      scientificNote:
        "Baseline persistence state anchored by calibrated Forest F1 = 0.9867 (p_cal >= 0.99 at T = 0.5794).",
    },
  ] as GapQuadrantInfo[],
  spatialDiagnostics: {
    mcnemarFormula: "χ² = (|b − c| − 1)² / (b + c),  df = 1",
    mcnemarDescription:
      "Continuity-corrected paired nominal test evaluating discordant spatial agreement between Q2 (GFW-only omission) and Q3 (ResNet50-only commission) across aligned 640m tiles.",
    moransIFormula:
      "I = (N / S₀) · [Σᵢ Σⱼ wᵢⱼ(zᵢ − z̄)(zⱼ − z̄)] / Σᵢ(zᵢ − z̄)²",
    moransIDescription:
      "Queen-contiguity spatial autocorrelation test (999 conditional permutations) verifying whether omission/commission discrepancies cluster along active frontier roads or distribute randomly.",
    sampleSummary: {
      tilesEvaluated: 225,
      tileAreaHa: 40.96,
      agreementRate: 0.9867,
      mcnemarChi2: 1.3333,
      mcnemarPValue: 0.2482,
      moransI: -0.0127,
      moransIPValue: 0.484,
    },
  },
  verification: {
    fastTestsPassed: 171,
    slowTestsPassed: 3,
    totalTestsPassed: 174,
    auditChecksPassed: "43/43",
    peakRamGB: 1.5,
  },
} as const;
