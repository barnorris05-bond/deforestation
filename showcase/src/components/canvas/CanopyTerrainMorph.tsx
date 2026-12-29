"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { QuadrantId } from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { clamp, damp, mulberry32 } from "@/utils/math";

interface CanopyTerrainMorphProps {
  isLowPower?: boolean;
}

interface CanopyInstanceData {
  x: number;
  y: number;
  z: number;
  isClearing: boolean;
  quadrant: QuadrantId;
  baseScale: number;
  threshold: number;
  colorVariant: number;
}

function terrainHeight(x: number, z: number): number {
  const ridge =
    Math.sin(x * 0.28) * Math.cos(z * 0.28) * 1.35 +
    Math.sin(x * 0.68 + z * 0.52) * 0.34;
  // Carve subtle Amazonian river meander channel
  const riverCenter = Math.sin(z * 0.24) * 3.2 - 1.5;
  const distRiver = Math.abs(x - riverCenter);
  const riverCarve = Math.exp(-(distRiver * distRiver) / 1.8) * 0.95;
  return ridge - riverCarve;
}

const TERRAIN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying float vElevation;

  void main() {
    vLocalPos = position;
    vElevation = position.y;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const TERRAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uMorphProgress;
  uniform float uFilterMode; // 0=ALL, 1=Q1, 2=Q2, 3=Q3, 4=Q4
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;
  varying vec3 vLocalPos;
  varying float vElevation;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  void main() {
    float x = vLocalPos.x;
    float z = vLocalPos.z;

    // River meander mask
    float riverCenter = sin(z * 0.24) * 3.2 - 1.5;
    float riverDist = abs(x - riverCenter);
    float riverMask = smoothstep(1.35, 0.35, riverDist);

    // Deterministic frontier clearing pockets (Q1 consensus & Q2 unreported)
    float dQ2A = length(vec2(x - 3.6, z + 1.8));
    float dQ1B = length(vec2(x + 4.4, z - 2.6));
    float dQ3C = length(vec2(x - 0.6, z - 5.2));

    float maskQ2 = smoothstep(4.2, 2.3, dQ2A);
    float maskQ1 = smoothstep(3.6, 1.9, dQ1B);
    float maskQ3 = smoothstep(2.8, 1.3, dQ3C);
    float clearingMask = clamp(max(max(maskQ2, maskQ1), maskQ3), 0.0, 1.0);

    // Base intact forest floor vs. cleared agricultural / soil surface
    vec3 forestFloor = mix(vec3(0.035, 0.065, 0.06), vec3(0.10, 0.20, 0.16), smoothstep(-0.8, 1.4, vElevation));
    vec3 riverColor = vec3(0.16, 0.27, 0.32);

    // Agricultural grid lines inside cleared polygons
    float gridX = smoothstep(0.92, 1.0, abs(cos(x * 3.1)));
    float gridZ = smoothstep(0.92, 1.0, abs(cos(z * 3.1)));
    float agGrid = max(gridX, gridZ) * 0.45;

    vec3 clearedSoil = mix(vec3(0.30, 0.16, 0.07), vec3(0.62, 0.32, 0.15), agGrid);
    if (maskQ2 > 0.35) {
      clearedSoil = mix(clearedSoil, vec3(0.72, 0.30, 0.22), 0.45);
    }

    float localMorph = smoothstep(0.05, 0.85, uMorphProgress) * clearingMask;
    vec3 baseCol = mix(forestFloor, clearedSoil, localMorph);
    baseCol = mix(baseCol, riverColor, riverMask * 0.82);

    // Subtle cartographic contour isolines
    float contour = smoothstep(0.94, 1.0, abs(sin(vElevation * 9.0)));
    baseCol += vec3(0.22, 0.38, 0.29) * contour * 0.18;

    // Optional quadrant highlight pulse
    if (uFilterMode > 0.5 && uFilterMode < 1.5) {
      baseCol += vec3(0.83, 0.36, 0.28) * maskQ1 * 0.35;
    } else if (uFilterMode >= 1.5 && uFilterMode < 2.5) {
      baseCol += vec3(0.90, 0.42, 0.32) * maskQ2 * 0.35;
    } else if (uFilterMode >= 2.5 && uFilterMode < 3.5) {
      baseCol += vec3(0.83, 0.60, 0.30) * maskQ3 * 0.35;
    }

    // Cursor proximity telemetry ring
    if (uPointerActive > 0.5) {
      float pDist = length(vec2(x - uPointerLocal.x, z - uPointerLocal.z));
      float pRing = smoothstep(0.18, 0.0, abs(pDist - 2.6));
      baseCol += vec3(0.55, 0.75, 0.65) * pRing * 0.45;
    }

    // Soft outer perimeter fade into #11181c Cartographic Slate void
    float edgeFade = smoothstep(15.0, 11.2, max(abs(x), abs(z)));
    vec3 finalCol = mix(vec3(0.067, 0.094, 0.110), baseCol, edgeFade);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

// Pre-allocated math objects (zero allocations inside useFrame)
const _dummy = new THREE.Object3D();
const _beaconDummy = new THREE.Object3D();
const _color = new THREE.Color();
const _rayNdc = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _cursorWorld = new THREE.Vector3();
const _localCursor = new THREE.Vector3();

const _canopyA = new THREE.Color(0.52, 0.70, 0.58); // #85B294 Lichen Canopy
const _canopyB = new THREE.Color(0.40, 0.56, 0.45); // #668E74 Deep Lichen
const _canopyC = new THREE.Color(0.64, 0.78, 0.69); // #A3C7AF Pale Sage

const _hdrQ1 = new THREE.Color(3.3, 1.66, 1.19); // #D46A4C Consensus Loss
const _hdrQ2 = new THREE.Color(3.6, 1.80, 1.25); // #D46A4C Unreported Frontier Clearing
const _hdrQ3 = new THREE.Color(3.0, 2.25, 0.95); // #D4A359 Dry-Soil Ochre Early Commission

export default function CanopyTerrainMorph({
  isLowPower = false,
}: CanopyTerrainMorphProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const canopyRef = useRef<THREE.InstancedMesh | null>(null);
  const beaconRef = useRef<THREE.InstancedMesh | null>(null);

  const count = isLowPower ? 900 : 2400;

  const { terrainGeo, instances } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(30, 30, 128, 128);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }
    geo.computeVertexNormals();

    const rand = mulberry32(2024);
    const items: CanopyInstanceData[] = [];

    for (let i = 0; i < count; i++) {
      // Keep trees outside the main river channel for realism
      let x = (rand() - 0.5) * 26.5;
      const z = (rand() - 0.5) * 26.5;
      const riverCenter = Math.sin(z * 0.24) * 3.2 - 1.5;
      if (Math.abs(x - riverCenter) < 1.15) {
        x += x >= riverCenter ? 1.4 : -1.4;
      }

      const y = terrainHeight(x, z);
      const dQ2A = Math.hypot(x - 3.6, z + 1.8);
      const dQ1B = Math.hypot(x + 4.4, z - 2.6);
      const dQ3C = Math.hypot(x - 0.6, z - 5.2);

      const isQ2 = dQ2A < 3.6;
      const isQ1 = dQ1B < 3.1;
      const isQ3 = dQ3C < 2.2;
      const isClearing = isQ2 || isQ1 || isQ3;

      const quadrant: QuadrantId = isQ2
        ? "Q2"
        : isQ1
          ? "Q1"
          : isQ3
            ? "Q3"
            : "Q4";

      items.push({
        x,
        y,
        z,
        isClearing,
        quadrant,
        baseScale: 0.52 + rand() * 0.62,
        threshold: 0.32 + rand() * 0.22,
        colorVariant: i % 3,
      });
    }

    return { terrainGeo: geo, instances: items };
  }, [count]);

  const canopyGeometry = useMemo(() => new THREE.ConeGeometry(0.36, 0.9, 5), []);
  const beaconGeometry = useMemo(() => new THREE.BoxGeometry(0.65, 1.0, 0.65), []);

  const terrainUniforms = useMemo(
    () => ({
      uMorphProgress: { value: 0 },
      uFilterMode: { value: 0 },
      uPointerLocal: { value: new THREE.Vector3() },
      uPointerActive: { value: 0 },
    }),
    []
  );

  const terrainMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: terrainUniforms,
        vertexShader: TERRAIN_VERTEX_SHADER,
        fragmentShader: TERRAIN_FRAGMENT_SHADER,
      }),
    [terrainUniforms]
  );

  const wireMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#85B294",
        wireframe: true,
        transparent: true,
        opacity: 0.08,
      }),
    []
  );

  const canopyMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#eef2f0",
        roughness: 0.55,
        metalness: 0.08,
      }),
    []
  );

  const beaconMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#eef2f0",
        wireframe: true,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    const canopy = canopyRef.current;
    const beacon = beaconRef.current;
    if (!canopy || !beacon) return;

    for (let i = 0; i < instances.length; i++) {
      const item = instances[i];
      if (item.colorVariant === 0) _color.copy(_canopyA);
      else if (item.colorVariant === 1) _color.copy(_canopyB);
      else _color.copy(_canopyC);
      canopy.setColorAt(i, _color);

      if (item.quadrant === "Q2") _color.copy(_hdrQ2);
      else if (item.quadrant === "Q1") _color.copy(_hdrQ1);
      else if (item.quadrant === "Q3") _color.copy(_hdrQ3);
      else _color.setRGB(0, 0, 0);
      beacon.setColorAt(i, _color);
    }

    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    if (beacon.instanceColor) beacon.instanceColor.needsUpdate = true;
  }, [instances]);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      canopyGeometry.dispose();
      beaconGeometry.dispose();
      terrainMaterial.dispose();
      wireMaterial.dispose();
      canopyMaterial.dispose();
      beaconMaterial.dispose();
    };
  }, [
    terrainGeo,
    canopyGeometry,
    beaconGeometry,
    terrainMaterial,
    wireMaterial,
    canopyMaterial,
    beaconMaterial,
  ]);

  useFrame((state) => {
    const canopy = canopyRef.current;
    const beacon = beaconRef.current;
    const group = groupRef.current;
    if (!canopy || !beacon || !group) return;

    const p = sceneStore.smoothProgress;
    const t = state.clock.elapsedTime;
    const morphProgress = clamp((p - 0.32) / 0.36, 0, 1);
    sceneStore.morphProgress = morphProgress;

    terrainUniforms.uMorphProgress.value = morphProgress;

    const filter = sceneStore.activeQuadrantFilter;
    terrainUniforms.uFilterMode.value =
      filter === "Q1" ? 1 : filter === "Q2" ? 2 : filter === "Q3" ? 3 : filter === "Q4" ? 4 : 0;

    // Project pointer onto terrain plane (y = -1.6) during Acts 02-03
    let pointerActive = false;
    if (p > 0.18 && p < 0.78) {
      _rayNdc.set(sceneStore.pointer.x, sceneStore.pointer.y, 0.5);
      _rayNdc.unproject(state.camera);
      _rayDir.copy(_rayNdc).sub(state.camera.position).normalize();
      if (Math.abs(_rayDir.y) > 1e-4) {
        const dist = (-1.6 - state.camera.position.y) / _rayDir.y;
        if (dist > 0 && dist < 50) {
          _cursorWorld
            .copy(state.camera.position)
            .addScaledVector(_rayDir, dist);
          _localCursor.copy(_cursorWorld);
          group.worldToLocal(_localCursor);
          terrainUniforms.uPointerLocal.value.copy(_localCursor);
          pointerActive = true;
        }
      }
    }
    terrainUniforms.uPointerActive.value = pointerActive ? 1.0 : 0.0;

    const motionScale = sceneStore.prefersReducedMotion ? 0 : 1;

    for (let i = 0; i < instances.length; i++) {
      const item = instances[i];

      const lossFactor = item.isClearing
        ? clamp((p - item.threshold) / 0.14, 0, 1)
        : 0;

      // Hover proximity inspection
      let hoverBoost = 0;
      if (pointerActive) {
        const dx = item.x - _localCursor.x;
        const dz = item.z - _localCursor.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 12.96) {
          // 3.6^2 = 12.96
          hoverBoost = 1 - Math.sqrt(dSq) / 3.6;
        }
      }

      // Shrink canopy crowns inside clearing zones as T1 -> T2 progresses
      const canopyScale = item.baseScale * (1 - lossFactor * 0.94);
      _dummy.position.set(item.x, item.y + canopyScale * 0.36, item.z);
      _dummy.rotation.set(0, item.x + t * 0.04 * motionScale, 0);
      _dummy.scale.set(
        canopyScale,
        canopyScale * (1.28 + hoverBoost * 0.18),
        canopyScale
      );
      _dummy.updateMatrix();
      canopy.setMatrixAt(i, _dummy.matrix);

      // Update canopy color subtly near cursor
      if (item.colorVariant === 0) _color.copy(_canopyA);
      else if (item.colorVariant === 1) _color.copy(_canopyB);
      else _color.copy(_canopyC);
      if (hoverBoost > 0.02) {
        _color.multiplyScalar(1 + hoverBoost * 0.55);
      }
      canopy.setColorAt(i, _color);

      // Calibrated ResNet50 (T = 0.5794) wireframe bounding beacons rising from cleared patches
      const isSelected = filter === "ALL" || filter === item.quadrant;
      if (item.isClearing && lossFactor > 0.04 && (i % 3 === 0)) {
        const filterScale = isSelected ? 1.0 : 0.25;
        const beamH = lossFactor * (1.9 + hoverBoost * 0.95) * filterScale;
        _beaconDummy.position.set(item.x, item.y + beamH * 0.5, item.z);
        _beaconDummy.rotation.set(0, t * 0.25 * motionScale + item.x, 0);
        _beaconDummy.scale.set(0.65, Math.max(0.05, beamH), 0.65);
        _beaconDummy.updateMatrix();
        beacon.setMatrixAt(i, _beaconDummy.matrix);

        if (item.quadrant === "Q2") _color.copy(_hdrQ2);
        else if (item.quadrant === "Q1") _color.copy(_hdrQ1);
        else _color.copy(_hdrQ3);
        _color.multiplyScalar((isSelected ? 1.0 : 0.25) * (1 + hoverBoost * 0.65));
        beacon.setColorAt(i, _color);
      } else {
        _beaconDummy.position.set(0, -80, 0);
        _beaconDummy.scale.setScalar(0.001);
        _beaconDummy.updateMatrix();
        beacon.setMatrixAt(i, _beaconDummy.matrix);
      }
    }

    canopy.instanceMatrix.needsUpdate = true;
    beacon.instanceMatrix.needsUpdate = true;
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    if (beacon.instanceColor) beacon.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={groupRef} position={[0, -1.6, -24]}>
      {/* 128x128 Topographic Forest Basin */}
      <mesh geometry={terrainGeo} material={terrainMaterial} />

      {/* Cartographic Coordinate Grid Overlay */}
      <mesh geometry={terrainGeo} material={wireMaterial} position={[0, 0.03, 0]} />

      {/* 2,400 Instanced Canopy Crowns */}
      <instancedMesh
        key={`canopy-${count}`}
        ref={canopyRef}
        args={[canopyGeometry, canopyMaterial, count]}
        frustumCulled={false}
      />

      {/* Calibrated Q1/Q2/Q3 Wireframe Bounding Beacons */}
      <instancedMesh
        key={`beacons-${count}`}
        ref={beaconRef}
        args={[beaconGeometry, beaconMaterial, count]}
        frustumCulled={false}
      />
    </group>
  );
}
