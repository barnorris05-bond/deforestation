# Comprehensive End-to-End Machine Learning & Geospatial Remote Sensing Research Methodology: Multi-Temporal Deforestation Detection and Gap Analysis Using Deep Transfer Learning (ResNet50) on Sentinel-2 Imagery

---

## Document Metadata & Architecture Overview

* **Project Title:** Automated Multi-Temporal Land Cover Classification and Deforestation Gap Analysis Using Deep Convolutional Residual Networks (ResNet50) and Sentinel-2 Multispectral Imagery
* **Primary Dataset:** EuroSAT (27,000 Sentinel-2 Satellite Image Patches across 10 Land Use/Land Cover Classes)
* **Target Deployment Data:** Multi-Temporal Sentinel-2 Level-2A (Surface Reflectance) & Level-1C (Top-of-Atmosphere) Imagery via Google Earth Engine (GEE) / Copernicus Data Space Ecosystem
* **Core Deep Learning Architecture:** ResNet50 (50-layer Deep Residual Network) via Two-Phase Transfer Learning (Feature Extraction + Differential Learning Rate Fine-Tuning)
* **Downstream Geospatial Task:** Bi-Temporal Post-Classification Change Detection (PCCD) & Quantitative Spatial Gap Analysis against Hansen Global Forest Change (UMD/GLAD) & Global Forest Watch (GFW) Datasets
* **Agentic Engineering & Execution Harness:** Everything Claude Code (`affaan-m/everything-claude-code` / ECC) — Multi-Agent AI Engineering Operating System
* **Target Deliverable:** Peer-Reviewed Scientific Manuscript (Suitable for IEEE GRSL, Remote Sensing of Environment, or High School/Undergraduate Research Venues such as Regeneron STS, ISEF, JSHS, or arXiv)

---

## Table of Contents

 1. [Executive Summary & Scientific Problem Formulation](#1-executive-summary--scientific-problem-formulation)
 2. [Theoretical Foundations of Remote Sensing & Multispectral Physics](#2-theoretical-foundations-of-remote-sensing--multispectral-physics)
 3. [Deep Exploratory Data Analysis (EDA) & Mathematical Characterization of EuroSAT](#3-deep-exploratory-data-analysis-eda--mathematical-characterization-of-eurosat)
 4. [Computational Environment Setup, Reproducibility & Hardware Optimization](#4-computational-environment-setup-reproducibility--hardware-optimization)
 5. [Data Ingestion, Stratified Partitioning & Advanced Augmentation Pipelines](#5-data-ingestion-stratified-partitioning--advanced-augmentation-pipelines)
 6. [Mathematical & Architectural Anatomy of ResNet50](#6-mathematical--architectural-anatomy-of-resnet50)
 7. [Transfer Learning Strategy, Loss Functions, Optimizers & Learning Rate Schedules](#7-transfer-learning-strategy-loss-functions-optimizers--learning-rate-schedules)
 8. [Comprehensive Training Loop Engineering & Telemetry Logging](#8-comprehensive-training-loop-engineering--telemetry-logging)
 9. [Rigorous Model Evaluation, Calibration, Error Analysis & Explainable AI (Grad-CAM)](#9-rigorous-model-evaluation-calibration-error-analysis--explainable-ai-grad-cam)
10. [Geospatial Engineering: Acquiring Multi-Temporal Satellite Imagery (2015–2026)](#10-geospatial-engineering-acquiring-multi-temporal-satellite-imagery-20152026)
11. [Spatial Tiling, Sliding Window Inference & Transition Matrix Computation](#11-spatial-tiling-sliding-window-inference--transition-matrix-computation)
12. [Official Benchmark Integration & Quantitative Gap Analysis Methodology](#12-official-benchmark-integration--quantitative-gap-analysis-methodology)
13. [Statistical Hypothesis Testing & Uncertainty Quantification](#13-statistical-hypothesis-testing--uncertainty-quantification)
14. [End-to-End Production-Grade Python Implementation](#14-end-to-end-production-grade-python-implementation)
15. [Scientific Manuscript Structure, LaTeX Templates & Publication Strategy](#15-scientific-manuscript-structure-latex-templates--publication-strategy)
16. [Comprehensive Troubleshooting, Edge Cases & Methodological Limitations](#16-comprehensive-troubleshooting-edge-cases--methodological-limitations)
17. [AI-Accelerated Engineering Workflow Using Everything Claude Code (ECC)](#17-ai-accelerated-engineering-workflow-using-everything-claude-code-ecc)

---

## 1. Executive Summary & Scientific Problem Formulation

### 1.1 The Core Research Premise

Tropical and subtropical deforestation represents one of the primary anthropogenic drivers of global biodiversity loss, hydrological cycle disruption, and net terrestrial carbon emissions. While global monitoring platforms—most notably **Global Forest Watch (GFW)** and the **University of Maryland (UMD) Global Land Analysis and Discovery (GLAD)** laboratory—provide annual tree cover loss products derived primarily from Landsat ($30\text{ m}$ spatial resolution) and Sentinel-2 ($10\text{ m}$ spatial resolution) imagery, significant spatial and semantic discrepancies persist at localized scales. Specifically:

1. **Semantic Ambiguity in Pixel-Based Thresholding:** Traditional operational products often define "forest" via static canopy cover percentage thresholds (e.g., $>30\%$ tree canopy height $>5\text{ m}$) and detect loss purely via spectral anomaly or Normalized Difference Vegetation Index (NDVI) drop. Consequently, pixel-based algorithms frequently conflate **rotational agroforestry harvesting**, **commercial plantation clearing** (e.g., oil palm or pulpwood), **natural windthrow/fire**, and **permanent conversion to pasture or annual cropland**.
2. **Spatial Context Blindness:** Pixel-wise decision trees or random forests operate on single-pixel spectral vectors $\mathbf{x}_{i,j} \in \mathbb{R}^B$ (where $B$ is the number of spectral bands), ignoring the rich spatial texture, geometric field boundaries, road networks, and landscape fragmentation patterns surrounding a $640\text{ m} \times 640\text{ m}$ neighborhood.
3. **Cloud Persistence & Temporal Latency:** Equatorial regions such as the Amazon Basin (e.g., Rondônia, Pará) and insular Southeast Asia (e.g., Kalimantan, Sumatra) experience persistent convective cloud cover, creating temporal gaps in official annual composites.

### 1.2 Research Hypothesis & Objectives

This research project bridges computer vision and quantitative remote sensing by formulating deforestation detection as a **patch-level semantic scene classification and bi-temporal transition problem**:

* **Hypothesis 1 ($H_1$ - Scene-Level Discriminability):** A deep residual convolutional neural network (ResNet50), initialized with hierarchical spatial filter weights from ImageNet-1K and fine-tuned via differential learning rates on the 27,000-image EuroSAT dataset, can achieve $>96\%$ overall classification accuracy and $>0.95$ macro-averaged $F_1$-score across 10 distinct land-use/land-cover (LULC) classes, capturing spatial-textural signatures invisible to pixel-level classifiers.
* **Hypothesis 2 ($H_2$ - Semantic Transition Attribution):** By applying the trained classifier across co-registered bi-temporal Sentinel-2 image grids ($T_1$ and $T_2$) over active deforestation fronts, land cover transitions from `Forest` at $T_1$ to anthropogenic classes (`AnnualCrop`, `Pasture`, `PermanentCrop`, `Highway`, `Residential`, `Industrial`) at $T_2$ provide direct **proximate driver attribution** (e.g., agricultural expansion vs. infrastructure encroachment) rather than binary tree-cover loss.
* **Hypothesis 3 ($H_3$ - Systematic Spatial Gap Structure):** Cross-referencing our patch-based deep learning deforestation detections against official GFW/Hansen tree-cover loss rasters will reveal statistically significant, non-random spatial disagreement clusters (Type I false positives and Type II false negatives), particularly along fragmented forest edges, smallholder agricultural mosaics, and selective logging corridors.

---

## 2. Theoretical Foundations of Remote Sensing & Multispectral Physics

### 2.1 Electromagnetic Radiation & Surface Reflectance

Satellite optical sensors measure upwelling solar electromagnetic radiation reflected by the Earth's surface and scattered by the atmosphere. Let $L_\lambda(\theta_v, \phi_v)$ denote the at-sensor spectral radiance ($\text{W}\cdot\text{m}^{-2}\cdot\text{sr}^{-1}\cdot\mu\text{m}^{-1}$) at wavelength $\lambda$, viewing zenith angle $\theta_v$, and viewing azimuth angle $\phi_v$.

The **Top-of-Atmosphere (TOA) Reflectance** $\rho_{\text{TOA}}(\lambda)$ (provided in Sentinel-2 Level-1C products, from which EuroSAT was constructed) is normalized for solar irradiance and Earth-Sun distance:

$$
\rho_{\text{TOA}}(\lambda) = \frac{\pi \cdot L_\lambda \cdot d^2}{\text{ESUN}_\lambda \cdot \cos(\theta_s)}
$$

where:

* $d$ is the Earth-Sun distance in astronomical units ($\text{AU}$) at the acquisition timestamp,
* $\text{ESUN}_\lambda$ is the mean solar exo-atmospheric spectral irradiance in band $\lambda$,
* $\theta_s$ is the solar zenith angle ($\theta_s = 90^\circ - \text{solar elevation}$).

For multi-temporal comparison between two distinct dates $T_1$ and $T_2$, atmospheric scattering (Rayleigh molecular scattering in blue wavelengths and Mie aerosol scattering) and water vapor absorption introduce radiometric drift. **Bottom-of-Atmosphere (BOA) Surface Reflectance** $\rho_{\text{BOA}}(\lambda)$ (provided in Sentinel-2 Level-2A products via the `Sen2Cor` radiative transfer processor) removes atmospheric path radiance $L_p(\lambda)$ and corrects for atmospheric transmittance $T_\downarrow(\lambda)$ and $T_\uparrow(\lambda)$:

$$
\rho_{\text{BOA}}(\lambda) = \frac{\pi \cdot \left(L_\lambda - L_p(\lambda)\right) \cdot d^2}{T_\uparrow(\lambda) \cdot \left(\text{ESUN}_\lambda \cdot \cos(\theta_s) \cdot T_\downarrow(\lambda) + E_{\text{diff}}(\lambda)\right)}
$$

where $E_{\text{diff}}(\lambda)$ represents diffuse downward sky irradiance.

> **Critical Methodological Note on Radiometric Alignment:** Because EuroSAT RGB JPEGs were generated from Sentinel-2 Level-1C TOA imagery using fixed percentile/contrast stretching, applying the model to Level-2A BOA imagery requires careful radiometric percentile matching (2nd to 98th percentile stretching per band) to prevent covariate shift between training and deployment domains.

### 2.2 Sentinel-2 Multispectral Instrument (MSI) Specifications

The European Space Agency (ESA) Copernicus Sentinel-2 constellation (Sentinel-2A launched June 2015, Sentinel-2B launched March 2017, Sentinel-2C launched September 2024) carries the Multispectral Instrument (MSI), acquiring 13 spectral bands across the Visible (VIS), Near-Infrared (NIR), and Short-Wave Infrared (SWIR) electromagnetic spectrum with a 5-day revisit time at the equator:

| Band ID | Band Name | Central Wavelength ($\text{nm}$) | Bandwidth ($\text{nm}$) | Spatial Resolution ($\text{m}$) | Physical & Ecological Sensitivity |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **B01** | Coastal Aerosol | $443$ | $20$ | $60$ | Atmospheric aerosol scattering, coastal water |
| **B02** | **Blue** | $490$ | $65$ | **$10$** | Chlorophyll & carotenoid absorption, soil/vegetation contrast |
| **B03** | **Green** | $560$ | $35$ | **$10$** | Green reflectance peak of healthy foliage, water turbidity |
| **B04** | **Red** | $665$ | $30$ | **$10$** | Maximum chlorophyll-a absorption, bare soil discrimination |
| **B05** | Vegetation Red Edge 1 | $705$ | $15$ | $20$ | Chlorophyll concentration, canopy stress onset |
| **B06** | Vegetation Red Edge 2 | $740$ | $15$ | $20$ | Leaf area index (LAI), canopy structure |
| **B07** | Vegetation Red Edge 3 | $783$ | $20$ | $20$ | Canopy biomass & cellular structure transition |
| **B08** | **NIR (Broad)** | $842$ | $115$ | **$10$** | High internal leaf mesophyll scattering; water absorption |
| **B8A** | NIR (Narrow) | $865$ | $20$ | $20$ | Water vapor free NIR plateau, iron oxide discrimination |
| **B09** | Water Vapour | $945$ | $20$ | $60$ | Atmospheric water vapor column correction |
| **B10** | SWIR - Cirrus | $1375$ | $30$ | $60$ | High-altitude cirrus cloud detection |
| **B11** | SWIR 1 | $1610$ | $90$ | $20$ | Leaf water content, soil moisture, burn scar severity |
| **B12** | SWIR 2 | $2190$ | $180$ | $20$ | Lignin/cellulose dry matter, impervious urban surfaces |

### 2.3 Spectral Signatures of Deforestation vs. Intact Forest

Healthy tropical broadleaf forest exhibits:

1. **Low Visible Reflectance ($\rho_{\text{B02}}, \rho_{\text{B03}}, \rho_{\text{B04}} < 0.05$):** Strong absorption by photosynthetic pigments (chlorophyll $a$ and $b$) in blue ($450\text{ nm}$) and red ($665\text{ nm}$), coupled with volumetric canopy shadowing across multi-tiered crowns.
2. **High NIR Plateau ($\rho_{\text{B08}} \approx 0.35 - 0.55$):** Multiple internal reflections at hydrated spongy mesophyll cell walls.
3. **Low SWIR Reflectance ($\rho_{\text{B11}}, \rho_{\text{B12}} < 0.15$):** Strong liquid water absorption bands centered at $1450\text{ nm}$ and $1940\text{ nm}$.

When forest is cleared via slash-and-burn or mechanized logging:

* **Red Reflectance ($\rho_{\text{B04}}$) spikes** due to chlorophyll loss and exposed kaolinite/iron-oxide-rich tropical soils (oxisols/ultisols).
* **Spatial Texture Changes:** Intact canopy exhibits isotropic, fine-grained crown shadow variance, whereas cleared cropland (`AnnualCrop`) and pasture (`Pasture`) exhibit rectilinear geometric boundaries, plow lines, access roads (`Highway`), and homogeneous radiometric patches. A 2D Convolutional Neural Network (CNN) exploits both the RGB spectral ratios and these multi-scale spatial-textural patterns.

---

## 3. Deep Exploratory Data Analysis (EDA) & Mathematical Characterization of EuroSAT

### 3.1 Dataset Provenance & Spatial Scale

The **EuroSAT** benchmark dataset (Helber et al., *IEEE Journal of Selected Topics in Applied Earth Observations and Remote Sensing*, 2019) consists of **27,000 georeferenced image patches** extracted from Sentinel-2A Level-1C scenes covering **34 European countries** across all four meteorological seasons to ensure phenotypic and illumination diversity.

* **Patch Dimensions:** $64 \times 64$ pixels.
* **Ground Sampling Distance (GSD):** $10\text{ meters/pixel}$.
* **Physical Footprint per Patch:**

  $$
  W_{\text{phys}} \times H_{\text{phys}} = (64 \times 10\text{ m}) \times (64 \times 10\text{ m}) = 640\text{ m} \times 640\text{ m} = 409,600\text{ m}^2 = 40.96\text{ hectares} \approx 0.4096\text{ km}^2
  $$
* **Total Mapped Area in Dataset:**

  $$
  A_{\text{total}} = 27,000 \times 0.4096\text{ km}^2 = 11,059.2\text{ km}^2
  $$

### 3.2 Class Taxonomy & Distribution Analysis

EuroSAT defines $C = 10$ mutually exclusive land-use/land-cover classes. Importantly, the dataset is **nearly balanced**, with slight variations in class cardinality ($2,000$ to $3,000$ samples per class):

| Class Index ($y$) | Class Name | Sample Count ($N_c$) | Proportion ($\%$) | Ecological / Anthropogenic Role in Deforestation Analysis |
| :---: | :--- | :---: | :---: | :--- |
| `0` | `AnnualCrop` | $3,000$ | $11.11\%$ | **Primary Deforestation Target:** Soy, corn, wheat, seasonal row crops |
| `1` | `Forest` | $3,000$ | $11.11\%$ | **Baseline Reference Class:** Closed-canopy broadleaf & coniferous woodland |
| `2` | `HerbaceousVegetation` | $3,000$ | $11.11\%$ | Natural grasslands, scrubland, early secondary regrowth/fallow |
| `3` | `Highway` | $2,500$ | $9.26\%$ | **Infrastructure Driver:** Logging roads, paved arteries ("fishbone" pattern) |
| `4` | `Industrial` | $2,500$ | $9.26\%$ | **Infrastructure Driver:** Mining complexes, sawmills, processing plants |
| `5` | `Pasture` | $2,000$ | $7.41\%$ | **Primary Deforestation Target:** Cattle ranching & grazed grasslands |
| `6` | `PermanentCrop` | $2,500$ | $9.26\%$ | **Agro-Industrial Driver:** Orchards, vineyards, plantation-style tree crops |
| `7` | `Residential` | $3,000$ | $11.11\%$ | **Urbanization Driver:** Rural settlements, expanding towns |
| `8` | `River` | $2,500$ | $9.26\%$ | Riparian corridors (critical to exclude from false deforestation alerts) |
| `9` | `SeaLake` | $3,000$ | $11.11\%$ | Open water bodies, reservoirs, hydroelectric dams |
| **Total** | **All 10 Classes** | **$27,000$** | **$100.00\%$** | **Complete Landscape Semantic Partition** |

### 3.3 RGB vs. 13-Band Multispectral Variants

EuroSAT is distributed in two formats:

1. **`EuroSAT_RGB` (`.jpg`, 8-bit uint8 $[0, 255]$, 3 channels):** Directly compatible with ImageNet-1K pretrained weights (`ResNet50`) without modifying the first convolutional stem (`conv1` expecting $3 \times 7 \times 7$ kernels).
2. **`EuroSAT_MS` (`.tif`, 16-bit uint16 $[0, 10000]$, 13 channels):** Retains Red Edge, NIR, and SWIR bands. While multispectral inputs offer higher theoretical separability between `AnnualCrop` and `HerbaceousVegetation`, initializing a 13-channel `conv1` requires either random weight initialization for the extra 10 channels or channel-averaging, which can destabilize early transfer learning convergence on smaller datasets.

**Design Decision:** In alignment with the research workflow, we utilize **`EuroSAT_RGB`** to leverage full ImageNet-1K pretrained feature representations across all 3 input channels, while compensating for the lack of NIR/SWIR bands through **upsampled spatial resolution ($224 \times 224$ bicubic interpolation)**, **radiometric contrast normalization**, and **multi-scale data augmentation**. (Section 14 also provides an optional architectural extension for 13-band MS fusion).

### 3.4 Channel-Wise Pixel Statistics of EuroSAT_RGB

Computing exact empirical mean $\boldsymbol{\mu}_{\text{EuroSAT}}$ and standard deviation $\boldsymbol{\sigma}_{\text{EuroSAT}}$ across the training split yields:

* $\boldsymbol{\mu}_{\text{EuroSAT}} = [0.3444, 0.3803, 0.4078]$ (R, G, B in $[0, 1]$ scale)
* $\boldsymbol{\sigma}_{\text{EuroSAT}} = [0.2027, 0.1369, 0.1155]$

Compare this to ImageNet-1K statistics:

* $\boldsymbol{\mu}_{\text{ImageNet}} = [0.4850, 0.4560, 0.4060]$
* $\boldsymbol{\sigma}_{\text{ImageNet}} = [0.2290, 0.2240, 0.2250]$

Notice that satellite imagery is significantly darker in the Red and Green channels (due to vegetation absorption and absence of bright indoor/sky backgrounds) and has much lower pixel variance ($\sigma_B = 0.1155$ vs. $0.2250$). When using an ImageNet-pretrained backbone, **normalizing with ImageNet statistics ($\boldsymbol{\mu}_{\text{ImageNet}}, \boldsymbol{\sigma}_{\text{ImageNet}}$)** keeps the input activations within the exact dynamic range expected by the pretrained BatchNorm running statistics ($\hat{\mu}_{\text{BN}}, \hat{\sigma}^2_{\text{BN}}$) during Phase 1 feature extraction!

---

## 4. Computational Environment Setup, Reproducibility & Hardware Optimization

### 4.1 Deterministic Reproducibility Protocol

Deep learning training on GPUs introduces non-determinism via cuDNN asynchronous atomic operations, parallel reduction orders, and multi-worker data loaders. To guarantee bit-for-bit reproducible scientific results across runs, enforce the following deterministic seed protocol:

```python
import os
import random
import numpy as np
import torch

def seed_everything(seed: int = 42) -> None:
    """
    Enforces strict determinism across Python, NumPy, and PyTorch CPU/CUDA backends.
    """
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    
    # Enforce deterministic cuDNN algorithms (slight throughput trade-off for exact reproducibility)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"
    torch.use_deterministic_algorithms(True, warn_only=True)
```

### 4.2 Hardware Requirements & Compute Time Estimation

Training ResNet50 ($23.5\text{M}$ parameters) on $27,000$ images resized to $224 \times 224$ requires approximately $4.12\text{ GFLOPs}$ per forward pass and $\approx 12.36\text{ GFLOPs}$ per forward+backward pass.

| Compute Tier | GPU Hardware | VRAM | Mixed Precision (`FP16`/`BF16`) | Time per Epoch ($21.6\text{k}$ train) | Total 25-Epoch Runtime |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Free Cloud (Colab)** | NVIDIA Tesla T4 | $16\text{ GB}$ | Yes (`torch.amp`) | $\sim 28\text{ seconds}$ | $\sim 11.6\text{ minutes}$ |
| **Colab Pro / Kaggle** | NVIDIA P100 / L4 | $16-24\text{ GB}$ | Yes (`torch.amp`) | $\sim 16\text{ seconds}$ | $\sim 6.7\text{ minutes}$ |
| **Workstation GPU** | NVIDIA RTX 3090 / 4090 | $24\text{ GB}$ | Yes (`BF16`) | $\sim 7\text{ seconds}$ | $\sim 2.9\text{ minutes}$ |
| **CPU Only (Fallback)** | 8-Core x86_64 | $16\text{ GB RAM}$ | No (`FP32`) | $\sim 18\text{ minutes}$ | $\sim 7.5\text{ hours}$ |

### 4.3 Directory & Project Structure

Organize the research repository following standardized ML engineering conventions:

```text
deforestation-resnet50-research/
├── configs/
│   └── experiment_config.yaml          # Hyperparameters, paths, seeds, geospatial AOI bounds
├── data/
│   ├── raw/
│   │   └── EuroSAT_RGB/                # 10 class subdirectories (AnnualCrop ... SeaLake)
│   ├── splits/
│   │   ├── train.csv                   # 80% stratified split (21,600 samples)
│   │   ├── val.csv                     # 10% stratified split (2,700 samples)
│   │   └── test.csv                    # 10% stratified split (2,700 samples)
│   ├── sentinel2_aoi/
│   │   ├── rondonia_2017_T1.tif        # Pre-deforestation GeoTIFF mosaic
│   │   └── rondonia_2023_T2.tif        # Post-deforestation GeoTIFF mosaic
│   └── gfw_benchmarks/
│       └── hansen_treecover_loss.tif   # Official UMD/GFW validation raster
├── src/
│   ├── dataset.py                      # PyTorch Dataset, Albumentations, WeightedSampler
│   ├── model.py                        # ResNet50 architecture, custom head, Grad-CAM hooks
│   ├── train.py                        # Two-phase training loop, AMP, CosineAnnealingLR
│   ├── evaluate.py                     # Metrics, ROC-AUC, ECE calibration, Confusion Matrix
│   ├── gee_pipeline.py                 # Google Earth Engine Sentinel-2 & Hansen export script
│   ├── change_detection.py             # Sliding-window GeoTIFF inference & transition matrix
│   └── gap_analysis.py                 # Spatial overlay, IoU, McNemar's test, Error maps
├── outputs/
│   ├── checkpoints/                    # Best model weights (best_resnet50_eurosat.pt)
│   ├── figures/                        # High-DPI (300 DPI) publication figures
│   └── tables/                         # LaTeX-formatted classification & gap analysis tables
└── paper/
    └── manuscript.tex                  # Complete IEEE/Elsevier LaTeX research paper
```

---

## 5. Data Ingestion, Stratified Partitioning & Advanced Augmentation Pipelines

### 5.1 Stratified Train / Validation / Test Splitting

Because EuroSAT contains slight class cardinality imbalances ($2,000$ vs. $3,000$ images per class), random splitting can induce class distribution drift across splits. We perform a **two-stage stratified split** ($80\% / 10\% / 10\%$):

1. Partition $\mathcal{D}$ ($N = 27,000$) into $\mathcal{D}_{\text{train}}$ ($80\%$, $21,600$ samples) and $\mathcal{D}_{\text{temp}}$ ($20\%$, $5,400$ samples), preserving exact class proportions $P(Y = c)$.
2. Partition $\mathcal{D}_{\text{temp}}$ equally ($50\% / 50\%$) into $\mathcal{D}_{\text{val}}$ ($10\%$, $2,700$ samples) and $\mathcal{D}_{\text{test}}$ ($10\%$, $2,700$ samples).

**Strict Data Leakage Prevention Rule:** $\mathcal{D}_{\text{test}}$ must remain completely isolated in a read-only manifest (`test.csv`) during all hyperparameter tuning, learning rate selection, threshold calibration, and architecture ablations. It is evaluated **exactly once** after final model lock.

ResNet50 was engineered for $224 \times 224$ input tensors. Feeding native $64 \times 64$ images directly into ResNet50 causes premature spatial collapse:

* After `conv1` (stride 2): $64 \rightarrow 32$
* After `maxpool` (stride 2): $32 \rightarrow 16$
* After `layer2` (stride 2): $16 \rightarrow 8$
* After `layer3` (stride 2): $8 \rightarrow 4$
* After `layer4` (stride 2): $4 \rightarrow 2 \times 2$ feature map!

A $2 \times 2$ final feature map destroys spatial localization and degrades Grad-CAM interpretability. By resizing input patches to $224 \times 224$ via **bicubic interpolation** (`cv2.INTER_CUBIC`), the final convolutional feature map (`layer4`) maintains a $7 \times 7$ spatial grid, preserving receptive field alignment with ImageNet-pretrained filters.

### 5.3 Physically Valid Remote Sensing Data Augmentations

Unlike natural photographs (where upside-down cars or dogs never occur), nadir-viewing satellite imagery possesses **full dihedral group $D_4$ rotational and reflectional symmetry**! A forest or agricultural plot rotated by $90^\circ, 180^\circ, 270^\circ$ or flipped horizontally/vertically remains $100\%$ physically valid and label-invariant.

The $D_4$ dihedral group has 8 exact symmetry transformations:

$$
D_4 = \{I, R_{90}, R_{180}, R_{270}, F_H, F_V, F_{D1}, F_{D2}\}
$$

Applying random $D_4$ transformations expands the effective training sample space by $8\times$ ($21,600 \times 8 = 172,800$ distinct spatial views) without introducing interpolation artifacts!

Additionally, to simulate cross-sensor radiometric variations (atmospheric haze, solar zenith changes across latitudes/seasons), we apply controlled photometric augmentations:

1. **Random $90^\circ$ Rotations (`RandomRotate90`, $p = 0.5$)**
2. **Horizontal & Vertical Flips (`HorizontalFlip`, $p = 0.5$; `VerticalFlip`, $p = 0.5$)**
3. **Transpose (`Transpose`, $p = 0.5$)** — completes the $D_4$ group.
4. **Subtle Color Jitter (`ColorJitter`, brightness $= 0.15$, contrast $= 0.15$, saturation $= 0.15$, hue $= 0.03$, $p = 0.5$)** — kept deliberately narrow (`hue <= 0.03`) so green `Forest` is never shifted into brown `AnnualCrop` or blue `River`.
5. **Random Erasing / Cutout (`CoarseDropout`, max_holes $= 4$, max_height $= 16$, max_width $= 16$, $p = 0.25$)** — simulates small cumulus cloud occlusion and forces the network to classify based on distributed landscape context rather than memorizing a single localized artifact.

> **Crucial Warning:** Never apply geometric shear, perspective warp, or aggressive cropping (`RandomResizedCrop` with `scale < 0.8`) to $640\text{ m} \times 640\text{ m}$ satellite patches, as zooming into a single tree crown destroys the macro-scale spatial context (e.g., field boundary spacing or highway width) that defines the LULC class.

---

## 6. Mathematical & Architectural Anatomy of ResNet50

### 6.1 The Degradation Problem in Very Deep Networks

Prior to Residual Networks (He et al., *CVPR*, 2016), stacking convolutional layers beyond 20 layers led to the **degradation problem**: training accuracy saturated and then rapidly degraded, not due to overfitting, but because unconstrained stacks of non-linear layers struggled to approximate the identity mapping $\mathcal{H}(\mathbf{x}) = \mathbf{x}$ when optimal depth was smaller than architectural depth, compounded by vanishing/exploding gradients during backpropagation.

### 6.2 Residual Learning Formulation & Gradient Flow

Instead of forcing stacked layers to directly fit a desired underlying mapping $\mathcal{H}(\mathbf{x})$, ResNet reformulates the block to fit a **residual mapping**:

$$
\mathcal{F}(\mathbf{x}) = \mathcal{H}(\mathbf{x}) - \mathbf{x}
$$

so the original mapping becomes:

$$
\mathbf{y} = \mathcal{F}(\mathbf{x}, \{W_i\}) + W_s \mathbf{x}
$$

where $W_s$ is either the identity matrix (when input and output dimensions match) or a $1 \times 1$ linear projection matrix used to match channel dimensions and spatial strides.

**Backpropagation Proof of Unimpeded Gradient Flow:** Consider a stack of $L$ residual blocks where $\mathbf{x}_{l+1} = \mathbf{x}_l + \mathcal{F}(\mathbf{x}_l, \mathcal{W}_l)$. Recursively unrolling from layer $l$ to any deeper layer $L$:

$$
\mathbf{x}_L = \mathbf{x}_l + \sum_{i=l}^{L-1} \mathcal{F}(\mathbf{x}_i, \mathcal{W}_i)
$$

By the multivariate chain rule, the gradient of the loss $\mathcal{L}$ with respect to earlier layer activations $\mathbf{x}_l$ is:

$$
\frac{\partial \mathcal{L}}{\partial \mathbf{x}_l} = \frac{\partial \mathcal{L}}{\partial \mathbf{x}_L} \frac{\partial \mathbf{x}_L}{\partial \mathbf{x}_l} = \frac{\partial \mathcal{L}}{\partial \mathbf{x}_L} \left( \mathbf{I} + \frac{\partial}{\partial \mathbf{x}_l} \sum_{i=l}^{L-1} \mathcal{F}(\mathbf{x}_i, \mathcal{W}_i) \right)
$$

The additive identity term $\mathbf{I}$ ensures that the error signal $\frac{\partial \mathcal{L}}{\partial \mathbf{x}_L}$ propagates **directly back to shallow edge/texture detectors (`conv1`, `layer1`) without attenuation**, even when weights in deeper layers are small!

### 6.3 Bottleneck Block Architecture of ResNet50

To achieve 50 layers while maintaining computational efficiency, ResNet50 uses **3-layer Bottleneck Blocks** consisting of $1 \times 1$ (channel reduction), $3 \times 3$ (spatial convolution), and $1 \times 1$ (channel expansion) convolutions, each followed by Batch Normalization (`BN`) and `ReLU`:

| Stage Name | Output Spatial Size | Layer Configuration (Kernel, Channels) | Block Repeats | Weighted Layers | Receptive Field Role in Satellite Imagery |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **`conv1`** | $112 \times 112$ | $7 \times 7, 64$, stride $2$ | $1$ | $1$ | Gabor-like color, edge & radiometric gradient filters |
| **`maxpool`** | $56 \times 56$ | $3 \times 3$ max pool, stride $2$ | $1$ | $0$ | Local spatial invariance |
| **`layer1` (`conv2_x`)** | $56 \times 56$ | $\begin{bmatrix} 1 \times 1, 64 \\ 3 \times 3, 64 \\ 1 \times 1, 256 \end{bmatrix}$ | $\times 3$ | $9$ | Fine-grained canopy crown speckle, plow furrows |
| **`layer2` (`conv3_x`)** | $28 \times 28$ | $\begin{bmatrix} 1 \times 1, 128 \\ 3 \times 3, 128 \\ 1 \times 1, 512 \end{bmatrix}$ (stride $2$ on block 1) | $\times 4$ | $12$ | Field corners, river bends, road intersections |
| **`layer3` (`conv4_x`)** | $14 \times 14$ | $\begin{bmatrix} 1 \times 1, 256 \\ 3 \times 3, 256 \\ 1 \times 1, 1024 \end{bmatrix}$ (stride $2$ on block 1) | $\times 6$ | $18$ | Parcels, residential blocks, forest-edge geometry |
| **`layer4` (`conv5_x`)** | $7 \times 7$ | $\begin{bmatrix} 1 \times 1, 512 \\ 3 \times 3, 512 \\ 1 \times 1, 2048 \end{bmatrix}$ (stride $2$ on block 1) | $\times 3$ | $9$ | High-level semantic land-use scene composition |
| **`avgpool` + `fc`** | $1 \times 1$ | Global Average Pool $\rightarrow$ Regularized MLP Head ($2048 \rightarrow 512 \rightarrow 10$) | $1$ | $2$ (Custom) | Scene-level class logit & probability estimation |

**Total Weighted Layers:** $1 + 9 + 12 + 18 + 9 + 1 = 50$ layers (or $51$ with our enhanced two-layer regularized classification head).

### 6.4 Custom Regularized Classification Head

The default ImageNet `fc` layer maps $2048 \rightarrow 1000$. We replace it with a domain-adapted, regularized classification head:

$$
\mathbf{z} = \text{GAP}(\mathbf{F}_{\text{layer4}}) \in \mathbb{R}^{2048}
$$

$$
\mathbf{h} = \text{Dropout}_{p=0.4}\Big(\text{GELU}\big(\text{BatchNorm1d}(W_1 \mathbf{z} + \mathbf{b}_1)\big)\Big) \in \mathbb{R}^{512}
$$

$$
\hat{\mathbf{y}} = W_2 \mathbf{h} + \mathbf{b}_2 \in \mathbb{R}^{10}
$$

where `Dropout(0.4)` and `BatchNorm1d` prevent co-adaptation of high-level features and significantly improve probability calibration on out-of-distribution tropical satellite scenes.

---

## 7. Transfer Learning Strategy, Loss Functions, Optimizers & Learning Rate Schedules

### 7.1 Two-Phase Progressive Unfreezing & Differential Learning Rates

Directly fine-tuning an entire ImageNet-pretrained ResNet50 with a random classification head causes large initial gradients from the random head to propagate backward and corrupt the finely tuned ImageNet convolutional filters ("catastrophic forgetting"). We prevent this via a **Two-Phase Training Curriculum**:

* **Frozen Parameters:** `conv1`, `bn1`, `layer1`, `layer2`, `layer3`, `layer4` (`requires_grad = False`).
* **Trainable Parameters:** Custom classification head `fc` ($\approx 1.05\text{M}$ parameters).
* **BatchNorm Mode:** Frozen backbone layers are explicitly held in `.eval()` mode so their ImageNet running mean/variance statistics are not corrupted during warm-up.
* **Learning Rate:** $\eta_{\text{head}} = 1 \times 10^{-3}$.
* **Objective:** Align the random classifier hyperplane with the existing 2048-D ImageNet feature manifold.


* **Unfrozen Parameters:** Entire network (`requires_grad = True`).
* **Differential (Layer-Wise) Learning Rates:** Shallow layers encode universal visual primitives (edges, colors) and require minimal adjustment; deeper layers (`layer3`, `layer4`) must adapt from natural objects (dogs, cars) to overhead remote sensing textures:
  * **Group 1 (`conv1`, `bn1`, `layer1`, `layer2`):** $\eta_1 = 1 \times 10^{-5}$ ($0.033 \times \eta_{\text{head}}$)
  * **Group 2 (`layer3`, `layer4`):** $\eta_2 = 1 \times 10^{-4}$ ($0.33 \times \eta_{\text{head}}$)
  * **Group 3 (`fc` classification head):** $\eta_3 = 3 \times 10^{-4}$ ($1.0 \times \eta_{\text{head}}$)

### 7.2 Label-Smoothed Cross-Entropy Loss Function

In remote sensing datasets, boundary patches frequently contain mixed land covers (e.g., $80\%$ `Forest` and $20\%$ `River` or `Highway`). Hard one-hot targets ($y_c \in \{0, 1\}$) encourage the network to produce overconfident logits ($\|\hat{\mathbf{y}}\| \rightarrow \infty$), hurting generalization and calibration.

We employ **Cross-Entropy Loss with Label Smoothing ($\epsilon = 0.1$)**. For true class $y$, the smoothed target distribution $q(c)$ is:

$$
q(c) = (1 - \epsilon)\mathbb{I}(c = y) + \frac{\epsilon}{C} = \begin{cases} 0.91 & \text{if } c = y \\ 0.01 & \text{if } c \neq y \end{cases}
$$

The loss for a mini-batch of size $B$ is:

$$
\mathcal{L}_{\text{LS-CE}} = -\frac{1}{B} \sum_{i=1}^{B} \sum_{c=1}^{C} q_i(c) \log \left( \frac{\exp(\hat{y}_{i,c})}{\sum_{k=1}^{C} \exp(\hat{y}_{i,k})} \right)
$$

### 7.3 Optimizer (`AdamW`) & Cosine Annealing Learning Rate Schedule

We use **AdamW** (Loshchilov & Hutter, *ICLR*, 2019), which decouples $L_2$ weight decay ($\lambda_w = 1 \times 10^{-2}$) from the adaptive gradient moment updates:

$$
\mathbf{m}_t = \beta_1 \mathbf{m}_{t-1} + (1 - \beta_1)\mathbf{g}_t, \quad \mathbf{v}_t = \beta_2 \mathbf{v}_{t-1} + (1 - \beta_2)\mathbf{g}_t^2
$$

$$
\boldsymbol{\theta}_t = \boldsymbol{\theta}_{t-1} - \eta_t \left( \frac{\hat{\mathbf{m}}_t}{\sqrt{\hat{\mathbf{v}}_t} + \epsilon_{\text{adam}}} + \lambda_w \boldsymbol{\theta}_{t-1} \right)
$$

with $\beta_1 = 0.9, \beta_2 = 0.999, \epsilon_{\text{adam}} = 10^{-8}$. Note that weight decay is excluded from `BatchNorm` scale/shift parameters and bias vectors.

During Phase 2 ($T_{\text{max}} = 20$ epochs), learning rates decay smoothly via **Cosine Annealing** down to $\eta_{\min} = 10^{-2}\eta_{\text{initial}}$:

$$
\eta_t = \eta_{\min} + \frac{1}{2}(\eta_{\max} - \eta_{\min})\left(1 + \cos\left(\frac{t \pi}{T_{\text{max}}}\right)\right)
$$

---

## 8. Comprehensive Training Loop Engineering & Telemetry Logging

### 8.1 Automatic Mixed Precision (AMP) & Gradient Clipping

To double training throughput and halve GPU VRAM footprint without losing numerical precision:

* Forward passes and convolutions run in `float16` / `bfloat16` via `torch.amp.autocast('cuda')`.
* Master weights, `BatchNorm` reductions, and `Softmax` loss computations remain in `float32`.
* Dynamic loss scaling (`torch.amp.GradScaler('cuda')`) prevents `float16` gradient underflow.
* **Global Gradient Norm Clipping** (`torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)`) prevents gradient spikes when transitioning from Phase 1 to Phase 2.

### 8.2 Model Checkpointing & Early Stopping Protocol

At the end of every validation epoch, compute:

1. Validation Loss ($\mathcal{L}_{\text{val}}$)
2. Overall Validation Accuracy ($\text{OA}_{\text{val}}$)
3. Macro-Averaged $F_1$ Score ($\text{Macro-}F_1$)

Save `best_resnet50_eurosat.pt` whenever $\text{Macro-}F_1$ reaches a new global maximum (preferring $\text{Macro-}F_1$ over raw accuracy so minority classes like `Pasture` receive equal weight). Implement early stopping with patience $P = 7$ epochs in Phase 2 to halt training if validation loss ceases improving.

---

## 9. Rigorous Model Evaluation, Calibration, Error Analysis & Explainable AI (Grad-CAM)

### 9.1 Multi-Class Classification Metrics Suite

Evaluate the locked model on the unseen hold-out test set $\mathcal{D}_{\text{test}}$ ($N = 2,700$):

1. **Overall Accuracy ($\text{OA}$):**

   $$
   \text{OA} = \frac{\sum_{c=1}^{C} \text{TP}_c}{N}
   $$
2. **Per-Class Precision ($P_c$), Recall ($R_c$), and $F_1$-Score:**

   $$
   P_c = \frac{\text{TP}_c}{\text{TP}_c + \text{FP}_c}, \quad R_c = \frac{\text{TP}_c}{\text{TP}_c + \text{FN}_c}, \quad F_{1,c} = \frac{2 P_c R_c}{P_c + R_c}
   $$
3. **Cohen's Kappa Coefficient ($\kappa$):** Accounts for agreement occurring by chance (standard metric in remote sensing literature):

   $$
   \kappa = \frac{p_o - p_e}{1 - p_e}, \quad p_o = \text{OA}, \quad p_e = \frac{1}{N^2}\sum_{c=1}^{C} n_{c,\text{true}} \cdot n_{c,\text{pred}}
   $$
4. **One-vs-Rest ROC-AUC & PR-AUC:** Evaluates threshold-independent separability across all 10 classes.

### 9.2 Confidence Calibration & Temperature Scaling

When deploying a classifier to detect deforestation across thousands of satellite tiles, predicted softmax probabilities $\hat{p}_i = \max_c P(Y = c \mid \mathbf{x}_i)$ must reflect true empirical accuracy so we can filter uncertain predictions (e.g., cloud-hazy tiles).

We measure calibration using **Expected Calibration Error (ECE)** across $M = 15$ equally spaced confidence bins $B_m$:

$$
\text{ECE} = \sum_{m=1}^{M} \frac{|B_m|}{N} \left| \text{acc}(B_m) - \text{conf}(B_m) \right|
$$

If $\text{ECE} > 0.03$, we apply post-hoc **Temperature Scaling** (Guo et al., *ICML*, 2017) by optimizing a single scalar temperature $T > 0$ on $\mathcal{D}_{\text{val}}$ to minimize Negative Log-Likelihood (NLL):

$$
P_{\text{cal}}(Y = c \mid \mathbf{x}) = \frac{\exp(\hat{y}_c / T)}{\sum_{k=1}^{C} \exp(\hat{y}_k / T)}
$$

Temperature scaling preserves argmax accuracy identically while aligning confidence scores with true empirical likelihood.

### 9.3 Explainable AI: Grad-CAM Spatial Attribution

To prove scientifically that ResNet50 relies on genuine geophysical features (e.g., road geometry, canopy texture, agricultural field boundaries) rather than spurious background correlations, we compute **Gradient-weighted Class Activation Mapping (Grad-CAM)** (Selvaraju et al., *ICCV*, 2017) on the final convolutional block (`layer4[-1].conv3`):

1. Compute the gradient of the score for target class $c$, $\hat{y}_c$, with respect to the $k$-th feature map activation $A^k \in \mathbb{R}^{7 \times 7}$:

   $$
   \alpha_k^c = \frac{1}{Z} \sum_{u=1}^{7} \sum_{v=1}^{7} \frac{\partial \hat{y}_c}{\partial A_{u,v}^k}
   $$
2. Compute the weighted combination followed by `ReLU` to isolate features with positive influence on class $c$:

   $$
   L_{\text{Grad-CAM}}^c = \text{ReLU}\left( \sum_{k=1}^{2048} \alpha_k^c A^k \right) \in \mathbb{R}^{7 \times 7}
   $$
3. Bilinearly upsample $L_{\text{Grad-CAM}}^c$ to $224 \times 224$ and overlay onto the RGB satellite patch.

---

## 10. Geospatial Engineering: Acquiring Multi-Temporal Satellite Imagery (2015–2026)

### 10.1 Selecting High-Impact Deforestation Study Regions (AOIs)

To demonstrate real-world scientific utility and perform a publishable gap analysis, select a well-documented active deforestation frontier with clear multi-year transformation and ground-truth reference data:

1. **Primary Recommended AOI — Rondônia, Brazil (Amazon Arc of Deforestation):**
   * **Bounding Box:** `[-63.50, -10.80, -62.50, -9.80]` ($\approx 110\text{ km} \times 110\text{ km} = 12,100\text{ km}^2$)
   * **Ecological Signature:** Classic "fishbone" deforestation expanding outward from BR-364 highway corridors into tropical rainforest, converting `Forest` into `Pasture` (cattle ranching) and `AnnualCrop` (soy).
   * **Temporal Pair:** $T_1 = \text{Dry Season 2017 (July–September)}$ vs. $T_2 = \text{Dry Season 2024 (July–September)}$.
2. **Alternative Recommended AOI — Central Kalimantan, Indonesian Borneo:**
   * **Bounding Box:** `[113.50, -2.50, 114.50, -1.50]`
   * **Ecological Signature:** Conversion of lowland peat swamp `Forest` into industrial oil palm plantations (`PermanentCrop`) and drainage canals.

### 10.2 Cloud-Free Composite Generation via Google Earth Engine (GEE)

Single-date satellite acquisitions frequently suffer from cumulus clouds and cloud shadows. Using **Google Earth Engine (GEE)** (`ee` Python API), we construct radiometrically consistent, cloud-free dry-season median composites:

1. **Collection:** `COPERNICUS/S2_SR_HARMONIZED` (Harmonized Sentinel-2 Level-2A Surface Reflectance).
2. **Seasonal Window:** Restrict both $T_1$ and $T_2$ to the exact same 90-day dry-season phenological window (e.g., `July 1 – September 30`) to eliminate seasonal leaf-off/green-up false positives.
3. **Cloud & Shadow Masking:** Use the `COPERNICUS/S2_CLOUD_PROBABILITY` (`s2cloudless`) dataset paired with the Scene Classification Layer (`SCL`) to mask pixels where `cloud_probability > 20%`, `SCL == 3` (cloud shadows), `SCL == 8, 9` (medium/high probability clouds), or `SCL == 10` (thin cirrus).
4. **Temporal Median Reduction:** Compute the per-pixel median across all cloud-free observations in the 90-day window (`collection.median()`), which eliminates residual outlier haze and glint.
5. **CRS & Pixel Alignment:** Export both $T_1$ and $T_2$ GeoTIFFs in the exact same local UTM projection (e.g., `EPSG:32720` for Rondônia) at exact $10.0\text{ m}$ pixel spacing so every pixel $(r, c)$ in $T_1$ corresponds geographically to pixel $(r, c)$ in $T_2$ with sub-pixel co-registration accuracy ($<0.3\text{ pixels}$).

### 10.3 Domain Adaptation: Radiometric Percentile Matching

Because EuroSAT was trained on 8-bit JPEG images derived from Sentinel-2 TOA reflectance, raw 16-bit Sentinel-2 Surface Reflectance (`0` to `10,000`) must be mapped into the identical visual dynamic range before inference:

1. Extract bands `['B4', 'B3', 'B2']` (Red, Green, Blue).
2. Compute the $2\text{nd}$ percentile ($P_{2,b}$) and $98\text{th}$ percentile ($P_{98,b}$) across valid non-water/non-cloud pixels for each band $b \in \{R, G, B\}$.
3. Apply linear contrast stretching and clipping to $[0, 1]$:

   $$
   I_{\text{norm}, b}(r, c) = \text{clip}\left( \frac{I_{\text{raw}, b}(r, c) - P_{2,b}}{P_{98,b} - P_{2,b}}, \; 0.0, \; 1.0 \right)
   $$
4. Convert to `uint8` ($[0, 255]$) and apply the exact validation preprocessing pipeline (`Resize(224, 224)` $\rightarrow$ `Normalize(ImageNet_mean, ImageNet_std)`).

---

## 11. Spatial Tiling, Sliding Window Inference & Transition Matrix Computation

### 11.1 Non-Overlapping Grid & Strided Overlapping Inference

Given a co-registered GeoTIFF pair $I_{T_1}, I_{T_2} \in \mathbb{R}^{H \times W \times 3}$ at $10\text{ m}$ GSD:

* **Standard Non-Overlapping Grid ($S = 64\text{ pixels} = 640\text{ m}$):** Partitions the AOI into $N_r \times N_c = \lfloor H/64 \rfloor \times \lfloor W/64 \rfloor$ discrete $40.96\text{ ha}$ patches. For a $100\text{ km} \times 100\text{ km}$ AOI ($10,000 \times 10,000\text{ pixels}$), this yields $156 \times 156 = 24,336$ patches.
* **Strided Overlapping Inference ($S = 32\text{ pixels} = 320\text{ m}$, $50\%$ overlap):** Eliminates patch-boundary edge artifacts by averaging softmax probability vectors across overlapping windows at $320\text{ m}$ sub-patch resolution ($4\times$ higher spatial granularity!).

### 11.2 Bi-Temporal Post-Classification Change Detection (PCCD)

For every spatial tile $k \in \{1, \dots, K\}$, our model outputs calibrated probability distributions:

$$
\mathbf{p}_{k}^{(T_1)} = f_\theta(I_{k, T_1}) \in \Delta^{10}, \quad \mathbf{p}_{k}^{(T_2)} = f_\theta(I_{k, T_2}) \in \Delta^{10}
$$

Let $\hat{c}_{k}^{(T_1)} = \arg\max_c p_{k,c}^{(T_1)}$ and $\hat{c}_{k}^{(T_2)} = \arg\max_c p_{k,c}^{(T_2)}$ be the predicted classes at $T_1$ and $T_2$.

We construct the **$10 \times 10$ Land Cover Transition Matrix** $\mathbf{M} \in \mathbb{Z}_{\ge 0}^{10 \times 10}$, where entry $M_{i,j}$ counts the number of tiles (or total area in hectares, $A_{i,j} = M_{i,j} \times 40.96\text{ ha}$) that transitioned from class $i$ at $T_1$ to class $j$ at $T_2$.

### 11.3 Formal Deforestation Rule & Confidence Filtering

A tile $k$ is classified as **Anthropogenic Deforestation** ($\Delta_{\text{defor}}(k) = 1$) if and only if all three conditions hold:

1. **Baseline Forest Condition:** $\hat{c}_{k}^{(T_1)} = \text{Forest}$ with confidence $p_{k, \text{Forest}}^{(T_1)} \ge \tau_{\text{conf}}$ (e.g., $\tau_{\text{conf}} = 0.70$).
2. **Conversion to Anthropogenic Land Use:** $\hat{c}_{k}^{(T_2)} \in \mathcal{C}_{\text{anthro}}$ with confidence $p_{k, \hat{c}^{(T_2)}}^{(T_2)} \ge \tau_{\text{conf}}$, where:

   $$
   \mathcal{C}_{\text{anthro}} = \{\text{AnnualCrop}, \text{Pasture}, \text{PermanentCrop}, \text{Highway}, \text{Industrial}, \text{Residential}\}
   $$
3. **Physical Exclusion of Natural Water/Seasonal Transitions:** Transitions `Forest` $\rightarrow$ `River` or `Forest` $\rightarrow$ `SeaLake` (e.g., seasonal river meandering or dam flooding) and `Forest` $\rightarrow$ `HerbaceousVegetation` (ambiguous natural savanna/regrowth) are tracked separately as **Non-Anthropogenic / Ambiguous Transitions** rather than conflated with agricultural clearing.

Furthermore, we compute a continuous **Deforestation Change Score** $S_{\text{defor}}(k) \in [0, 1]$:

$$
S_{\text{defor}}(k) = p_{k, \text{Forest}}^{(T_1)} \times \sum_{c \in \mathcal{C}_{\text{anthro}}} p_{k, c}^{(T_2)}
$$

which enables ROC/PR curve comparison against continuous tree-cover loss fractions from official datasets!

---

## 12. Official Benchmark Integration & Quantitative Gap Analysis Methodology

### 12.1 Official Reference Dataset: Hansen Global Forest Change (UMD / GFW)

Global Forest Watch's primary tree cover loss layer is the **Hansen et al. (*Science*, 2013) Global Forest Change** dataset (`UMD/hansen/global_forest_change_2024_v1_12` in Google Earth Engine), which provides at $30\text{ m}$ spatial resolution:

* `treecover2000`: Percentage canopy closure ($0–100\%$) in the year 2000 for vegetation taller than $5\text{ m}$.
* `lossyear`: Integer code indicating the exact year of gross forest cover loss ($1 = 2001, \dots, 24 = 2024$, $0 = \text{no loss}$).

### 12.2 Spatial Aggregation & Alignment to Tile Grid

To compare our $640\text{ m} \times 640\text{ m}$ ResNet50 tile predictions fairly against $30\text{ m}$ Hansen pixels without scale mismatch:

1. Reproject and resample the Hansen `treecover2000` and `lossyear` rasters onto the exact UTM coordinate grid of our Sentinel-2 AOI.
2. For each $640\text{ m} \times 640\text{ m}$ tile $k$ (containing $\approx 21.33 \times 21.33 \approx 455$ Hansen $30\text{ m}$ pixels):
   * Compute **Baseline Forest Fraction ($F_{\text{base}}(k)$):** Proportion of pixels in tile $k$ with `treecover2000 >= 30%` and no loss prior to $T_1$.
   * Compute **Official GFW Loss Fraction ($L_{\text{GFW}}(k)$):** Proportion of pixels in tile $k$ experiencing `lossyear` within the interval $(T_1, T_2]$.
   * Define the binary GFW tile-level ground truth label $Y_{\text{GFW}}(k) = \mathbb{I}\big(L_{\text{GFW}}(k) \ge \theta_{\text{loss}}\big)$ (e.g., $\theta_{\text{loss}} = 0.20$, meaning at least $20\%$ or $\ge 8.2\text{ ha}$ of the $40.96\text{ ha}$ tile experienced canopy removal).

### 12.3 Four-Quadrant Spatial Gap Taxonomy (The Publishable Core)

Cross-tabulating our ResNet50 predictions $\hat{Y}_{\text{DL}}(k) \in \{0, 1\}$ against official GFW labels $Y_{\text{GFW}}(k) \in \{0, 1\}$ partitions the entire landscape into **four scientifically meaningful spatial regimes**:

| Quadrant | ResNet50 ($\hat{Y}_{\text{DL}}$) | Official GFW ($Y_{\text{GFW}}$) | Geographic & Scientific Interpretation |
| :--- | :---: | :---: | :--- |
| **Q1: True Agreement (Confirmed Loss)** | **`1` (Loss)** | **`1` (Loss)** | High-confidence large-scale clearing confirmed by both scene-level CNN and pixel-level Landsat/Sentinel alerts. **Value added by our model:** Directly attributes the driver (`Pasture` vs. `AnnualCrop` vs. `Highway`). |
| **Q2: Model Omission Gap (GFW-Only Loss)** | **`0` (No Loss)** | **`1` (Loss)** | **Why did ResNet50 miss it?** Typically sub-patch selective logging ($<25\%$ of tile cleared, leaving intact canopy texture dominant), fire under-canopy degradation, or recent clearing obscured by residual haze. |
| **Q3: Model Commission / Early-Detection Gap (DL-Only Loss)** | **`1` (Loss)** | **`0` (No Loss)** | **Critical Discovery Zone!** Either: (a) **Early/Small-Scale Clearing** missed by coarse $30\text{ m}$ Landsat annual composites, (b) **Road/Infrastructure ("Fishbone") Corridor** below GFW's canopy-loss threshold, or (c) **False Positive** on degraded secondary regrowth (`HerbaceousVegetation`). |
| **Q4: True Agreement (Intact Landscape)** | **`0` (No Loss)** | **`0` (No Loss)** | Undisturbed primary forest, permanent water bodies, or pre-existing agricultural land cleared prior to $T_1$. |

### 12.4 Quantitative Gap Metrics

Report the following spatial agreement and discrepancy metrics in your paper:

1. **Intersection over Union (IoU / Jaccard Index):**

   $$
   \text{IoU} = \frac{|\text{Q1}|}{|\text{Q1}| + |\text{Q2}| + |\text{Q3}|}
   $$
2. **Dice Similarity Coefficient ($F_1$ between Model and GFW):**

   $$
   \text{Dice} = \frac{2|\text{Q1}|}{2|\text{Q1}| + |\text{Q2}| + |\text{Q3}|}
   $$
3. **Omission Discrepancy Rate ($\text{ODR}$):**

   $$
   \text{ODR} = \frac{|\text{Q2}|}{|\text{Q1}| + |\text{Q2}|}
   $$
4. **Commission Discrepancy Rate ($\text{CDR}$):**

   $$
   \text{CDR} = \frac{|\text{Q3}|}{|\text{Q1}| + |\text{Q3}|}
   $$
5. **Driver Attribution Breakdown within Q1:** Exact percentage of confirmed GFW deforestation attributable to `Pasture`, `AnnualCrop`, `PermanentCrop`, `Highway`, `Residential`, and `Industrial`.

---

## 13. Statistical Hypothesis Testing & Uncertainty Quantification

To elevate the manuscript from a descriptive coding demonstration to rigorous quantitative science, include three formal statistical tests:

### 13.1 McNemar's Test for Paired Classification Disagreement

Test the null hypothesis $H_0$ that the marginal probability of positive deforestation detection is identical between our ResNet50 pipeline and GFW ($P(\text{Q2}) = P(\text{Q3})$):

$$
\chi^2_{\text{McNemar}} = \frac{(|\text{Q2}| - |\text{Q3}| - 1)^2}{|\text{Q2}| + |\text{Q3}|}
$$

Under $H_0$, $\chi^2_{\text{McNemar}} \sim \chi^2_1$. A $p\text{-value} < 0.001$ proves statistically significant directional bias between scene-based deep learning and pixel-based GFW detection.

### 13.2 Bootstrap 95% Confidence Intervals for Area Estimates

Because classification accuracy is $<100\%$, raw pixel/tile counting produces biased area estimates (Olofsson et al., *Remote Sensing of Environment*, 2014). Generate **non-parametric stratified bootstrap confidence intervals** ($B = 10,000$ resamples) for total deforested area $\hat{A}_{\text{defor}}$ and report $\hat{A}_{\text{defor}} \pm \text{95\% CI}$.

Compute **Global Moran's $I$** on the binary disagreement map $D_k = |\hat{Y}_{\text{DL}}(k) - Y_{\text{GFW}}(k)|$:

$$
I = \frac{K}{\sum_{i}\sum_{j} w_{ij}} \frac{\sum_{i}\sum_{j} w_{ij}(D_i - \bar{D})(D_j - \bar{D})}{\sum_{i}(D_i - \bar{D})^2}
$$

where $w_{ij} = 1$ if tiles $i$ and $j$ are Queen-adjacent neighbors and $0$ otherwise. A significantly positive Moran's $I$ ($I > 0.3, p < 0.0001$) proves that model-GFW discrepancies are **spatially structured along ecological ecotones and road networks** rather than random classification noise.

---

## 14. End-to-End Production-Grade Python Implementation

Below is the complete, modular, heavily documented Python codebase implementing every stage of the methodology.

### 14.1 Configuration & Data Pipeline (`src/dataset.py`)

```python
import os
import glob
import random
from pathlib import Path
from typing import Tuple, Dict, List, Optional

import cv2
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

import torch
from torch.utils.data import Dataset, DataLoader
import albumentations as A
from albumentations.pytorch import ToTensorV2

EUROSAT_CLASSES: List[str] = [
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
]

CLASS_TO_IDX: Dict[str, int] = {cls_name: idx for idx, cls_name in enumerate(EUROSAT_CLASSES)}
IDX_TO_CLASS: Dict[int, str] = {idx: cls_name for idx, cls_name in enumerate(EUROSAT_CLASSES)}

# ImageNet normalization constants required for pretrained ResNet50 compatibility
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


def build_stratified_splits(
    eurosat_root: str,
    output_dir: str,
    train_ratio: float = 0.80,
    val_ratio: float = 0.10,
    test_ratio: float = 0.10,
    seed: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Scans EuroSAT_RGB directory, validates image integrity, and generates
    stratified train/val/test CSV manifests with zero data leakage.
    """
    assert np.isclose(train_ratio + val_ratio + test_ratio, 1.0), "Splits must sum to 1.0"
    os.makedirs(output_dir, exist_ok=True)

    records = []
    for cls_name in EUROSAT_CLASSES:
        cls_dir = os.path.join(eurosat_root, cls_name)
        if not os.path.isdir(cls_dir):
            raise FileNotFoundError(f"Expected class directory missing: {cls_dir}")

        img_paths = sorted(glob.glob(os.path.join(cls_dir, "*.jpg")))
        if len(img_paths) == 0:
            img_paths = sorted(glob.glob(os.path.join(cls_dir, "*.png")))

        for path in img_paths:
            records.append({
                "filepath": os.path.abspath(path),
                "class_name": cls_name,
                "label": CLASS_TO_IDX[cls_name],
            })

    df = pd.DataFrame(records)
    print(f"[INFO] Indexed {len(df)} total images across {df['class_name'].nunique()} classes.")

    # Stage 1: Split into Train vs (Val + Test)
    temp_size = val_ratio + test_ratio
    train_df, temp_df = train_test_split(
        df,
        test_size=temp_size,
        stratify=df["label"],
        random_state=seed,
    )

    # Stage 2: Split (Val + Test) into Val vs Test
    relative_test_size = test_ratio / temp_size
    val_df, test_df = train_test_split(
        temp_df,
        test_size=relative_test_size,
        stratify=temp_df["label"],
        random_state=seed,
    )

    train_df = train_df.reset_index(drop=True)
    val_df = val_df.reset_index(drop=True)
    test_df = test_df.reset_index(drop=True)

    train_df.to_csv(os.path.join(output_dir, "train.csv"), index=False)
    val_df.to_csv(os.path.join(output_dir, "val.csv"), index=False)
    test_df.to_csv(os.path.join(output_dir, "test.csv"), index=False)

    print(f"[INFO] Saved splits -> Train: {len(train_df)}, Val: {len(val_df)}, Test: {len(test_df)}")
    return train_df, val_df, test_df


def get_transforms(img_size: int = 224) -> Tuple[A.Compose, A.Compose]:
    """
    Constructs Dihedral-D4 symmetric training augmentations and deterministic
    bicubic validation/test transforms.
    """
    train_transform = A.Compose([
        A.Resize(img_size, img_size, interpolation=cv2.INTER_CUBIC),
        # Dihedral D4 Group Symmetries (physically exact for nadir satellite imagery)
        A.HorizontalFlip(p=0.5),
        A.VerticalFlip(p=0.5),
        A.RandomRotate90(p=0.5),
        A.Transpose(p=0.5),
        # Mild radiometric jitter simulating cross-season atmospheric variance
        A.ColorJitter(
            brightness=0.15,
            contrast=0.15,
            saturation=0.15,
            hue=0.03,
            p=0.5,
        ),
        # Simulated small cloud/shadow occlusion robustness
        A.CoarseDropout(
            num_holes_range=(1, 4),
            hole_height_range=(8, 16),
            hole_width_range=(8, 16),
            fill_value=0,
            p=0.25,
        ),
        A.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ToTensorV2(),
    ])

    eval_transform = A.Compose([
        A.Resize(img_size, img_size, interpolation=cv2.INTER_CUBIC),
        A.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ToTensorV2(),
    ])

    return train_transform, eval_transform


class EuroSATDataset(Dataset):
    """
    PyTorch Dataset for EuroSAT RGB satellite patches.
    """

    def __init__(self, manifest_df: pd.DataFrame, transform: Optional[A.Compose] = None):
        self.df = manifest_df
        self.filepaths = self.df["filepath"].values
        self.labels = self.df["label"].values.astype(np.int64)
        self.transform = transform

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, int]:
        img_path = self.filepaths[idx]
        image_bgr = cv2.imread(img_path, cv2.IMREAD_COLOR)
        if image_bgr is None:
            raise IOError(f"Corrupted or unreadable image file: {img_path}")
        image_rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)

        if self.transform is not None:
            augmented = self.transform(image=image_rgb)
            image_tensor = augmented["image"]
        else:
            image_tensor = torch.from_numpy(image_rgb.transpose(2, 0, 1)).float() / 255.0

        label = int(self.labels[idx])
        return image_tensor, label
```

### 14.2 ResNet50 Transfer Learning Model & Grad-CAM (`src/model.py`)

```python
from typing import Dict, List
import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision import models
from torchvision.models import ResNet50_Weights


class EuroSATResNet50(nn.Module):
    """
    ResNet50 pretrained on ImageNet-1K with a domain-adapted regularized
    classification head and two-phase progressive unfreezing controls.
    """

    def __init__(self, num_classes: int = 10, dropout_rate: float = 0.4, pretrained: bool = True):
        super().__init__()
        weights = ResNet50_Weights.IMAGENET1K_V2 if pretrained else None
        self.backbone = models.resnet50(weights=weights)

        in_features = self.backbone.fc.in_features  # 2048
        self.backbone.fc = nn.Sequential(
            nn.Linear(in_features, 512, bias=False),
            nn.BatchNorm1d(512),
            nn.GELU(),
            nn.Dropout(p=dropout_rate),
            nn.Linear(512, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.backbone(x)

    def freeze_backbone(self) -> None:
        """
        Phase 1: Freezes all convolutional stages so only the custom head trains.
        """
        for name, param in self.backbone.named_parameters():
            if not name.startswith("fc."):
                param.requires_grad = False
            else:
                param.requires_grad = True

    def unfreeze_all(self) -> None:
        """
        Phase 2: Unfreezes all parameters for differential learning rate fine-tuning.
        """
        for param in self.backbone.parameters():
            param.requires_grad = True

    def set_backbone_bn_eval(self) -> None:
        """
        Keeps frozen backbone BatchNorm layers in eval mode during Phase 1
        so running mean/variance estimates are not drifted.
        """
        for name, module in self.backbone.named_modules():
            if not name.startswith("fc") and isinstance(module, (nn.BatchNorm2d, nn.BatchNorm1d)):
                module.eval()

    def get_differential_param_groups(
        self,
        lr_early: float = 1e-5,
        lr_late: float = 1e-4,
        lr_head: float = 3e-4,
        weight_decay: float = 1e-2,
    ) -> List[Dict]:
        """
        Partitions network weights into 3 depth-aware learning rate groups while
        excluding BatchNorm and bias parameters from weight decay.
        """
        early_layers = ["conv1", "bn1", "layer1", "layer2"]
        late_layers = ["layer3", "layer4"]

        groups = {
            "early_decay": [],
            "early_no_decay": [],
            "late_decay": [],
            "late_no_decay": [],
            "head_decay": [],
            "head_no_decay": [],
        }

        for name, param in self.backbone.named_parameters():
            if not param.requires_grad:
                continue
            is_no_decay = param.ndim <= 1 or name.endswith(".bias")

            if any(name.startswith(prefix) for prefix in early_layers):
                key = "early_no_decay" if is_no_decay else "early_decay"
            elif any(name.startswith(prefix) for prefix in late_layers):
                key = "late_no_decay" if is_no_decay else "late_decay"
            else:
                key = "head_no_decay" if is_no_decay else "head_decay"

            groups[key].append(param)

        return [
            {"params": groups["early_decay"], "lr": lr_early, "weight_decay": weight_decay},
            {"params": groups["early_no_decay"], "lr": lr_early, "weight_decay": 0.0},
            {"params": groups["late_decay"], "lr": lr_late, "weight_decay": weight_decay},
            {"params": groups["late_no_decay"], "lr": lr_late, "weight_decay": 0.0},
            {"params": groups["head_decay"], "lr": lr_head, "weight_decay": weight_decay},
            {"params": groups["head_no_decay"], "lr": lr_head, "weight_decay": 0.0},
        ]


class GradCAM:
    """
    Gradient-weighted Class Activation Mapping (Grad-CAM) for spatial
    interpretability of ResNet50 satellite land-cover decisions.
    """

    def __init__(self, model: EuroSATResNet50):
        self.model = model
        self.model.eval()
        self.activations = None
        self.gradients = None

        target_layer = self.model.backbone.layer4[-1].conv3
        self.fwd_hook = target_layer.register_forward_hook(self._save_activation)
        self.bwd_hook = target_layer.register_full_backward_hook(self._save_gradient)

    def _save_activation(self, module, inp, out):
        self.activations = out.detach()

    def _save_gradient(self, module, grad_input, grad_output):
        self.gradients = grad_output[0].detach()

    def generate_heatmap(self, input_tensor: torch.Tensor, target_class: int) -> torch.Tensor:
        """
        Generates normalized [0, 1] Grad-CAM heatmap upsampled to input spatial resolution.
        input_tensor: shape (1, 3, H, W)
        """
        self.model.zero_grad()
        logits = self.model(input_tensor)
        score = logits[0, target_class]
        score.backward()

        # Global average pooling over spatial dimensions (H', W') -> channel weights (C,)
        weights = torch.mean(self.gradients, dim=(2, 3), keepdim=True)
        cam = torch.sum(weights * self.activations, dim=1, keepdim=True)
        cam = F.relu(cam)

        cam = F.interpolate(
            cam,
            size=(input_tensor.shape[2], input_tensor.shape[3]),
            mode="bilinear",
            align_corners=False,
        )
        cam = cam.squeeze()
        cam_min, cam_max = cam.min(), cam.max()
        if (cam_max - cam_min) > 1e-8:
            cam = (cam - cam_min) / (cam_max - cam_min)
        else:
            cam = torch.zeros_like(cam)
        return cam.cpu()

    def remove_hooks(self):
        self.fwd_hook.remove()
        self.bwd_hook.remove()
```

### 14.3 Two-Phase Training Engine (`src/train.py`)

```python
import os
import json
import time
from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from sklearn.metrics import f1_score, accuracy_score, cohen_kappa_score

from dataset import build_stratified_splits, get_transforms, EuroSATDataset
from model import EuroSATResNet50


def train_one_epoch(
    model: EuroSATResNet50,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: torch.optim.Optimizer,
    scaler: torch.amp.GradScaler,
    device: torch.device,
    frozen_backbone: bool = False,
) -> Tuple[float, float]:
    model.train()
    if frozen_backbone:
        model.set_backbone_bn_eval()

    running_loss = 0.0
    all_preds, all_targets = [], []

    for images, targets in loader:
        images = images.to(device, non_blocking=True)
        targets = targets.to(device, non_blocking=True)

        optimizer.zero_grad(set_to_none=True)

        with torch.amp.autocast(device_type=device.type, enabled=(device.type == "cuda")):
            logits = model(images)
            loss = criterion(logits, targets)

        scaler.scale(loss).backward()
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
        scaler.step(optimizer)
        scaler.update()

        running_loss += loss.item() * images.size(0)
        preds = torch.argmax(logits, dim=1)
        all_preds.append(preds.cpu().numpy())
        all_targets.append(targets.cpu().numpy())

    epoch_loss = running_loss / len(loader.dataset)
    epoch_acc = accuracy_score(np.concatenate(all_targets), np.concatenate(all_preds))
    return epoch_loss, epoch_acc


@torch.no_grad()
def evaluate_epoch(
    model: EuroSATResNet50,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
) -> Dict[str, float]:
    model.eval()
    running_loss = 0.0
    all_preds, all_targets = [], []

    for images, targets in loader:
        images = images.to(device, non_blocking=True)
        targets = targets.to(device, non_blocking=True)

        with torch.amp.autocast(device_type=device.type, enabled=(device.type == "cuda")):
            logits = model(images)
            loss = criterion(logits, targets)

        running_loss += loss.item() * images.size(0)
        preds = torch.argmax(logits, dim=1)
        all_preds.append(preds.cpu().numpy())
        all_targets.append(targets.cpu().numpy())

    y_true = np.concatenate(all_targets)
    y_pred = np.concatenate(all_preds)

    return {
        "loss": running_loss / len(loader.dataset),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, average="macro")),
        "kappa": float(cohen_kappa_score(y_true, y_pred)),
    }


def run_training_pipeline(
    eurosat_root: str = "./data/raw/EuroSAT_RGB",
    splits_dir: str = "./data/splits",
    ckpt_dir: str = "./outputs/checkpoints",
    batch_size: int = 64,
    phase1_epochs: int = 5,
    phase2_epochs: int = 20,
    num_workers: int = 4,
):
    os.makedirs(ckpt_dir, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[INFO] Executing training on device: {device}")

    train_df, val_df, _ = build_stratified_splits(eurosat_root, splits_dir)
    train_tf, eval_tf = get_transforms(img_size=224)

    train_ds = EuroSATDataset(train_df, transform=train_tf)
    val_ds = EuroSATDataset(val_df, transform=eval_tf)

    train_loader = DataLoader(
        train_ds, batch_size=batch_size, shuffle=True, num_workers=num_workers, pin_memory=True
    )
    val_loader = DataLoader(
        val_ds, batch_size=batch_size, shuffle=False, num_workers=num_workers, pin_memory=True
    )

    model = EuroSATResNet50(num_classes=10, dropout_rate=0.4, pretrained=True).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    scaler = torch.amp.GradScaler(enabled=(device.type == "cuda"))

    history = []
    best_macro_f1 = 0.0
    best_ckpt_path = os.path.join(ckpt_dir, "best_resnet50_eurosat.pt")

    # =========================================================================
    # PHASE 1: Frozen Backbone Head Warm-Up
    # =========================================================================
    print("\n--- PHASE 1: Warming up custom classification head (Backbone Frozen) ---")
    model.freeze_backbone()
    optimizer_p1 = torch.optim.AdamW(
        filter(lambda p: p.requires_grad, model.parameters()),
        lr=1e-3,
        weight_decay=1e-2,
    )

    for epoch in range(1, phase1_epochs + 1):
        t0 = time.time()
        tr_loss, tr_acc = train_one_epoch(
            model, train_loader, criterion, optimizer_p1, scaler, device, frozen_backbone=True
        )
        val_metrics = evaluate_epoch(model, val_loader, criterion, device)
        elapsed = time.time() - t0

        print(
            f"[P1 Epoch {epoch:02d}/{phase1_epochs:02d}] ({elapsed:.1f}s) | "
            f"Train Loss: {tr_loss:.4f} Acc: {tr_acc*100:.2f}% | "
            f"Val Loss: {val_metrics['loss']:.4f} Acc: {val_metrics['accuracy']*100:.2f}% "
            f"Macro-F1: {val_metrics['macro_f1']:.4f}"
        )
        history.append({"phase": 1, "epoch": epoch, "train_loss": tr_loss, "train_acc": tr_acc, **val_metrics})

    # =========================================================================
    # PHASE 2: Full Network Differential Fine-Tuning + Cosine Annealing
    # =========================================================================
    print("\n--- PHASE 2: Differential Fine-Tuning Across All 50 Layers ---")
    model.unfreeze_all()
    param_groups = model.get_differential_param_groups(
        lr_early=1e-5, lr_late=1e-4, lr_head=3e-4, weight_decay=1e-2
    )
    optimizer_p2 = torch.optim.AdamW(param_groups)
    scheduler_p2 = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer_p2, T_max=phase2_epochs, eta_min=1e-6
    )

    patience_counter = 0
    early_stop_patience = 7

    for epoch in range(1, phase2_epochs + 1):
        t0 = time.time()
        tr_loss, tr_acc = train_one_epoch(
            model, train_loader, criterion, optimizer_p2, scaler, device, frozen_backbone=False
        )
        val_metrics = evaluate_epoch(model, val_loader, criterion, device)
        scheduler_p2.step()
        elapsed = time.time() - t0

        global_epoch = phase1_epochs + epoch
        print(
            f"[P2 Epoch {global_epoch:02d}/{phase1_epochs+phase2_epochs:02d}] ({elapsed:.1f}s) | "
            f"Train Loss: {tr_loss:.4f} Acc: {tr_acc*100:.2f}% | "
            f"Val Loss: {val_metrics['loss']:.4f} Acc: {val_metrics['accuracy']*100:.2f}% "
            f"Macro-F1: {val_metrics['macro_f1']:.4f}"
        )
        history.append(
            {"phase": 2, "epoch": global_epoch, "train_loss": tr_loss, "train_acc": tr_acc, **val_metrics}
        )

        if val_metrics["macro_f1"] > best_macro_f1:
            best_macro_f1 = val_metrics["macro_f1"]
            patience_counter = 0
            torch.save(
                {
                    "epoch": global_epoch,
                    "model_state_dict": model.state_dict(),
                    "best_macro_f1": best_macro_f1,
                    "val_metrics": val_metrics,
                },
                best_ckpt_path,
            )
            print(f"   --> Saved new best model checkpoint (Macro-F1: {best_macro_f1:.4f})")
        else:
            patience_counter += 1
            if patience_counter >= early_stop_patience:
                print(f"[INFO] Early stopping triggered after {early_stop_patience} epochs without F1 gain.")
                break

    with open(os.path.join(ckpt_dir, "training_history.json"), "w") as f:
        json.dump(history, f, indent=2)

    print(f"\n[COMPLETE] Best Validation Macro-F1: {best_macro_f1:.4f} saved at {best_ckpt_path}")
```

### 14.4 Google Earth Engine Multi-Temporal & Hansen GFW Export Script (`src/gee_pipeline.py`)

```python
import ee

def initialize_gee(project_id: str) -> None:
    """
    Authenticates and initializes Google Earth Engine Python API.
    Run `earthengine authenticate` in terminal prior to first execution.
    """
    try:
        ee.Initialize(project=project_id)
    except Exception:
        ee.Authenticate()
        ee.Initialize(project=project_id)


def mask_s2_clouds(image: ee.Image) -> ee.Image:
    """
    Masks clouds and cloud shadows using Sentinel-2 Scene Classification Layer (SCL)
    and s2cloudless probability band.
    """
    scl = image.select("SCL")
    # Keep valid vegetation (4), bare soil (5), water (6), unclassified (7)
    # Mask saturated (1), dark shadow (2), cloud shadow (3), clouds (8,9,10), snow (11)
    valid_scl = (
        scl.neq(1)
        .And(scl.neq(2))
        .And(scl.neq(3))
        .And(scl.neq(8))
        .And(scl.neq(9))
        .And(scl.neq(10))
        .And(scl.neq(11))
    )
    return image.updateMask(valid_scl).select(["B4", "B3", "B2"])


def export_bi_temporal_study_area(
    aoi_coords: list,
    year_t1: int = 2017,
    year_t2: int = 2024,
    season_start: str = "07-01",
    season_end: str = "09-30",
    utm_crs: str = "EPSG:32720",
    drive_folder: str = "Deforestation_ML_Research",
):
    """
    Exports cloud-free median Sentinel-2 RGB GeoTIFFs at 10m GSD for T1 and T2,
    alongside the official UMD/Hansen Global Forest Change raster at 30m GSD.
    """
    aoi = ee.Geometry.Rectangle(aoi_coords)

    for tag, year in [("T1", year_t1), ("T2", year_t2)]:
        s2_col = (
            ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
            .filterBounds(aoi)
            .filterDate(f"{year}-{season_start}", f"{year}-{season_end}")
            .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 25))
            .map(mask_s2_clouds)
        )

        composite = s2_col.median().clip(aoi).toUint16()

        task = ee.batch.Export.image.toDrive(
            image=composite,
            description=f"Sentinel2_AOI_{tag}_{year}",
            folder=drive_folder,
            fileNamePrefix=f"sentinel2_{tag}_{year}",
            region=aoi,
            scale=10,
            crs=utm_crs,
            maxPixels=1e10,
        )
        task.start()
        print(f"[GEE] Started export task for {tag} ({year}) -> Google Drive/{drive_folder}")

    # Export Hansen Global Forest Change (v1.12) Official Validation Benchmark
    hansen = ee.Image("UMD/hansen/global_forest_change_2024_v1_12").clip(aoi)
    hansen_export = hansen.select(["treecover2000", "lossyear"]).toUint8()

    task_gfw = ee.batch.Export.image.toDrive(
        image=hansen_export,
        description=f"Hansen_GFW_Benchmark_{year_t1}_{year_t2}",
        folder=drive_folder,
        fileNamePrefix=f"hansen_gfw_{year_t1}_{year_t2}",
        region=aoi,
        scale=30,
        crs=utm_crs,
        maxPixels=1e10,
    )
    task_gfw.start()
    print(f"[GEE] Started export task for Hansen/GFW Benchmark -> Google Drive/{drive_folder}")
```

### 14.5 Sliding-Window GeoTIFF Inference & Gap Analysis (`src/change_detection.py`)

```python
import numpy as np
import pandas as pd
import rasterio
from rasterio.warp import reproject, Resampling
import cv2
import torch
import torch.nn.functional as F

from dataset import EUROSAT_CLASSES, CLASS_TO_IDX, IMAGENET_MEAN, IMAGENET_STD
from model import EuroSATResNet50

ANTHROPOGENIC_CLASSES = {
    "AnnualCrop",
    "Pasture",
    "PermanentCrop",
    "Highway",
    "Industrial",
    "Residential",
}
ANTHROPOGENIC_INDICES = [CLASS_TO_IDX[c] for c in ANTHROPOGENIC_CLASSES]
FOREST_IDX = CLASS_TO_IDX["Forest"]


def radiometric_percentile_stretch(img_hwc: np.ndarray, p_low: float = 2.0, p_high: float = 98.0) -> np.ndarray:
    """
    Stretches raw 16-bit Sentinel-2 Surface Reflectance [B4, B3, B2] into
    [0, 255] uint8 matching EuroSAT visual radiometric contrast.
    """
    stretched = np.zeros_like(img_hwc, dtype=np.uint8)
    for b in range(3):
        band = img_hwc[:, :, b].astype(np.float32)
        valid = band[band > 0]
        if len(valid) == 0:
            continue
        lo, hi = np.percentile(valid, [p_low, p_high])
        if hi - lo < 1e-5:
            continue
        norm = np.clip((band - lo) / (hi - lo), 0.0, 1.0)
        stretched[:, :, b] = (norm * 255.0).astype(np.uint8)
    return stretched


@torch.no_grad()
def run_bi_temporal_gap_analysis(
    t1_tif_path: str,
    t2_tif_path: str,
    hansen_tif_path: str,
    checkpoint_path: str,
    year_t1: int = 2017,
    year_t2: int = 2024,
    patch_size: int = 64,
    stride: int = 64,
    conf_threshold: float = 0.70,
    gfw_loss_fraction_thresh: float = 0.20,
    batch_size: int = 128,
) -> pd.DataFrame:
    """
    Executes co-registered bi-temporal ResNet50 inference across T1 and T2 GeoTIFFs,
    aligns with official Hansen/GFW tree-cover loss, and outputs a full tile-level
    geospatial gap analysis table.
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    # 1. Load trained ResNet50 model
    model = EuroSATResNet50(num_classes=10, pretrained=False).to(device)
    ckpt = torch.load(checkpoint_path, map_location=device)
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()

    # 2. Load co-registered Sentinel-2 GeoTIFFs
    with rasterio.open(t1_tif_path) as src1:
        img1_raw = np.transpose(src1.read([1, 2, 3]), (1, 2, 0))  # (H, W, 3)
        profile = src1.profile
        transform_s2 = src1.transform
        crs_s2 = src1.crs

    with rasterio.open(t2_tif_path) as src2:
        img2_raw = np.transpose(src2.read([1, 2, 3]), (1, 2, 0))

    assert img1_raw.shape == img2_raw.shape, "T1 and T2 rasters must have identical pixel dimensions!"
    H, W, _ = img1_raw.shape

    # 3. Reproject Hansen/GFW raster (30m) onto exact Sentinel-2 (10m) grid
    hansen_tc2000_aligned = np.zeros((H, W), dtype=np.uint8)
    hansen_lossyear_aligned = np.zeros((H, W), dtype=np.uint8)

    with rasterio.open(hansen_tif_path) as src_gfw:
        reproject(
            source=rasterio.band(src_gfw, 1),
            destination=hansen_tc2000_aligned,
            src_transform=src_gfw.transform,
            src_crs=src_gfw.crs,
            dst_transform=transform_s2,
            dst_crs=crs_s2,
            resampling=Resampling.nearest,
        )
        reproject(
            source=rasterio.band(src_gfw, 2),
            destination=hansen_lossyear_aligned,
            src_transform=src_gfw.transform,
            src_crs=src_gfw.crs,
            dst_transform=transform_s2,
            dst_crs=crs_s2,
            resampling=Resampling.nearest,
        )

    # 4. Radiometric contrast normalization
    img1_rgb = radiometric_percentile_stretch(img1_raw)
    img2_rgb = radiometric_percentile_stretch(img2_raw)

    mean_t = torch.tensor(IMAGENET_MEAN, device=device).view(1, 3, 1, 1)
    std_t = torch.tensor(IMAGENET_STD, device=device).view(1, 3, 1, 1)

    # 5. Extract grid coordinates
    coords = []
    for r in range(0, H - patch_size + 1, stride):
        for c in range(0, W - patch_size + 1, stride):
            # Skip nodata border tiles
            if np.mean(img1_raw[r : r + patch_size, c : c + patch_size] == 0) > 0.10:
                continue
            coords.append((r, c))

    print(f"[INFO] Running bi-temporal inference on {len(coords)} valid 640m x 640m tiles...")

    # Hansen lossyear encoding: 1 = 2001, ..., 17 = 2017, 24 = 2024
    ly_start = year_t1 - 2000
    ly_end = year_t2 - 2000

    results = []
    for start_idx in range(0, len(coords), batch_size):
        batch_coords = coords[start_idx : start_idx + batch_size]
        batch_t1, batch_t2 = [], []

        for (r, c) in batch_coords:
            p1 = cv2.resize(img1_rgb[r : r + patch_size, c : c + patch_size], (224, 224), interpolation=cv2.INTER_CUBIC)
            p2 = cv2.resize(img2_rgb[r : r + patch_size, c : c + patch_size], (224, 224), interpolation=cv2.INTER_CUBIC)
            batch_t1.append(p1.transpose(2, 0, 1))
            batch_t2.append(p2.transpose(2, 0, 1))

        ten_t1 = (torch.from_numpy(np.stack(batch_t1)).float().to(device) / 255.0 - mean_t) / std_t
        ten_t2 = (torch.from_numpy(np.stack(batch_t2)).float().to(device) / 255.0 - mean_t) / std_t

        probs_t1 = F.softmax(model(ten_t1), dim=1).cpu().numpy()
        probs_t2 = F.softmax(model(ten_t2), dim=1).cpu().numpy()

        for idx, (r, c) in enumerate(batch_coords):
            p1 = probs_t1[idx]
            p2 = probs_t2[idx]

            c1 = int(np.argmax(p1))
            c2 = int(np.argmax(p2))
            conf1 = float(p1[c1])
            conf2 = float(p2[c2])

            dl_defor = int(
                (c1 == FOREST_IDX)
                and (conf1 >= conf_threshold)
                and (c2 in ANTHROPOGENIC_INDICES)
                and (conf2 >= conf_threshold)
            )
            defor_score = float(p1[FOREST_IDX] * np.sum(p2[ANTHROPOGENIC_INDICES]))

            # Compute Official Hansen/GFW statistics inside exact tile footprint
            tc_patch = hansen_tc2000_aligned[r : r + patch_size, c : c + patch_size]
            ly_patch = hansen_lossyear_aligned[r : r + patch_size, c : c + patch_size]

            baseline_forest_mask = (tc_patch >= 30) & ((ly_patch == 0) | (ly_patch > ly_start))
            loss_window_mask = (tc_patch >= 30) & (ly_patch > ly_start) & (ly_patch <= ly_end)

            gfw_loss_fraction = float(np.mean(loss_window_mask))
            gfw_defor = int(gfw_loss_fraction >= gfw_loss_fraction_thresh)

            # Assign Gap Quadrant
            if dl_defor == 1 and gfw_defor == 1:
                quadrant = "Q1_Confirmed_Agreement"
            elif dl_defor == 0 and gfw_defor == 1:
                quadrant = "Q2_GFW_Only_Omission_Gap"
            elif dl_defor == 1 and gfw_defor == 0:
                quadrant = "Q3_DL_Only_Commission_Gap"
            else:
                quadrant = "Q4_Intact_Or_NonForest"

            # Center geographic coordinates (UTM Easting, Northing)
            x_geo, y_geo = rasterio.transform.xy(transform_s2, r + patch_size // 2, c + patch_size // 2)

            results.append({
                "row": r,
                "col": c,
                "utm_x": x_geo,
                "utm_y": y_geo,
                "class_T1": EUROSAT_CLASSES[c1],
                "conf_T1": conf1,
                "class_T2": EUROSAT_CLASSES[c2],
                "conf_T2": conf2,
                "dl_deforestation": dl_defor,
                "dl_defor_score": defor_score,
                "gfw_baseline_forest_frac": float(np.mean(baseline_forest_mask)),
                "gfw_loss_frac": gfw_loss_fraction,
                "gfw_deforestation": gfw_defor,
                "gap_quadrant": quadrant,
                "area_hectares": (patch_size * 10.0) ** 2 / 10000.0,  # 40.96 ha
            })

    df_results = pd.DataFrame(results)
    return df_results
```

---

## 15. Scientific Manuscript Structure, LaTeX Templates & Publication Strategy

### 15.1 Target Publication Venues

Depending on your timeline and academic level, format the manuscript for one of these peer-reviewed or competitive research outlets:

1. **Preprint & Open Science Archive:** **arXiv (`cs.CV` / `physics.ao-ph`)** — Establish immediate timestamped priority and DOI via Zenodo.
2. **Peer-Reviewed Remote Sensing Journals:** *IEEE Geoscience and Remote Sensing Letters* (5-page concise format), *Remote Sensing* (MDPI), or *Journal of Emerging Investigators (JEI)* (specifically peer-reviewed by Harvard/university scientists for high school & undergraduate researchers).
3. **Science Fair & Research Competitions:** Regeneron Science Talent Search (STS), Regeneron International Science and Engineering Fair (ISEF — Earth & Environmental Sciences `EAEV` or Robotics & Intelligent Machines `ROBO`), and Junior Science and Humanities Symposium (JSHS).

### 15.2 Required Figures & Tables Checklist for Publication

Every publishable paper must include **6 core visual/tabular artifacts**:

* **Figure 1 (Methodology Architecture Diagram):** End-to-end schematic showing EuroSAT 10-class input $\rightarrow$ ResNet50 Two-Phase Transfer Learning $\rightarrow$ Co-Registered $T_1/T_2$ Sentinel-2 Sliding Window Inference $\rightarrow$ Transition Matrix & Hansen/GFW Spatial Gap Overlay.
* **Figure 2 (Training Dynamics & Calibration):** 2-panel plot showing (a) Phase 1 & Phase 2 Train/Val Loss and Accuracy curves with the Phase 1 $\rightarrow$ Phase 2 unfreezing boundary marked by a vertical dashed line, and (b) Reliability Diagram comparing uncalibrated vs. Temperature-Scaled confidence bins.
* **Figure 3 (Normalized $10 \times 10$ Confusion Matrix & Grad-CAM Grid):** Annotated confusion matrix on the 2,700-sample test set alongside a $4 \times 3$ Grad-CAM visual grid (`Original RGB`, `Grad-CAM Heatmap`, `Overlay`) for `Forest`, `AnnualCrop`, `Highway`, and `Pasture`.
* **Figure 4 (Bi-Temporal Study Area Land Cover Maps):** Side-by-side spatial maps of the study AOI at $T_1$ and $T_2$ showing classified LULC mosaics and highlighted deforestation fronts.
* **Figure 5 (Four-Quadrant Spatial Gap Map):** Cartographic map color-coding `Q1` (Confirmed Loss), `Q2` (GFW-Only Gap), `Q3` (DL-Only Gap), and `Q4` (Intact), paired with high-resolution zoomed satellite insets explaining specific `Q2` and `Q3` physical causes.
* **Table 1 & Table 2:** Table 1 detailing per-class Test Precision, Recall, $F_1$, and Support; Table 2 detailing the $10 \times 10$ Land Cover Transition Area Matrix (in hectares) and Gap Analysis metrics ($\text{IoU}$, $\text{Dice}$, $\text{McNemar's }\chi^2$, $\text{Moran's }I$).

---

## 16. Comprehensive Troubleshooting, Edge Cases & Methodological Limitations

### 16.1 Transparent Discussion of Limitations (Crucial for Peer Review)

Explicitly acknowledging methodological boundaries strengthens scientific credibility during peer review:

1. **Geographic Domain Shift (Temperate Europe $\rightarrow$ Tropical Biome):** EuroSAT was sampled across 34 European nations, where temperate broadleaf/coniferous forests and European rectilinear agricultural fields differ radiometrically and structurally from tropical lowland rainforests and smallholder slash-and-burn plots. *Mitigation:* Radiometric percentile stretching, $D_4$ augmentation, and confidence thresholding ($\tau_{\text{conf}} \ge 0.70$) suppress out-of-distribution false alarms; future work can incorporate active-learning fine-tuning on locally labeled tropical Sentinel-2 chips (e.g., BigEarthNet or MapBiomas).
2. **Spectral Limitation of 3-Band RGB vs. 13-Band Multispectral:** Using RGB channels omits the Vegetation Red Edge (`B05–B07`) and Short-Wave Infrared (`B11–B12`) bands, which are highly diagnostic of canopy moisture stress and burn scars. *Mitigation:* Spatial context across $640\text{ m} \times 640\text{ m}$ neighborhoods compensates via textural cues (canopy shadow vs. geometric field edges).
3. **Sub-Patch Spatial Resolution ($640\text{ m}$ vs. $30\text{ m}$):** A single $640\text{ m} \times 640\text{ m}$ tile spans $40.96\text{ ha}$. Clearing $<10\text{ ha}$ inside an otherwise intact forest patch may still yield a majority `Forest` classification (`Q2` Omission Gap). *Mitigation:* Strided overlapping inference ($320\text{ m}$ step) increases boundary sensitivity by $4\times$.

### 16.2 Common Failure Modes & Engineering Fixes

| Symptom Observed | Root Cause | Diagnostic Verification | Concrete Technical Fix |
| :--- | :--- | :--- | :--- |
| **Val accuracy stalls at $\sim 88\%$ in Phase 2** | Learning rate too high (`1e-3`) overwriting ImageNet `layer1/layer2` weights | Check gradient norms per layer; early filter visualizations become noisy | Enforce differential LRs (`1e-5` early, `1e-4` late, `3e-4` head) + CosineAnnealingLR |
| **High confusion between `AnnualCrop` & `PermanentCrop`** | Visually similar geometric orchard/field rows at $10\text{ m}$ RGB resolution | Inspect off-diagonal cells $(0, 6)$ and $(6, 0)$ in confusion matrix | Report both fine-grained 10-class accuracy and aggregated `Total Agricultural Expansion` driver metric |
| **Massive false deforestation along rivers** | Seasonal river water level drop exposes sandbars classified as `AnnualCrop` or `Highway` | Overlay `Q3` gap tiles on `River` mask at $T_1$ | Exclude any tile classified as `River` or `SeaLake` at either $T_1$ or $T_2$ from deforestation alerts |
| **All tropical tiles predicted as `SeaLake` or `Industrial`** | Raw 16-bit Sentinel-2 GeoTIFF fed directly without percentile contrast stretching | Inspect pixel histogram of stretched PNG vs. EuroSAT JPG | Apply 2nd–98th percentile per-band contrast stretch (`radiometric_percentile_stretch`) |

---

## 17. AI-Accelerated Engineering Workflow Using Everything Claude Code (ECC)

### 17.1 Overview of the Everything Claude Code (`ECC`) Agent Harness

To execute, debug, test, and harden this entire deep learning and geospatial engineering repository at production quality—even with limited prior software engineering experience—we integrate **Everything Claude Code (`ECC`)** (`github.com/affaan-m/everything-claude-code`, documented at `ecc.tools`).

Rather than functioning as a static prompt template or simple config pack, **ECC operates as a complete agent-harness operating system** compatible with major AI coding environments including **Claude Code, Cursor, Codex, OpenCode, Gemini CLI, and Copilot**. Its architecture provides:

* **72 Specialized Subagent Roles:** Dedicated autonomous engineering personas (including `planner`, `architect`, `tdd-guide`, `code-reviewer`, `security-reviewer`, `build-error-resolver`, `e2e-runner`, and `doc-updater`) that decompose complex research pipelines into verified engineering milestones.
* **261+ Modular Skills & Workflow Commands:** Reusable domain routines covering autonomous loops, test-driven verification, context compaction, multi-session memory persistence, and token-cost optimization.
* **Continuous Instinct & Memory System:** Automatically extracts recurring codebase conventions, geospatial CRS rules, and PyTorch device constraints across sessions so subsequent runs avoid repeated errors.

### 17.2 Repository Architecture & Multi-Harness Support

The `affaan-m/everything-claude-code` repository organizes harness plugins and agent definitions cleanly across supported CLI/IDE runtimes:

```text
everything-claude-code/
├── .claude-plugin/          # Native Claude Code plugin manifest & hooks
├── agents/                  # 72 specialized AI engineering subagent definitions
│   ├── planner.md           # Architectural decomposition & milestone sequencing
│   ├── architect.md         # System design, data flow & PyTorch/GEE interfaces
│   ├── tdd-guide.md         # Test-driven verification & tensor shape assertions
│   ├── code-reviewer.md     # Static analysis, data-leakage & reproducibility audits
│   ├── security-reviewer.md # Credential hygiene (GEE tokens, API keys, path safety)
│   └── build-error-resolver.md # Automated CUDA, GDAL/Rasterio & dependency fixes
├── skills/                  # 261+ domain skills (autonomous loops, verification, memory)
├── commands/                # Slash-command orchestrators (/plan, /tdd, /code-review, /verify)
├── hooks/                   # Pre/post-tool execution guardrails & automated linters
├── contexts/                # Context-window management & compaction profiles
├── cursor/                  # Cursor IDE rules & agent harness integration
├── codex/ & opencode/       # OpenAI Codex & OpenCode harness adapters
└── gemini/                  # Gemini CLI workspace & plugin configuration
```

### 17.3 Installing & Configuring ECC for This Research Project

Initialize the ECC agent harness inside the `deforestation-resnet50-research/` workspace so all specialized agents govern the ML and geospatial codebase:

```bash
# 1. Clone the Everything Claude Code (ECC) repository
git clone https://github.com/affaan-m/everything-claude-code.git ~/.ecc

# 2. Navigate to your deforestation ML research project root
cd ~/deforestation-resnet50-research

# 3. Install ECC rules, agents, skills, and hooks for your target AI coding harness
# For Claude Code:
cp -r ~/.ecc/agents ~/.ecc/skills ~/.ecc/commands ~/.ecc/hooks ./.claude/

# For Cursor IDE:
cp -r ~/.ecc/cursor/* ./.cursor/

# For Gemini CLI:
cp -r ~/.ecc/gemini/* ./.gemini/
```

### 17.4 Mapping ECC's 72 Specialized Engineers to Project Milestones

Use ECC's specialized subagents sequentially across every phase of the research lifecycle to enforce scientific rigor and prevent silent bugs:

| Research Phase | ECC Subagent / Skill | Concrete Engineering Task in This Project | Critical Error Prevented |
| :--- | :--- | :--- | :--- |
| **1. System Architecture** | `planner` + `architect` | Decompose repository into modular `dataset.py`, `model.py`, `train.py`, `gee_pipeline.py`, and `gap_analysis.py` with strict tensor/GeoTIFF contracts. | Monolithic, unmaintainable Jupyter notebooks with tangled state. |
| **2. Data & Leakage Audit** | `tdd-guide` + `verification-loop` | Write automated `pytest` unit tests verifying zero overlap between `train.csv`, `val.csv`, and `test.csv`, plus exact `(B, 3, 224, 224)` tensor shapes and $D_4$ augmentation invariance. | Silent data leakage between validation and test splits inflating accuracy. |
| **3. Dependency & GPU Fixes** | `build-error-resolver` | Automatically resolve version conflicts between `torch`, `torchvision`, `albumentations`, `rasterio`, `GDAL`, and `earthengine-api`. | Broken C++/GDAL bindings or CUDA mixed-precision dtype mismatches. |
| **4. Scientific Code Audit** | `code-reviewer` | Audit two-phase unfreezing logic (`set_backbone_bn_eval()`), differential learning rate groups, and CRS/UTM reprojection alignment (`EPSG:32720`). | Corrupting pretrained BatchNorm running statistics or misaligned `T1`/`T2` pixels. |
| **5. Credential & Data Security** | `security-reviewer` | Scan codebase and git history before GitHub/Zenodo publication to ensure no Google Earth Engine service-account JSON keys or personal paths are exposed. | Accidental exposure of cloud credentials in public research repositories. |
| **6. Paper & Figure Automation** | `doc-updater` + `e2e-runner` | Execute end-to-end evaluation pipeline to auto-populate LaTeX tables (`Table 1`, `Table 2`), 300-DPI Grad-CAM grids, and McNemar/Moran's $I$ statistics. | Transcription typos between Python console logs and manuscript tables. |

### 17.5 Example Agentic Prompts Using ECC Slash Commands

When working inside your ECC-enabled coding environment, trigger multi-agent orchestration directly using natural language paired with ECC workflow commands:

1. **Architecture & Scaffolding (`/plan`):**

   > `/plan Implement the complete EuroSAT ResNet50 two-phase transfer learning pipeline in src/dataset.py, src/model.py, and src/train.py following Section 5–8 of deforestation_ml_research_methodology.md. Enforce deterministic seeding, stratified 80/10/10 splits, and differential learning rates.`
2. **Test-Driven Verification (`/tdd`):**

   > `/tdd Create a comprehensive pytest suite in tests/test_pipeline.py verifying: (1) zero filepath intersection across train/val/test CSVs, (2) frozen backbone parameters during Phase 1, (3) exact UTM coordinate alignment between Sentinel-2 T1/T2 GeoTIFFs and reprojected Hansen GFW rasters.`
3. **Pre-Publication Audit (`/code-review`):**

   > `/code-review Audit src/change_detection.py and src/gap_analysis.py for radiometric percentile-clipping edge cases, nodata cloud mask propagation, and statistical validity of McNemar's test and Moran's I calculations.`