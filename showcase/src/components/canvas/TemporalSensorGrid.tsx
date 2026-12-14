"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { sceneStore } from "@/state/sceneStore";
import { damp, mulberry32 } from "@/utils/math";

interface SensorSlabData {
  x: number;
  y: number;
  z: number;
  angle: number;
  radius: number;
  spectralGroup: 0 | 1 | 2 | 3; // 0 = Emerald, 1 = Amber, 2 = Crimson, 3 = Cyan
  phaseOffset: number;
  baseScale: number;
}

function generateTensorSlabs(count: number): SensorSlabData[] {
  const rand = mulberry32(8421);
  const items: SensorSlabData[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const z = -16.5 - t * 18.0 + (rand() - 0.5) * 0.8;
    const angle = i * 2.39996 + rand() * 0.25; // Golden-angle spiral tunnel
    const radius = 4.2 + rand() * 4.3;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    // Weight distribution across EuroSAT spectral groups
    const r = rand();
    const spectralGroup: 0 | 1 | 2 | 3 =
      r < 0.28 ? 0 : r < 0.58 ? 1 : r < 0.85 ? 2 : 3;

    items.push({
      x,
      y,
      z,
      angle,
      radius,
      spectralGroup,
      phaseOffset: rand() * Math.PI * 2,
      baseScale: 0.78 + rand() * 0.42,
    });
  }
  return items;
}

// Pre-allocated math objects (zero allocations inside useFrame)
const _slabDummy = new THREE.Object3D();
const _coreDummy = new THREE.Object3D();
const _tileColor = new THREE.Color();
const _coreColor = new THREE.Color();

const _shellEmerald = new THREE.Color("#0b291c");
const _shellAmber = new THREE.Color("#2b1f09");
const _shellCrimson = new THREE.Color("#2e0a11");
const _shellCyan = new THREE.Color("#082329");

const _hdrEmerald = new THREE.Color(0.15, 3.3, 1.75);
const _hdrAmber = new THREE.Color(3.6, 2.0, 0.25);
const _hdrCrimson = new THREE.Color(4.2, 0.28, 0.42);
const _hdrCyan = new THREE.Color(0.2, 2.6, 3.6);

const _rayNdc = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _cursorWorld = new THREE.Vector3();
const _localCursor = new THREE.Vector3();

interface TemporalSensorGridProps {
  isLowPower?: boolean;
}

export default function TemporalSensorGrid({
  isLowPower = false,
}: TemporalSensorGridProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const slabsRef = useRef<THREE.InstancedMesh | null>(null);
  const coresRef = useRef<THREE.InstancedMesh | null>(null);

  const count = isLowPower ? 144 : 360;
  const slabs = useMemo(() => generateTensorSlabs(count), [count]);

  const slabGeometry = useMemo(() => new THREE.BoxGeometry(0.88, 0.88, 0.24), []);
  const coreGeometry = useMemo(() => new THREE.BoxGeometry(0.42, 0.42, 0.34), []);

  const slabMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.32,
        metalness: 0.65,
      }),
    []
  );

  const coreMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    const slabMesh = slabsRef.current;
    const coreMesh = coresRef.current;
    if (!slabMesh || !coreMesh) return;

    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i];
      _slabDummy.position.set(s.x, s.y, s.z);
      _slabDummy.lookAt(0, 0, s.z);
      _slabDummy.scale.setScalar(s.baseScale);
      _slabDummy.updateMatrix();
      slabMesh.setMatrixAt(i, _slabDummy.matrix);

      _coreDummy.position.set(s.x, s.y, s.z);
      _coreDummy.lookAt(0, 0, s.z);
      _coreDummy.scale.setScalar(s.baseScale);
      _coreDummy.updateMatrix();
      coreMesh.setMatrixAt(i, _coreDummy.matrix);

      if (s.spectralGroup === 0) {
        _tileColor.copy(_shellEmerald);
        _coreColor.copy(_hdrEmerald);
      } else if (s.spectralGroup === 1) {
        _tileColor.copy(_shellAmber);
        _coreColor.copy(_hdrAmber);
      } else if (s.spectralGroup === 2) {
        _tileColor.copy(_shellCrimson);
        _coreColor.copy(_hdrCrimson);
      } else {
        _tileColor.copy(_shellCyan);
        _coreColor.copy(_hdrCyan);
      }

      slabMesh.setColorAt(i, _tileColor);
      coreMesh.setColorAt(i, _coreColor);
    }

    slabMesh.instanceMatrix.needsUpdate = true;
    coreMesh.instanceMatrix.needsUpdate = true;
    if (slabMesh.instanceColor) slabMesh.instanceColor.needsUpdate = true;
    if (coreMesh.instanceColor) coreMesh.instanceColor.needsUpdate = true;
  }, [slabs]);

  useEffect(() => {
    return () => {
      slabGeometry.dispose();
      coreGeometry.dispose();
      slabMaterial.dispose();
      coreMaterial.dispose();
    };
  }, [slabGeometry, coreGeometry, slabMaterial, coreMaterial]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    const slabMesh = slabsRef.current;
    const coreMesh = coresRef.current;
    if (!group || !slabMesh || !coreMesh) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    group.rotation.z = damp(
      group.rotation.z,
      t * 0.03 + sceneStore.pointer.x * 0.06,
      3.5,
      dt
    );

    // Project cursor onto active Act 2 tunnel plane (z = -24) when in Act 2 range
    let repulsionActive = false;
    if (sceneStore.scrollProgress > 0.16 && sceneStore.scrollProgress < 0.62) {
      _rayNdc.set(sceneStore.pointer.x, sceneStore.pointer.y, 0.5);
      _rayNdc.unproject(state.camera);
      _rayDir.copy(_rayNdc).sub(state.camera.position).normalize();
      if (Math.abs(_rayDir.z) > 1e-4) {
        const dist = (-24 - state.camera.position.z) / _rayDir.z;
        if (dist > 0 && dist < 45) {
          _cursorWorld
            .copy(state.camera.position)
            .addScaledVector(_rayDir, dist);
          _localCursor.copy(_cursorWorld);
          group.worldToLocal(_localCursor);
          repulsionActive = true;
        }
      }
    }

    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i];
      const ndviPulse = 0.72 + 0.28 * Math.sin(t * 1.8 + s.phaseOffset);
      let px = s.x;
      let py = s.y;
      let pz = s.z + Math.sin(t * 0.9 + s.phaseOffset) * 0.22;
      let cursorBoost = 1.0;

      if (repulsionActive) {
        const dx = px - _localCursor.x;
        const dy = py - _localCursor.y;
        const dz = (pz - _localCursor.z) * 0.45;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 4.84 && distSq > 1e-5) {
          const d = Math.sqrt(distSq);
          const falloff = 1 - d / 2.2;
          const push = falloff * 1.15;
          px += (dx / d) * push;
          py += (dy / d) * push;
          cursorBoost = 1 + falloff * 0.75; // up to 1.75x emissive boost
        }
      }

      _slabDummy.position.set(px, py, pz);
      _slabDummy.lookAt(0, 0, pz);
      _slabDummy.scale.setScalar(s.baseScale * (1 + (cursorBoost - 1) * 0.18));
      _slabDummy.updateMatrix();
      slabMesh.setMatrixAt(i, _slabDummy.matrix);

      _coreDummy.position.set(px, py, pz);
      _coreDummy.lookAt(0, 0, pz);
      _coreDummy.scale.set(
        s.baseScale * (0.85 + ndviPulse * 0.25),
        s.baseScale * (0.85 + ndviPulse * 0.25),
        s.baseScale * (0.9 + ndviPulse * 0.5)
      );
      _coreDummy.updateMatrix();
      coreMesh.setMatrixAt(i, _coreDummy.matrix);

      if (s.spectralGroup === 0) _coreColor.copy(_hdrEmerald);
      else if (s.spectralGroup === 1) _coreColor.copy(_hdrAmber);
      else if (s.spectralGroup === 2) _coreColor.copy(_hdrCrimson);
      else _coreColor.copy(_hdrCyan);

      _coreColor.multiplyScalar((0.75 + ndviPulse * 0.45) * cursorBoost);
      coreMesh.setColorAt(i, _coreColor);
    }

    slabMesh.instanceMatrix.needsUpdate = true;
    coreMesh.instanceMatrix.needsUpdate = true;
    if (coreMesh.instanceColor) coreMesh.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={groupRef}>
      <instancedMesh
        key={`slabs-${count}`}
        ref={slabsRef}
        args={[slabGeometry, slabMaterial, count]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`cores-${count}`}
        ref={coresRef}
        args={[coreGeometry, coreMaterial, count]}
        frustumCulled={false}
      />
    </group>
  );
}
