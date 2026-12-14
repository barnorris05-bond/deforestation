"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { sceneStore } from "@/state/sceneStore";
import { damp } from "@/utils/math";

gsap.registerPlugin(ScrollTrigger);

interface CameraRigState {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  roll: number;
}

// Pre-allocated math objects (zero allocations inside useFrame)
const _lookTarget = new THREE.Vector3(0, 0, 0);
const _dampedPos = new THREE.Vector3(0, 0.2, 13.5);

export default function SceneDirector() {
  const { camera } = useThree();
  const rigRef = useRef<CameraRigState>({
    posX: 0,
    posY: 0.2,
    posZ: 13.5,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    roll: 0,
  });
  const currentRollRef = useRef(0);

  useEffect(() => {
    const triggerEl = document.getElementById("scroll-container");
    if (!triggerEl) return;

    const ctx = gsap.context(() => {
      const rig = rigRef.current;

      const tl = gsap.timeline({
        paused: true,
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: triggerEl,
          start: "top top",
          end: "bottom bottom",
          scrub: 1.2,
        },
      });

      // 0% -> 25% (Act 1 to Act 2): Frame orbital Sentinel-2 scan ring, then dive through aperture center
      tl.to(
        rig,
        {
          posX: 0,
          posY: 0,
          posZ: -16,
          targetX: 0,
          targetY: 0,
          targetZ: -28,
          roll: 0.015,
          duration: 0.25,
        },
        0
      );

      // 25% -> 60% (Act 2 to Act 3): Glide through EuroSAT / bi-temporal tensor tunnel
      tl.to(
        rig,
        {
          posX: 1.6,
          posY: -1.0,
          posZ: -44,
          targetX: -1.2,
          targetY: 0.4,
          targetZ: -60,
          roll: 0.055,
          duration: 0.35,
        },
        0.25
      );

      // 60% -> 82% (Act 3): Fly through Q1-Q4 GapMonolithMatrix canyon
      tl.to(
        rig,
        {
          posX: 0,
          posY: 2.2,
          posZ: -65,
          targetX: 0,
          targetY: 0.2,
          targetZ: -78,
          roll: -0.02,
          duration: 0.22,
        },
        0.6
      );

      // 82% -> 100% (Act 4): Pitch upward & pull back for aerial cartographic overview
      tl.to(
        rig,
        {
          posX: 0,
          posY: 6.8,
          posZ: -74,
          targetX: 0,
          targetY: -1.2,
          targetZ: -88,
          roll: 0,
          duration: 0.18,
        },
        0.82
      );
    });

    ScrollTrigger.refresh();

    return () => {
      ctx.revert();
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const rig = rigRef.current;

    const parallaxX = sceneStore.pointer.x * 0.55;
    const parallaxY = sceneStore.pointer.y * 0.35;

    _dampedPos.x = damp(camera.position.x, rig.posX + parallaxX, 5.5, dt);
    _dampedPos.y = damp(camera.position.y, rig.posY + parallaxY, 5.5, dt);
    _dampedPos.z = damp(camera.position.z, rig.posZ, 5.5, dt);
    camera.position.copy(_dampedPos);

    _lookTarget.x = damp(_lookTarget.x, rig.targetX + parallaxX * 0.3, 6.0, dt);
    _lookTarget.y = damp(_lookTarget.y, rig.targetY + parallaxY * 0.3, 6.0, dt);
    _lookTarget.z = damp(_lookTarget.z, rig.targetZ, 6.0, dt);

    camera.lookAt(_lookTarget);

    currentRollRef.current = damp(currentRollRef.current, rig.roll, 5.0, dt);
    camera.rotation.z += currentRollRef.current;
  });

  return null;
}
