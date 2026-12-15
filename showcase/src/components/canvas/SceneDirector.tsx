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
const _lookTarget = new THREE.Vector3(0, -0.8, -4);
const _dampedPos = new THREE.Vector3(0, 1.4, 7.5);

export default function SceneDirector() {
  const { camera } = useThree();
  const rigRef = useRef<CameraRigState>({
    posX: 0,
    posY: 1.4,
    posZ: 7.5,
    targetX: 0,
    targetY: -0.8,
    targetZ: -4,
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
          scrub: 1.15,
        },
      });

      // 0% -> 25% (Act 1 -> Act 2): Frame curved Sentinel-2 Earth horizon, then pitch down into forest basin
      tl.to(
        rig,
        {
          posX: 0,
          posY: 3.4,
          posZ: -14,
          targetX: 0,
          targetY: -1.2,
          targetZ: -25,
          roll: 0.018,
          duration: 0.25,
        },
        0
      );

      // 25% -> 66% (Act 2 -> Act 3): Glide low across topographic basin as T1 -> T2 morph unfolds
      tl.to(
        rig,
        {
          posX: 1.2,
          posY: 4.4,
          posZ: -25,
          targetX: 0,
          targetY: -1.4,
          targetZ: -32,
          roll: -0.022,
          duration: 0.41,
        },
        0.25
      );

      // 66% -> 100% (Act 3 -> Act 4): Ascend to elevated tactical survey angle over Q1-Q4 benchmark grid
      tl.to(
        rig,
        {
          posX: 0,
          posY: 7.8,
          posZ: -43,
          targetX: 0,
          targetY: -0.6,
          targetZ: -54,
          roll: 0,
          duration: 0.34,
        },
        0.66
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
    const reduced = sceneStore.prefersReducedMotion;

    // Maintain smoothProgress in sceneStore for 3D morphs & HUD timeline
    sceneStore.smoothProgress = reduced
      ? sceneStore.scrollProgress
      : damp(sceneStore.smoothProgress, sceneStore.scrollProgress, 8.5, dt);

    const parallaxX = reduced ? 0 : sceneStore.pointer.x * 0.48;
    const parallaxY = reduced ? 0 : sceneStore.pointer.y * 0.28;
    const dampSpeed = reduced ? 24 : 5.5;

    _dampedPos.x = damp(camera.position.x, rig.posX + parallaxX, dampSpeed, dt);
    _dampedPos.y = damp(camera.position.y, rig.posY + parallaxY, dampSpeed, dt);
    _dampedPos.z = damp(camera.position.z, rig.posZ, dampSpeed, dt);
    camera.position.copy(_dampedPos);

    _lookTarget.x = damp(
      _lookTarget.x,
      rig.targetX + parallaxX * 0.28,
      dampSpeed + 0.5,
      dt
    );
    _lookTarget.y = damp(
      _lookTarget.y,
      rig.targetY + parallaxY * 0.28,
      dampSpeed + 0.5,
      dt
    );
    _lookTarget.z = damp(_lookTarget.z, rig.targetZ, dampSpeed + 0.5, dt);

    camera.lookAt(_lookTarget);

    currentRollRef.current = damp(
      currentRollRef.current,
      reduced ? 0 : rig.roll,
      5.0,
      dt
    );
    camera.rotation.z += currentRollRef.current;
  });

  return null;
}
