"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { sceneStore } from "@/state/sceneStore";
import { clamp, damp, mulberry32 } from "@/utils/math";

interface OrbitalVoxelPoint {
  x: number;
  y: number;
  z: number;
  u: number;
  spectralType: 0 | 1 | 2; // 0 = Obsidian shell, 1 = Bio-Canopy emerald, 2 = Canopy Loss crimson
  scale: number;
}

function generateOrbitalScanPoints(count: number): OrbitalVoxelPoint[] {
  const rand = mulberry32(4201);
  const points: OrbitalVoxelPoint[] = [];
  const majorR = 3.35;
  const minorR = 1.08;

  for (let i = 0; i < count; i++) {
    const isSwathBeam = i > count * 0.86;
    if (!isSwathBeam) {
      const u = rand() * Math.PI * 2;
      const v = rand() * Math.PI * 2;
      const rDist = Math.pow(rand(), 0.65) * minorR;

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
      const t = rand();
      const spread = (rand() - 0.5) * 0.85;
      const x = 1.75 + t * 2.5 + spread;
      const y = -1.75 - t * 2.5 - spread * 0.5;
      const z = (rand() - 0.5) * 1.1;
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

// Pre-allocated math objects (zero allocations inside useFrame)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _baseObsidian = new THREE.Color("#0e1412");
const _baseEmerald = new THREE.Color(0.12, 2.75, 1.35);
const _baseCrimson = new THREE.Color(4.4, 0.28, 0.38);
const _rayNdc = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _cursorWorld = new THREE.Vector3();
const _localCursor = new THREE.Vector3();
const _repelOffset = new THREE.Vector3();

interface CanopyGlobeVoxelsProps {
  isLowPower?: boolean;
}

export default function CanopyGlobeVoxels({
  isLowPower = false,
}: CanopyGlobeVoxelsProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const count = isLowPower ? 1120 : 2800;

  const points = useMemo(() => generateOrbitalScanPoints(count), [count]);
  const geometry = useMemo(() => new THREE.BoxGeometry(0.15, 0.15, 0.15), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      _dummy.position.set(pt.x, pt.y, pt.z);
      _dummy.rotation.set(pt.u * 0.5, pt.u, 0);
      _dummy.scale.setScalar(pt.scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);

      if (pt.spectralType === 2) _color.copy(_baseCrimson);
      else if (pt.spectralType === 1) _color.copy(_baseEmerald);
      else _color.copy(_baseObsidian);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [points]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (!group || !mesh) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Subtle orbital rotation + pointer tilt
    group.rotation.z = t * 0.085;
    group.rotation.x = damp(
      group.rotation.x,
      0.22 - sceneStore.pointer.y * 0.14,
      5,
      dt
    );
    group.rotation.y = damp(
      group.rotation.y,
      -0.15 + sceneStore.pointer.x * 0.18,
      5,
      dt
    );

    // Project pointer onto z = 0 orbital plane for raycast repulsion
    let repulsionActive = false;
    if (sceneStore.scrollProgress < 0.35) {
      _rayNdc.set(sceneStore.pointer.x, sceneStore.pointer.y, 0.5);
      _rayNdc.unproject(state.camera);
      _rayDir.copy(_rayNdc).sub(state.camera.position).normalize();
      if (Math.abs(_rayDir.z) > 1e-4) {
        const dist = -state.camera.position.z / _rayDir.z;
        if (dist > 0 && dist < 40) {
          _cursorWorld
            .copy(state.camera.position)
            .addScaledVector(_rayDir, dist);
          _localCursor.copy(_cursorWorld);
          group.worldToLocal(_localCursor);
          repulsionActive = true;
        }
      }
    }

    const scanAngle = (t * 1.35) % (Math.PI * 2);

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      let angleDiff = Math.abs(pt.u - scanAngle);
      if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
      const scanPulse = Math.max(0, 1 - angleDiff / 0.55);

      let px = pt.x;
      let py = pt.y;
      let pz = pt.z;
      let cursorBoost = 1.0;

      if (repulsionActive) {
        const dx = px - _localCursor.x;
        const dy = py - _localCursor.y;
        const dz = pz - _localCursor.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 4.84 && distSq > 1e-5) {
          // 2.2^2 = 4.84
          const d = Math.sqrt(distSq);
          const falloff = 1 - d / 2.2;
          const push = falloff * 0.85;
          _repelOffset.set(dx / d, dy / d, dz / d).multiplyScalar(push);
          px += _repelOffset.x;
          py += _repelOffset.y;
          pz += _repelOffset.z;
          cursorBoost = 1 + falloff * 0.75; // up to 1.75x emissive boost
        }
      }

      const pulseScale = pt.scale * (1 + scanPulse * 0.42 + (cursorBoost - 1) * 0.35);
      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(pt.u * 0.5 + scanPulse * 0.4, pt.u, t * 0.25);
      _dummy.scale.setScalar(clamp(pulseScale, 0.2, 2.2));
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);

      if (pt.spectralType === 2) _color.copy(_baseCrimson);
      else if (pt.spectralType === 1) _color.copy(_baseEmerald);
      else _color.copy(_baseObsidian);

      const intensity = (1 + scanPulse * 0.85) * cursorBoost;
      _color.multiplyScalar(intensity);
      mesh.setColorAt(i, _color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      <instancedMesh
        key={count}
        ref={meshRef}
        args={[geometry, material, count]}
        frustumCulled={false}
      />
    </group>
  );
}
