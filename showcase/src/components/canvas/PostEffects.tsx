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
          luminanceThreshold={1.18}
          luminanceSmoothing={0.22}
          intensity={0.25}
        />
        <Vignette eskil={false} offset={0.42} darkness={0.14} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.18}
        luminanceSmoothing={0.22}
        intensity={0.28}
      />
      <ChromaticAberration
        offset={chromaticOffset}
        radialModulation={false}
        modulationOffset={0.15}
      />
      <Vignette eskil={false} offset={0.42} darkness={0.14} />
    </EffectComposer>
  );
}
