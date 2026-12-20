"use client";

import React, { Component, Suspense, useEffect, useState, type ReactNode } from "react";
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
    try {
      gl.compile(scene, camera);
    } catch {
      // Proceed even if driver-level shader precompile warns
    }
    sceneStore.isLoaded = true;
    return () => {
      sceneStore.isLoaded = false;
      sceneStore.loadProgress = 0;
    };
  }, [gl, scene, camera]);

  return null;
}

function StaticForestBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{
        background:
          "radial-gradient(ellipse 68% 58% at 62% 45%, rgba(0, 255, 136, 0.08), transparent 68%), radial-gradient(ellipse 46% 42% at 32% 62%, rgba(255, 42, 60, 0.06), transparent 66%), #030605",
      }}
    />
  );
}

class SceneErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error): void {
    console.warn("[CANOPY // GFW] WebGL scene fallback active:", error.message);
    sceneStore.loadProgress = 100;
    sceneStore.isLoaded = true;
  }

  render() {
    if (this.state.failed) {
      return <StaticForestBackdrop />;
    }
    return this.props.children;
  }
}

export default function SceneCanvas() {
  const [isLowPower, setIsLowPower] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    const lowCore =
      window.innerWidth < 768 ||
      (typeof navigator !== "undefined" && navigator.hardwareConcurrency <= 4);
    sceneStore.isLowPower = lowCore;
    setIsLowPower(lowCore);

    try {
      const probe = document.createElement("canvas");
      const gl =
        probe.getContext("webgl2") ??
        probe.getContext("webgl") ??
        probe.getContext("experimental-webgl");
      if (!gl) {
        setWebglSupported(false);
        sceneStore.loadProgress = 100;
        sceneStore.isLoaded = true;
      }
    } catch {
      setWebglSupported(false);
      sceneStore.loadProgress = 100;
      sceneStore.isLoaded = true;
    }
  }, []);

  if (!webglSupported || contextLost) {
    return <StaticForestBackdrop />;
  }

  return (
    <SceneErrorBoundary>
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
            gl.domElement.addEventListener(
              "webglcontextlost",
              (event) => {
                event.preventDefault();
                setContextLost(true);
                sceneStore.loadProgress = 100;
                sceneStore.isLoaded = true;
              },
              { once: true }
            );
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

    </SceneErrorBoundary>
  );
}
