# STRICT ENGINEERING RULES FOR THIS REPOSITORY

1. NEVER store scroll progress, mouse coordinates, or animation frame values in React `useState` or React Context. Always mutate `sceneStore` (`src/state/sceneStore.ts`) and read inside `useFrame` or `requestAnimationFrame`.
2. ALWAYS wrap Three.js `<Canvas>` inside a `fixed inset-0 z-0` container, and place all HTML HUD layers inside a `relative z-10 pointer-events-none` container (re-enabling `pointer-events-auto` only on interactive buttons, links, and modal controls).
3. ALWAYS set `toneMapped={false}` on any Three.js material intended to trigger `<Bloom />`, and push emissive color RGB values above `1.0` (e.g., `new THREE.Color(4.2, 0.25, 0.35)` for crimson alerts or `new THREE.Color(0.15, 3.6, 1.8)` for intact canopy).
4. NEVER allocate `new THREE.Vector3`, `new THREE.Matrix4`, `new THREE.Euler`, or `new THREE.Color` inside `useFrame`. Pre-allocate all reusable math objects outside the component or in `useMemo`.
5. ALWAYS clean up GSAP `ScrollTrigger` instances using `gsap.context()` inside `useEffect` return functions, and dispose of Three.js geometries and materials on unmount.
6. Keep every component strictly typed in TypeScript with zero `@ts-ignore` suppressions.
