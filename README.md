# Mucho Texto

An interactive PDF particle playground built with React 19, React Three Fiber 9, Three.js, Drei and Leva.

```sh
npm install
npm run dev
```

Open http://localhost:5173. `npm run build` typechecks and builds production assets. `npm test` runs deterministic physics tests.

## Explore

- **Rendering:** Sprites, Planes, or Mixed; 100–6,000 icons, size, spin, tint, and sprite fraction.
- **Presets:** Vortex, Fluid, Gravity and Zero G. Presets reset particle positions and change force parameters; render settings remain yours.
- **Physics:** 2D/3D, gravity, vortex, turbulence, drag, soft particle collisions, wall restitution, pressure and viscosity.
- **Tools:** Click/drag to attract, repel or stir. Orbit enables camera rotation in 3D; scroll/pinch zooms. Forces act on a camera-facing plane through the origin.
- **Playback:** Space pauses/resumes; R resets; B adds a radial burst. Single-step advances 1/120 second while paused. Reduced-motion users start paused.

## Rendering and simulation

Two persistent `THREE.InstancedMesh` pools share the generated PDF texture. Sprite mode uses camera-facing plane instances, not thousands of `THREE.Sprite` objects. Plane mode rotates the quads independently. Mixed mode splits the same particle population between these two batches. Alpha testing with depth writes avoids transparent sorting problems. In pure modes only one pool has active instances. Bounds add one draw call.

Fast particle state lives in typed arrays, updated imperatively in `useFrame`; React only handles controls and throttled telemetry. Dynamic instance buffers, bounded DPR, pooled Three.js scratch objects and a fixed 120 Hz timestep follow current R3F performance guidance. The catch-up loop is bounded to avoid spiraling under load. Inactive tabs/slow frames intentionally lose simulation time rather than jumping forward.

The fluid preset is an **artistic SPH-style approximation**, with neighbor-density pressure and symmetric viscosity forces. It is not incompressible Navier–Stokes or a calibrated physical fluid solver. A linked-cell grid accelerates neighboring-particle interactions. Collisions approximate soft spheres independent of visible icon size; PDFs have no rigid-body shape or angular collision dynamics. High-density fluid settings cost more CPU, so reduce particle count on slower devices. Reset returns to a deterministic seed.

The status bar reports measured FPS, mean physics time and renderer draw calls, not promised performance.

## Verification

`npm test` checks deterministic reset, bounded/finite behavior in both dimensions and solvers, attraction/repulsion directions, and conservation of pairwise momentum. The local browser smoke test exercises presets, rendering modes, pause/step, pointer forces, a 6,000-particle count and mobile layout:

```sh
npx playwright install chromium
node scripts/browser-check.mjs
# Optional: CHROMIUM_PATH=/path/to/chromium node scripts/browser-check.mjs
```

Run the dev server first. Screenshots are written to `/tmp/mucho-*.png`.

Current stable R3F 9.8.2 was verified against npm; R3F 10 remains an alpha in the current docs. References: [performance pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls), [instancing](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [React 19 migration](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide).
