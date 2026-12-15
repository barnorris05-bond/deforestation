"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { sceneStore } from "@/state/sceneStore";
import { damp } from "@/utils/math";

const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSwathAngle;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise2d(p);
      p *= 2.05;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 n = normalize(vNormalWorld);
    vec3 v = normalize(vViewDir);

    // Spherical coordinates for procedural continental forest & Amazonian river basin
    float lon = atan(vLocalPos.x, vLocalPos.z);
    float lat = asin(clamp(vLocalPos.y / 14.0, -1.0, 1.0));
    vec2 uv = vec2(lon * 2.4 + uTime * 0.012, lat * 4.2);

    float continent = fbm(uv * 1.45);
    float canopyDetail = fbm(uv * 4.5 + vec2(2.3, -1.7));
    float riverTrace = smoothstep(0.025, 0.0, abs(fbm(uv * 2.2) - 0.52));

    vec3 oceanCol = vec3(0.015, 0.035, 0.045);
    vec3 forestDeep = vec3(0.02, 0.16, 0.11);
    vec3 forestCanopy = vec3(0.06, 0.48, 0.30);

    float landMask = smoothstep(0.42, 0.54, continent);
    vec3 landCol = mix(forestDeep, forestCanopy, smoothstep(0.35, 0.78, canopyDetail));
    landCol = mix(landCol, vec3(0.05, 0.36, 0.52), riverTrace * 0.65);

    vec3 surface = mix(oceanCol, landCol, landMask);

    // Subtle latitude/longitude graticule coordinate lines
    float gratLon = smoothstep(0.985, 1.0, abs(cos(lon * 18.0)));
    float gratLat = smoothstep(0.985, 1.0, abs(cos(lat * 24.0)));
    float graticule = max(gratLon, gratLat) * 0.16;
    surface += vec3(0.18, 0.62, 0.85) * graticule;

    // Sentinel-2 swath scan highlight sweeping across the tropical belt
    float swathDist = abs(lon - uSwathAngle);
    float swathBand = smoothstep(0.38, 0.0, swathDist) * smoothstep(0.45, 0.95, n.y + 0.25);
    float swathEdge = smoothstep(0.045, 0.0, abs(swathDist - 0.01));
    surface += vec3(0.16, 0.85, 0.98) * swathBand * 0.35;
    surface += vec3(0.35, 1.75, 2.2) * swathEdge * 0.6;

    // Day/terminator shading
    vec3 sunDir = normalize(vec3(0.45, 0.82, 0.38));
    float ndl = smoothstep(-0.18, 0.85, dot(n, sunDir));
    surface *= (0.28 + 0.85 * ndl);

    // Atmospheric Fresnel rim (#38BDF8 stratospheric cyan -> #10B981 biosphere emerald)
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.4);
    vec3 atmosColor = mix(vec3(0.06, 1.35, 0.88), vec3(0.38, 1.45, 2.35), fresnel);
    vec3 finalCol = surface + atmosColor * fresnel * 1.15;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const SWATH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SWATH_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float edgeFade = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
    float lengthFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
    float scanLine = smoothstep(0.08, 0.0, abs(vUv.x - 0.5));
    float pulse = 0.7 + 0.3 * sin(uTime * 2.4 - vUv.y * 8.0);

    vec3 cyan = vec3(0.22, 1.25, 1.85);
    vec3 emerald = vec3(0.12, 1.55, 0.95);
    vec3 col = mix(emerald, cyan, vUv.y) * (0.45 + scanLine * 1.45) * pulse;
    float alpha = edgeFade * lengthFade * (0.14 + scanLine * 0.38);
    gl_FragColor = vec4(col, alpha);
  }
`;

export default function OrbitalEarthHorizon() {
  const groupRef = useRef<THREE.Group | null>(null);
  const swathRef = useRef<THREE.Mesh | null>(null);

  const earthGeometry = useMemo(() => new THREE.SphereGeometry(14, 96, 96), []);
  const swathGeometry = useMemo(() => new THREE.PlaneGeometry(3.2, 18, 1, 1), []);

  const earthUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSwathAngle: { value: 0 },
    }),
    []
  );

  const swathUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
    }),
    []
  );

  const earthMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: EARTH_VERTEX_SHADER,
        fragmentShader: EARTH_FRAGMENT_SHADER,
        toneMapped: false,
      }),
    [earthUniforms]
  );

  const swathMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: swathUniforms,
        vertexShader: SWATH_VERTEX_SHADER,
        fragmentShader: SWATH_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [swathUniforms]
  );

  useEffect(() => {
    return () => {
      earthGeometry.dispose();
      swathGeometry.dispose();
      earthMaterial.dispose();
      swathMaterial.dispose();
    };
  }, [earthGeometry, swathGeometry, earthMaterial, swathMaterial]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const motionScale = sceneStore.prefersReducedMotion ? 0 : 1;

    earthUniforms.uTime.value = t * motionScale;
    const sweep = Math.sin(t * 0.35 * motionScale) * 0.55 + sceneStore.pointer.x * 0.25;
    earthUniforms.uSwathAngle.value = sweep;
    swathUniforms.uTime.value = t * motionScale;

    if (groupRef.current) {
      groupRef.current.rotation.y = damp(
        groupRef.current.rotation.y,
        sceneStore.pointer.x * 0.08 * motionScale,
        4,
        dt
      );
      groupRef.current.rotation.x = damp(
        groupRef.current.rotation.x,
        -sceneStore.pointer.y * 0.04 * motionScale,
        4,
        dt
      );
    }

    if (swathRef.current) {
      swathRef.current.position.x = damp(
        swathRef.current.position.x,
        sweep * 3.8,
        5,
        dt
      );
      swathRef.current.rotation.z = -0.28 + sweep * 0.18;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Curved Planetary Limb */}
      <mesh
        geometry={earthGeometry}
        material={earthMaterial}
        position={[0, -13.6, -4]}
      />

      {/* Orbiting Sentinel-2 Multispectral Swath Beam */}
      <mesh
        ref={swathRef}
        geometry={swathGeometry}
        material={swathMaterial}
        position={[0, 1.2, -3.4]}
        rotation={[-0.78, 0, -0.28]}
      />
    </group>
  );
}
