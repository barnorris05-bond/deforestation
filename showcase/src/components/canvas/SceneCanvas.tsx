"use client";

import { Suspense, useEffect, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { sceneStore } from "@/state/sceneStore";
import PostEffects from "@/components/canvas/PostEffects";
import OrbitalEarthHorizon from "@/components/canvas/OrbitalEarthHorizon";
import CanopyTerrainMorph from "@/components/canvas/CanopyTerrainMorph";
import GapAuditOverlook from "@/components/canvas/GapAuditOverlook";
import SceneDirector from "@/components/canvas/SceneDirector";

function ShaderWarmup() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    gl.compile(scene, camera);
    sceneStore.isLoaded = true;
  }, [gl, scene, camera]);

  return null;
}

export default function SceneCanvas() {
  const [isLowPower, setIsLowPower] = useState(false);

  useEffect(() => {
    const lowCore =
      window.innerWidth < 768 ||
      (typeof navigator !== "undefined" && navigator.hardwareConcurrency <= 4);
    sceneStore.isLowPower = lowCore;
    setIsLowPower(lowCore);
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Canvas
        dpr={isLowPower ? [1, 1.5] : [1, 2]}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          alpha: false,
        }}
        camera={{
          position: [0, 1.4, 7.5],
          fov: 42,
          near: 0.1,
          far: 140,
        }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={["#040807"]} />
        <fogExp2 attach="fog" args={["#040807", 0.026]} />

        {/* Orbital Earth Observation Multi-Spectral Lighting */}
        <ambientLight intensity={0.24} color="#0c261f" />
        <directionalLight
          position={[8, 16, 12]}
          intensity={1.15}
          color="#38BDF8"
        />
        <pointLight
          position={[-8, 6, -20]}
          intensity={6.5}
          distance={34}
          color="#10B981"
        />
        <pointLight
          position={[4, 3, -24]}
          intensity={4.2}
          distance={26}
          color="#F59E0B"
        />
        <pointLight
          position={[0, 5, -52]}
          intensity={5.5}
          distance={36}
          color="#38BDF8"
        />

        <Suspense fallback={null}>
          <SceneDirector />
          <OrbitalEarthHorizon />
          <CanopyTerrainMorph isLowPower={isLowPower} />
          <GapAuditOverlook isLowPower={isLowPower} />
          <PostEffects isLowPower={isLowPower} />
          <ShaderWarmup />
        </Suspense>
      </Canvas>
    </div>
  );
}
