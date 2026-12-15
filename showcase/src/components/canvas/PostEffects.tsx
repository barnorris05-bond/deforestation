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
    () => new THREE.Vector2(0.0004, 0.0004),
    []
  );

  if (isLowPower) {
    return (
      <EffectComposer multisampling={0}>
        <Bloom
          mipmapBlur
          luminanceThreshold={1.0}
          luminanceSmoothing={0.28}
          intensity={0.95}
        />
        <Vignette eskil={false} offset={0.24} darkness={0.76} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.0}
        luminanceSmoothing={0.28}
        intensity={1.05}
      />
      <ChromaticAberration
        offset={chromaticOffset}
        radialModulation={false}
        modulationOffset={0.15}
      />
      <Vignette eskil={false} offset={0.24} darkness={0.76} />
    </EffectComposer>
  );
}
