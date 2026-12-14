"use client";

import { Suspense, useEffect, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { sceneStore } from "@/state/sceneStore";
import PostEffects from "@/components/canvas/PostEffects";
import CanopyGlobeVoxels from "@/components/canvas/CanopyGlobeVoxels";
import TemporalSensorGrid from "@/components/canvas/TemporalSensorGrid";
import GapMonolithMatrix from "@/components/canvas/GapMonolithMatrix";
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
          position: [0, 0.2, 13.5],
          fov: 42,
          near: 0.1,
          far: 130,
        }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={["#030605"]} />
        <fogExp2 attach="fog" args={["#050807", 0.03]} />

        {/* Multi-Spectral Atmospheric Lighting */}
        <ambientLight intensity={0.18} color="#0d1f18" />
        <pointLight
          position={[0, 0, 2]}
          intensity={8.5}
          distance={26}
          color="#FF2A3C"
        />
        <pointLight
          position={[-6, 4, -18]}
          intensity={6.0}
          distance={30}
          color="#00FF88"
        />
        <pointLight
          position={[5, -2, -52]}
          intensity={5.0}
          distance={36}
          color="#FFB020"
        />
        <directionalLight
          position={[10, 15, 10]}
          intensity={0.65}
          color="#64748b"
        />

        <Suspense fallback={null}>
          <SceneDirector />
          <CanopyGlobeVoxels isLowPower={isLowPower} />
          <TemporalSensorGrid isLowPower={isLowPower} />
          <GapMonolithMatrix isLowPower={isLowPower} />
          <PostEffects isLowPower={isLowPower} />
          <ShaderWarmup />
        </Suspense>
      </Canvas>
    </div>
  );
}
