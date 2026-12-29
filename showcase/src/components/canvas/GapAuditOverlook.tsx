"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { QuadrantId } from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { damp, mulberry32 } from "@/utils/math";

interface GapAuditOverlookProps {
  isLowPower?: boolean;
}

interface PedestalData {
  x: number;
  z: number;
  quadrant: QuadrantId;
  baseHeight: number;
  phase: number;
}

function generateSurveyPedestals(count: number): PedestalData[] {
  const rand = mulberry32(5794);
  const items: PedestalData[] = [];
  const cols = Math.round(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const spacing = 1.45;

  for (let i = 0; i < count; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = (c - (cols - 1) / 2) * spacing;
    const z = (r - (rows - 1) / 2) * spacing;

    // Arrange cleanly into 4 spatial benchmark sectors (Q1-Q4)
    const quadrant: QuadrantId =
      x < 0 && z < 0
        ? "Q1"
        : x >= 0 && z < 0
          ? "Q2"
          : x < 0 && z >= 0
            ? "Q3"
            : "Q4";

    const heightBase =
      quadrant === "Q1"
        ? 1.55
        : quadrant === "Q2"
          ? 2.15
          : quadrant === "Q3"
            ? 1.35
            : 0.72;

    items.push({
      x,
      z,
      quadrant,
      baseHeight: heightBase + rand() * 0.75,
      phase: rand() * Math.PI * 2,
    });
  }
  return items;
}

// Pre-allocated math objects
const _colDummy = new THREE.Object3D();
const _capDummy = new THREE.Object3D();
const _colColor = new THREE.Color();
const _capColor = new THREE.Color();

const _slateBase = new THREE.Color("#1A2429");
const _slateMuted = new THREE.Color("#11181C");

const _hdrQ1 = new THREE.Color(3.2, 1.60, 1.15); // #D46A4C Consensus Loss
const _hdrQ2 = new THREE.Color(3.5, 1.70, 1.20); // #D46A4C Unreported Frontier
const _hdrQ3 = new THREE.Color(2.9, 2.20, 1.00); // #D4A359 Dry-Soil Ochre
const _hdrQ4 = new THREE.Color(0.58, 1.45, 0.94); // #85B294 Stable Lichen Canopy

function getSectorHdr(q: QuadrantId, out: THREE.Color): THREE.Color {
  if (q === "Q1") return out.copy(_hdrQ1);
  if (q === "Q2") return out.copy(_hdrQ2);
  if (q === "Q3") return out.copy(_hdrQ3);
  return out.copy(_hdrQ4);
}

export default function GapAuditOverlook({
  isLowPower = false,
}: GapAuditOverlookProps) {
  const columnsRef = useRef<THREE.InstancedMesh | null>(null);
  const capsRef = useRef<THREE.InstancedMesh | null>(null);

  const count = isLowPower ? 64 : 144;
  const pedestals = useMemo(() => generateSurveyPedestals(count), [count]);
  const heightWeights = useMemo(() => new Float32Array(count).fill(1), [count]);

  const colGeo = useMemo(() => new THREE.BoxGeometry(1.12, 1.0, 1.12), []);
  const capGeo = useMemo(() => new THREE.BoxGeometry(1.14, 0.06, 1.14), []);
  const gridRingGeo = useMemo(() => new THREE.RingGeometry(10.5, 10.65, 64), []);

  const colMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#eef2f0",
        roughness: 0.45,
        metalness: 0.65,
      }),
    []
  );

  const capMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#eef2f0",
        toneMapped: false,
      }),
    []
  );

  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#85B294",
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      }),
    []
  );

  useEffect(() => {
    return () => {
      colGeo.dispose();
      capGeo.dispose();
      gridRingGeo.dispose();
      colMat.dispose();
      capMat.dispose();
      ringMat.dispose();
    };
  }, [colGeo, capGeo, gridRingGeo, colMat, capMat, ringMat]);

  useFrame((state, delta) => {
    const colMesh = columnsRef.current;
    const capMesh = capsRef.current;
    if (!colMesh || !capMesh) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const filter = sceneStore.activeQuadrantFilter;
    const motionScale = sceneStore.prefersReducedMotion ? 0 : 1;

    for (let i = 0; i < pedestals.length; i++) {
      const p = pedestals[i];
      const isAll = filter === "ALL";
      const isMatch = isAll || filter === p.quadrant;

      const targetWeight = isAll ? 1.0 : isMatch ? 1.45 : 0.35;
      heightWeights[i] = damp(heightWeights[i], targetWeight, 6.0, dt);

      const h = p.baseHeight * heightWeights[i];
      const pulse = 0.85 + 0.15 * Math.sin(t * 1.6 * motionScale + p.phase);

      _colDummy.position.set(p.x, h * 0.5, p.z);
      _colDummy.scale.set(1, h, 1);
      _colDummy.updateMatrix();
      colMesh.setMatrixAt(i, _colDummy.matrix);
      colMesh.setColorAt(i, _colColor.copy(isMatch ? _slateBase : _slateMuted));

      _capDummy.position.set(p.x, h + 0.04, p.z);
      _capDummy.scale.setScalar(1);
      _capDummy.updateMatrix();
      capMesh.setMatrixAt(i, _capDummy.matrix);

      getSectorHdr(p.quadrant, _capColor);
      _capColor.multiplyScalar(isAll ? pulse * 0.85 : isMatch ? 1.45 * pulse : 0.15);
      capMesh.setColorAt(i, _capColor);
    }

    colMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    if (colMesh.instanceColor) colMesh.instanceColor.needsUpdate = true;
    if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
  });

  return (
    <group position={[0, -1.5, -54]}>
      <instancedMesh
        key={`overlook-cols-${count}`}
        ref={columnsRef}
        args={[colGeo, colMat, count]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`overlook-caps-${count}`}
        ref={capsRef}
        args={[capGeo, capMat, count]}
        frustumCulled={false}
      />
      {/* Orbital Survey Perimeter Ring */}
      <mesh
        geometry={gridRingGeo}
        material={ringMat}
        position={[0, 0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </group>
  );
}
