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
- Added a reproducible build download for the official Google MediaPipe Hand Landmarker model with SHA-256 verification.
- Added CI verification for the built model and MediaPipe WASM assets.
- Added an isolated Caddy site snippet and a localhost health check without changing the BeOnMeet Compose stack.
- Documented privacy, architecture, deployment and recovery steps.

## Latest commit

The implementation commit is `3eb92db8c88c30257bfde718cba65cc39e0e833b`. The latest AETHER release merge commit is `525f5a79a1681cfc2419c7be329b00c9d1db06cc`. The deployment-readiness checkpoint was merged in commits `2268403d5c8a688a75356aead35443b9d074155d` and `24f086cad0df8c99a8dba36e10ba606609e289f2`.

## Test evidence

- `npm ci`, `npm test`, `npm run lint`, `npm run build` and `npm run verify:build-assets` passed for the implementation merge in GitHub Actions CI run `52633863972`. Documentation-only follow-up runs `52692788323`, `52693011708`, `52693298139` and `52693657208` also completed successfully.
- CI verifies the pinned model at `public/models/hand_landmarker.task` after build. The official source is Google Cloud Storage, MediaPipe Hand Landmarker float16 version 1. SHA-256 is `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`, with a size of 7,819,105 bytes.
- The lockfile resolves `@mediapipe/tasks-vision` to `0.10.35`. The pinned artifact matches the official Hand Landmarker task format used by the source code, and the production asset checks pass. Browser runtime initialization remains pending physical/browser smoke testing.
- A manual deployment run `52634410507` from `main` failed during the SSH upload step. Its log reports `ssh: Could not resolve hostname : Name or service not known`, which means `AETHER_DEPLOY_HOST` was empty or unavailable to the workflow. No server deployment or Caddy change is proven by this run.
- Public preflight after the failed run still shows the stock Nginx page on `http://aether.smarbiz.sbs/` with HTTP 200 and 615 bytes. HTTPS and `https://aether.smarbiz.sbs/models/hand_landmarker.task` both return HTTP 503 with an upstream connection failure. The public model URL therefore does not currently return the binary.
- No physical camera or target mobile device is available in this execution environment. Real-device acceptance remains explicitly pending. No tracking, audio, browser, or instrument acceptance is claimed from a build-only result.

## Deployment status

AETHER is not release-accepted and is not verified as deployed at `https://aether.smarbiz.sbs`.

The remaining infrastructure blocker is access to the authorized BeOnMeet host and the four repository secrets `AETHER_DEPLOY_HOST`, `AETHER_DEPLOY_USER`, `AETHER_DEPLOY_SSH_KEY` and `AETHER_DEPLOY_PATH`. The server must still be inspected for resources, ports, Docker services, active Caddy configuration and a safe isolated deployment directory. The dedicated Caddy site block must be added only after the AETHER container passes its localhost health check.

## Remaining

- Populate the deployment secrets from the authorized credential store.
- Inspect the server before making changes and deploy only `docker-compose.aether.yml` on `127.0.0.1:4180`.
- Validate the complete active Caddy configuration, back it up, add the dedicated `aether.smarbiz.sbs` site block and reload safely.
- Verify the live HTML, JavaScript, CSS, WASM and model responses over HTTPS.
- Perform camera acceptance on available Android Chrome, iOS Safari and desktop browsers.
- Exercise calibration, Gesture Academy, gesture selection, gesture switching, tracking-loss recovery, AudioContext recovery and each of the six instruments with real hands. Record device-specific evidence before release.

## Recovery

Create a fresh branch from the latest `main`, read this checkpoint and `docs/DEPLOYMENT.md`, then run `npm ci && npm test && npm run lint && npm run build && npm run verify:build-assets`. Configure the four deployment secrets through the authorized GitHub settings, rerun the deployment workflow and inspect its logs. Do not place secrets in the repository. Do not modify the BeOnMeet Compose stack. If deployment fails, preserve the current Caddy backup and stop only the isolated AETHER container before restoring its previous image or release directory.
