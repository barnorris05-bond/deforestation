"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { QuadrantId } from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { damp, mulberry32 } from "@/utils/math";

interface MonolithData {
  x: number;
  y: number;
  z: number;
  quadrant: QuadrantId;
  heightScale: number;
  phaseOffset: number;
  stripSide: number;
}

function generateGapMonoliths(count: number): MonolithData[] {
  const rand = mulberry32(9724);
  const items: MonolithData[] = [];

  for (let i = 0; i < count; i++) {
    const isLeftBank = i % 2 === 0;
    const row = Math.floor(i / 2);
    const totalRows = Math.max(1, Math.ceil(count / 2));
    const t = row / totalRows;

    const xBase = 4.6 + rand() * 8.4;
    const x = isLeftBank ? -xBase : xBase;
    const z = -42.0 - t * 38.0 + (rand() - 0.5) * 1.4;
    const heightScale = 0.65 + rand() * 0.72;
    const y = -5.5 + (heightScale - 1) * 3.5;

    const r = rand();
    const quadrant: QuadrantId =
      r < 0.25 ? "Q1" : r < 0.48 ? "Q2" : r < 0.72 ? "Q3" : "Q4";

    items.push({
      x,
      y,
      z,
      quadrant,
      heightScale,
      phaseOffset: rand() * Math.PI * 2,
      stripSide: isLeftBank ? 1.13 : -1.13,
    });
  }
  return items;
}

// Pre-allocated math objects (zero allocations inside useFrame)
const _pillarDummy = new THREE.Object3D();
const _stripDummy = new THREE.Object3D();
const _pillarColor = new THREE.Color();
const _stripColor = new THREE.Color();

const _bodyBase = new THREE.Color("#0b1210");
const _bodyMuted = new THREE.Color("#050807");

const _hdrQ1 = new THREE.Color(4.5, 0.25, 0.35); // #FF2A3C Confirmed Loss
const _hdrQ2 = new THREE.Color(3.8, 2.1, 0.22); // #FFB020 Omission Gap
const _hdrQ3 = new THREE.Color(4.4, 0.18, 1.35); // #FF1E56 Early Commission
const _hdrQ4 = new THREE.Color(0.15, 3.5, 1.75); // #00FF88 Intact Canopy

function getQuadrantHdrColor(q: QuadrantId, out: THREE.Color): THREE.Color {
  if (q === "Q1") return out.copy(_hdrQ1);
  if (q === "Q2") return out.copy(_hdrQ2);
  if (q === "Q3") return out.copy(_hdrQ3);
  return out.copy(_hdrQ4);
}

interface GapMonolithMatrixProps {
  isLowPower?: boolean;
}

export default function GapMonolithMatrix({
  isLowPower = false,
}: GapMonolithMatrixProps) {
  const pillarsRef = useRef<THREE.InstancedMesh | null>(null);
  const stripsRef = useRef<THREE.InstancedMesh | null>(null);

  const count = isLowPower ? 64 : 160;
  const monoliths = useMemo(() => generateGapMonoliths(count), [count]);
  const scaleWeights = useMemo(() => new Float32Array(count).fill(1), [count]);

  const pillarGeometry = useMemo(() => new THREE.BoxGeometry(2.2, 18, 2.2), []);
  const stripGeometry = useMemo(() => new THREE.BoxGeometry(0.07, 14, 0.07), []);

  const pillarMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.42,
        metalness: 0.72,
      }),
    []
  );

  const stripMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    const pillarMesh = pillarsRef.current;
    const stripMesh = stripsRef.current;
    if (!pillarMesh || !stripMesh) return;

    for (let i = 0; i < monoliths.length; i++) {
      const m = monoliths[i];
      _pillarDummy.position.set(m.x, m.y, m.z);
      _pillarDummy.rotation.set(0, 0, 0);
      _pillarDummy.scale.set(1, m.heightScale, 1);
      _pillarDummy.updateMatrix();
      pillarMesh.setMatrixAt(i, _pillarDummy.matrix);
      pillarMesh.setColorAt(i, _bodyBase);

      _stripDummy.position.set(m.x + m.stripSide, m.y + 0.8, m.z);
      _stripDummy.rotation.set(0, 0, 0);
      _stripDummy.scale.set(1, m.heightScale, 1);
      _stripDummy.updateMatrix();
      stripMesh.setMatrixAt(i, _stripDummy.matrix);
      getQuadrantHdrColor(m.quadrant, _stripColor);
      stripMesh.setColorAt(i, _stripColor);
    }

    pillarMesh.instanceMatrix.needsUpdate = true;
    stripMesh.instanceMatrix.needsUpdate = true;
    if (pillarMesh.instanceColor) pillarMesh.instanceColor.needsUpdate = true;
    if (stripMesh.instanceColor) stripMesh.instanceColor.needsUpdate = true;
  }, [monoliths]);

  useEffect(() => {
    return () => {
      pillarGeometry.dispose();
      stripGeometry.dispose();
      pillarMaterial.dispose();
      stripMaterial.dispose();
    };
  }, [pillarGeometry, stripGeometry, pillarMaterial, stripMaterial]);

  useFrame((state, delta) => {
    const pillarMesh = pillarsRef.current;
    const stripMesh = stripsRef.current;
    if (!pillarMesh || !stripMesh) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const filter = sceneStore.activeQuadrantFilter;

    for (let i = 0; i < monoliths.length; i++) {
      const m = monoliths[i];
      const isAll = filter === "ALL";
      const isMatch = isAll || filter === m.quadrant;

      const targetBoost = isAll ? 1.0 : isMatch ? 1.32 : 0.42;
      scaleWeights[i] = damp(scaleWeights[i], targetBoost, 6.5, dt);
      const w = scaleWeights[i];

      const effectiveYScale = m.heightScale * w;
      const pulse = 0.88 + 0.16 * Math.sin(t * 1.9 + m.phaseOffset);

      _pillarDummy.position.set(m.x, m.y, m.z);
      _pillarDummy.scale.set(1, effectiveYScale, 1);
      _pillarDummy.updateMatrix();
      pillarMesh.setMatrixAt(i, _pillarDummy.matrix);

      _pillarColor.copy(isMatch ? _bodyBase : _bodyMuted);
      pillarMesh.setColorAt(i, _pillarColor);

      _stripDummy.position.set(m.x + m.stripSide, m.y + 0.8, m.z);
      _stripDummy.scale.set(isMatch && !isAll ? 1.5 : 1.0, effectiveYScale, isMatch && !isAll ? 1.5 : 1.0);
      _stripDummy.updateMatrix();
      stripMesh.setMatrixAt(i, _stripDummy.matrix);

      getQuadrantHdrColor(m.quadrant, _stripColor);
      const emissiveFactor = isAll ? pulse : isMatch ? 1.55 * pulse : 0.16;
      _stripColor.multiplyScalar(emissiveFactor);
      stripMesh.setColorAt(i, _stripColor);
    }

    pillarMesh.instanceMatrix.needsUpdate = true;
    stripMesh.instanceMatrix.needsUpdate = true;
    if (pillarMesh.instanceColor) pillarMesh.instanceColor.needsUpdate = true;
    if (stripMesh.instanceColor) stripMesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        key={`pillars-${count}`}
        ref={pillarsRef}
        args={[pillarGeometry, pillarMaterial, count]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`strips-${count}`}
        ref={stripsRef}
        args={[stripGeometry, stripMaterial, count]}
        frustumCulled={false}
      />
    </group>
  );
}
