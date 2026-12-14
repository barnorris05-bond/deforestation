"use client";

import { useMemo } from "react";
import * as THREE from "three";
import {
  Bloom,
  ChromaticAberration,
  EffectComposer,
  Vignette,
} from "@react-three/postprocessing";

interface PostEffectsProps {
  isLowPower?: boolean;
}

export default function PostEffects({ isLowPower = false }: PostEffectsProps) {
  const chromaticOffset = useMemo(
    () => new THREE.Vector2(0.0005, 0.0005),
    []
  );
  const radialModulationOffset = 0.15;

  if (isLowPower) {
    return (
      <EffectComposer multisampling={0}>
        <Bloom
          mipmapBlur
          luminanceThreshold={1.0}
          luminanceSmoothing={0.25}
          intensity={1.05}
        />
        <Vignette eskil={false} offset={0.25} darkness={0.78} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.0}
        luminanceSmoothing={0.25}
        intensity={1.15}
      />
      <ChromaticAberration
        offset={chromaticOffset}
        radialModulation={false}
        modulationOffset={radialModulationOffset}
      />
      <Vignette eskil={false} offset={0.25} darkness={0.78} />
    </EffectComposer>
  );
}
