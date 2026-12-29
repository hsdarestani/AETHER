# AETHER implementation checkpoint

Updated: 2026-12-30

## Completed

- Created an independent `hsdarestani/AETHER` application architecture.
- Implemented full-screen camera initialization with explicit permission failure messaging.
- Integrated MediaPipe Hand Landmarker with two-hand detection, handedness, confidence, 21 landmarks, velocity, pinch, open palm, fist, wrist rotation and local diagnostic state.
- Added calibration and Gesture Academy flows driven by actual frame observations.
- Added gesture-based instrument selection and open-palm upward-sweep switching.
- Implemented six distinct instrument interaction paths and a modular Web Audio engine.
- Added English/Persian UI and RTL support.
- Added automated gesture mathematics tests, Docker packaging and CI/deployment workflows.
- Added a reproducible build download for the official MediaPipe Hand Landmarker model with SHA-256 verification.
- Added CI verification that the built model and WASM assets exist and match expected integrity checks.
- Documented privacy, architecture, deployment and recovery steps.

## Latest commit

The implementation commit is `3eb92db8c88c30257bfde718cba65cc39e0e833b`. The latest `main` release merge commit before this CI patch is `6e94fbbdb81b5894d9f77743462eb0ef8660919f`.

## Test evidence

- `npm ci` completes.
- `npm test` validates gesture math and synthetic landmark helpers.
- `npm run lint` passes.
- `npm run build` downloads the pinned model, copies MediaPipe WASM assets and emits both under `dist`.
- `npm run verify:build-assets` verifies the production model hash and WASM size.
- Local model URL smoke test returned 7,819,105 bytes with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.
- No physical camera is available in the execution environment. Real-device acceptance remains explicitly pending.

## Remaining

- Configure server secrets and run the deployment workflow.
- Add the isolated Caddy site block for `aether.smarbiz.sbs`.
- Execute the physical-camera matrix in `docs/DEPLOYMENT.md`.

## Recovery

Clone the repository, run `npm ci && npm test && npm run lint && npm run build && npm run verify:build-assets`, then follow `docs/DEPLOYMENT.md`. Do not modify the BeOnMeet compose stack for AETHER.
