# AETHER implementation checkpoint

Updated: 2026-12-30 09:31 UTC

## Completed

- Independent AETHER camera-only musical application with MediaPipe Hand Landmarker and six instrument interaction paths.
- Calibration and Gesture Academy now use one deterministic, frame-driven state machine.
- All six calibration instructions and all eight Academy instructions are paired with the exact predicates that advance them.
- Final-step completion is consumed once, displays the correct 100% progress state, and transitions to the next stage exactly once.
- Academy release requires a visible hand and no active pinch, preventing an empty camera frame from satisfying the release gesture.
- Instrument selection retains the existing index-point plus pinch-and-hold interaction.
- Hand landmarks, fingertip markers, recognized gesture labels and live detection feedback have improved visibility on mobile.
- English/Persian UI and RTL support remain intact. Camera-only musical interaction and the existing audio engine are preserved.

## Latest source release

- AETHER PR: [#12](https://github.com/hsdarestani/AETHER/pull/12)
- Production source merge commit: `b223684aa9841ec856d7d421cbb7e9f8721594f2`
- PR head commit tested: `bee5ecd8741edc8950790c5317c25f75411179b2`
- Changed files: `src/App.tsx`, `src/onboarding.ts`, `src/components/CameraCanvas.tsx`, `src/styles.css`, `tests/onboarding.test.ts`.

## Test evidence

- AETHER PR CI run [52720789799](https://github.com/hsdarestani/AETHER/actions/runs/52720789799): success.
- AETHER main push CI run [52721125910](https://github.com/hsdarestani/AETHER/actions/runs/52721125910): success.
- Verified steps: `npm ci`, `npm test`, `npm run lint`, `npm run build`, and `npm run verify:build-assets`.
- Regression tests cover all six calibration steps, all eight Academy steps, the two final-step transitions, the no-hand release edge case, and the complete journey through pinch-and-hold instrument selection.
- The official MediaPipe Hand Landmarker task asset remains pinned at 7,819,105 bytes with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.

## Production deployment

Production was deployed through the established BeOnMeet workflow, [Deploy isolated AETHER service](https://github.com/hsdarestani/beonmeet/actions/workflows/deploy-aether.yml).

- Workflow run [52701894000, attempt 2](https://github.com/hsdarestani/beonmeet/actions/runs/52701894000): success.
- The workflow checked out AETHER `main` at the exact production source commit `b223684aa9841ec856d7d421cbb7e9f8721594f2`.
- Build and upload completed; the isolated AETHER container was recreated and started.
- The dedicated Nginx route was loaded and validated. The served certificate SAN is `DNS:aether.smarbiz.sbs`.
- `nginx -t` passed, the AETHER container was confirmed running, the model endpoint matched the pinned 7,819,105-byte artifact and SHA-256, and the WASM endpoint exceeded 1 MB.
- The deployment workflow emitted `AETHER_ISOLATED_DEPLOYMENT_VERIFIED`.
- The BeOnMeet Compose stack was not modified.

## Live production browser acceptance

- Browser acceptance run [52721633519](https://github.com/hsdarestani/beonmeet/actions/runs/52721633519): success.
- Chromium loaded `https://aether.smarbiz.sbs/`, loaded the WASM and model assets with HTTP 200, initialized the synthetic camera and hand-tracking model, and passed the audio toggle checks.
- The production UI assertion confirmed `CALIBRATION / 01—06`, the matching first instruction “Bring one hand into the camera frame.” and initial progress `0/6`.
- The browser run was a post-deployment acceptance run; its deploy job was intentionally skipped. The successful production deployment is recorded separately above.

## Physical-device limitation

The final browser acceptance used a synthetic camera stream, and the automated state-machine tests used deterministic gesture frames. No physical Android handset was available to this execution, so a real-hand Android camera smoke test is not claimed. The code, CI and production deployment blockers are resolved; physical-device verification remains a separate final device check.

## Recovery

For a future release, start from current `main`, read this checkpoint and `docs/DEPLOYMENT.md`, then run:

```sh
npm ci
npm test
npm run lint
npm run build
npm run verify:build-assets
```

Deploy using the dedicated BeOnMeet AETHER workflow with the intended AETHER ref. Keep deployment credentials in the authorized BeOnMeet repository secret store. Do not add AETHER to the BeOnMeet Compose stack or alter unrelated services.


## Gesture precision and Air Tap recovery — 2026-12-30

### Confirmed causes

- Pinch was classified from one frame with `pinchStrength > 0.72`; the threshold required the thumb/index gap to be less than about 17% of the wrist-to-middle-tip span and could flicker under depth/landmark noise.
- Index extension used only wrist-to-joint radial distances, which was brittle when the hand was tilted toward the camera.
- Swipe and final Air Tap depended on instantaneous wrist velocity from a single frame. A short movement could be missed between samples or fall below the hard-coded velocity threshold.
- The front-camera video is mirrored and displayed with CSS `object-fit: cover`, but the landmark overlay and instrument hit-testing previously mapped normalized landmarks to the entire viewport without applying the same crop.
- Mobile CSS displayed the instrument cards in two columns while the selection code divided the viewport into three columns. The selector also required a fixed number of frames rather than a stable dwell duration.

### Fix merged

- AETHER PR [#13](https://github.com/hsdarestani/AETHER/pull/13), merged commit `6617b1290f2c77ce5740b0b28d183f44455413a2`.
- Pinch now uses a more forgiving confidence threshold, weighted depth distance and two-frame enter/release hysteresis.
- Index extension now uses the finger joint angle and reach, with improved tolerance for camera/hand orientation.
- Motion is estimated across a short multi-frame window and smoothed. Swipe and downward Air Tap are emitted as cooldown-protected gesture events rather than one-frame velocity comparisons.
- The final Academy Air Tap step now advances from the explicit `airTap` event while the index is extended.
- Camera landmarks and hit testing now share the exact mirrored `object-fit: cover` crop transform using the source video dimensions.
- Instrument selection now uses the measured DOM rectangle and actual responsive CSS column count. The mobile 2-column/3-row grid maps all six cards correctly, with a 220 ms pinch dwell.
- Piano, drums, synth and theremin use the same visible-screen coordinate transform. Two-hand Strings creation now retains both endpoints.
- The local diagnostic panel exposes pinch confidence/state, index extension, Air Tap events and downward velocity.

### Verification and production receipt

- PR CI [52786874547](https://github.com/hsdarestani/AETHER/actions/runs/52786874547): success.
- AETHER main CI [52787083063](https://github.com/hsdarestani/AETHER/actions/runs/52787083063): success.
- BeOnMeet isolated production deployment [52787464008](https://github.com/hsdarestani/beonmeet/actions/runs/52787464008): success.
- The deploy workflow checked out exact AETHER source commit `6617b1290f2c77ce5740b0b28d183f44455413a2`.
- The isolated container and dedicated Nginx route were deployed and validated; the AETHER TLS certificate SAN was verified.
- Public `index.html`, `models/hand_landmarker.task`, `wasm/vision_wasm_internal.wasm` and `wasm/vision_wasm_internal.js` all matched the built release.
- The post-deployment Chromium job passed: the public app loaded the model/WASM assets with HTTP 200, synthetic camera video advanced, MediaPipe reported ready and audio controls worked.

### Real Android device check

The automated test suite covers deterministic motion trajectories, pinch hysteresis, index-joint geometry, camera crop mapping, mobile card hit targets and the complete onboarding-to-selection journey. The public Chromium test uses a synthetic camera stream; it does not simulate physical hand movement. A physical Android camera test is still required to certify the final Air Tap and pinch feel under the user's lighting, distance and device camera. The on-screen SYSTEM diagnostics can be used to see whether pinch confidence, index extension and Air Tap pulses are being emitted during that check.


## Android field evidence — fingertip Air Tap and mobile performance — 2026-12-30

Two owner-provided Android screen recordings were reviewed.

### Evidence

- In the Air Drums recording, the camera and MediaPipe model were ready, the hand was intermittently detected, and `Index Extended` was YES in several frames. `Air Tap Event` remained NO in the sampled frames and the diagnostic downward velocity remained approximately `0.00`.
- The same recording showed tracking cadence fluctuating roughly between 9 and 17 FPS during active use, with input latency around 70–121 ms in several sampled frames.
- In the Academy recording, the Swipe step was visible as step 03/08 and eventually advanced to Grab 04/08. Hand detection intermittently dropped to 0/2; tracking cadence ranged from approximately 6 to 31 FPS and latency reached approximately 184 ms.
- The recording does not show the final Air Tap tutorial step; it shows the Swipe step and its eventual transition to Grab.

### Root causes confirmed in source

- Motion history for both swipe and Air Tap was sampled from landmark 0 (wrist). Air Tap is a fingertip action; the index tip can travel down while the wrist/palm remains nearly stationary. The old sample source therefore missed the movement the user was performing.
- Mobile camera capture requested 1280×720, imposing unnecessary inference load on the Android browser.

### Fix merged and deployed

- AETHER PR [#14](https://github.com/hsdarestani/AETHER/pull/14), merged commit `a45820af61557f83025add0df8878f24d769cf8b`.
- Preserve wrist trajectory for whole-hand swipes and spatial control; add independent index-tip (landmark 8) trajectory and velocity for Air Tap.
- Air Tap now evaluates the index fingertip trajectory while the index is extended.
- SYSTEM diagnostics now report index fingertip downward velocity, not wrist velocity.
- Mobile capture is capped at 640×480 and 30 FPS; larger screens retain 1280×720.
- Regression test verifies that a downward fingertip tap is detected even if the wrist is stationary.

### Verification

- AETHER PR CI [52791248822](https://github.com/hsdarestani/AETHER/actions/runs/52791248822): success (tests, TypeScript lint, production build and build-asset verification).
- AETHER main CI [52791375232](https://github.com/hsdarestani/AETHER/actions/runs/52791375232): success.
- Production deployment and post-deployment Chromium acceptance [52791521143](https://github.com/hsdarestani/beonmeet/actions/runs/52791521143): success.
- Deployment checked out exact AETHER source commit `a45820af61557f83025add0df8878f24d769cf8b`; the isolated container and dedicated Nginx route were validated, and public HTML, MediaPipe model and WASM assets were verified.

A fresh physical Android recording after this deployment is still needed to confirm the improvement under the owner's actual camera and lighting. The synthetic-camera browser acceptance validates the public app/model/WASM loading and application flow, not physical fingertip biomechanics.

## Functional recovery milestone — 2026-12-31

### Confirmed baseline

The starting branch was `main` at `15d5e6e9d38d242e79feeceaceae5ef706ee2359`. PRs #13 and #14 were already merged and their fixes were present. They addressed pinch hysteresis, short-window swipe and Air Tap detection, object-fit crop mapping, mobile card targeting, fingertip Air Tap sampling and the 640×480 mobile capture cap. Their CI and production receipts remain valid historical evidence. They did not provide physical-camera acceptance.

### Recovery changes on `recovery/functional-gesture-engine`

- Added a time-based gesture pipeline with stable hand identities that match by handedness and palm position, then retain the track through brief occlusion and handedness jitter.
- Added hand-scale-normalized pinch, swipe and Air Tap thresholds. Pinch entry and release now use elapsed-time hysteresis, so threshold behavior is independent of inference FPS.
- Added adaptive calibration data for observed palm scale, comfortable camera area, pinch margins and motion scale. Calibration observes real frames and is finalized only after the user performs the displayed gestures.
- Shortened mandatory onboarding to four real steps. Gesture Academy remains available from the selector and can be skipped without blocking the instrument array. No state transition fakes a successful gesture.
- Added meaningful animated gesture demonstrations, live feedback, retry for hand-model initialization, and a monotonic frame sequence for transient event processing.
- Guarded the inference loop against duplicate starts and stale video frames. Added adaptive mobile scheduling, GPU-to-CPU initialization fallback, per-frame error recovery and inference-latency diagnostics.
- Added shared screen-space geometry for piano keys, drum zones, synth zones and string segment crossing. Drawing and hit testing now use the same visible rectangles and mirrored `object-fit: cover` transform.
- Air Strings now detects fingertip path crossings of the displayed string. Air Piano and Air Drums reject taps outside their visible zones. Theremin supports one-hand and two-hand control. Air Synth sustains pinch-controlled voices and releases them on pinch loss. Air Conductor updates tempo and intensity while its scheduler is already running.
- Audio now tracks active voices, sustained synth voices, conductor timers and last audio events. Switching, tracking loss, mute and unmount cleanup stop active voices and timers.
- Added a local diagnostic panel for tracking FPS, inference latency, hand identity, gesture confidence, active zone and last audio event.

### Automated evidence

- `npm test` passes 24 tests across gesture mathematics, onboarding, geometry, calibration, audio intent and raw-landmark camera-to-gesture ingestion.
- `npm run lint` passes.
- `npm run build` passes with the pinned MediaPipe model and local WASM assets.
- `npm run verify:build-assets` passes. The model remains 7,819,105 bytes with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.
- The raw-landmark acceptance test confirms the production recognizer keeps one hand identity across a handedness change and emits a fingertip Air Tap pulse from a trajectory. Geometry tests cover piano, drums, synth and string crossing. Audio tests verify event reporting and safe cleanup without pretending that a Node test is a physical speaker test.

### Remaining verification

A real camera, real Android browser and real audio output were not available in this execution environment. Physical-device acceptance is pending. The owner procedure is to open the deployed URL on Android Chrome, grant camera and microphone permissions, complete the four calibration gestures, select each card by index-point plus pinch dwell, play every zone, switch instruments with an open-palm upward swipe, cover and uncover the camera, mute and unmute, and record the SYSTEM panel. Record device model, browser version, measured tracking FPS, inference latency and any missed or false events. Do not mark the instrument as physically accepted from synthetic tests alone.

### Deployment evidence — 2026-12-31

- AETHER recovery PR #15 merged as `fae4125400b813348476230c3d9c986828391f3b`. Its final head was `9bddda24b29d71e58c95eff400095441468dbafe` and AETHER CI run 39 (`53035445452`) passed.
- BeOnMeet acceptance PR #77 merged as `2fb6fe8916ca10088def02f964915870cf09abd9`. It keeps the isolated deployment browser assertions aligned with the four-step recovery onboarding.
- BeOnMeet isolated AETHER deployment run 19 (`53035958414`) completed successfully. The deployment job built the merged AETHER main branch, uploaded the release, rebuilt the isolated `aether` container, reloaded only the bound Nginx route, verified TLS, and compared the public release assets over HTTPS.
- The public URL now returns the verified release. `index.html`, the 7,819,105-byte hand model with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`, and the 11,153,617-byte vision WASM match the local build output.
- The deployment browser job passed with Chromium's synthetic camera. It verified the entry screen, Persian toggle, camera-denial recovery, model readiness, video progress, four-step calibration copy, and audio toggle. This remains a browser automation result and does not replace a physical camera and speaker test.

### Final physical acceptance status

A real camera, real Android browser and real audio output were still unavailable in this execution environment. Physical-device acceptance remains pending. The owner procedure is to open the deployed URL on Android Chrome, grant camera and microphone permissions, complete the four calibration gestures, select each card by index-point plus pinch dwell, play every zone, switch instruments with an open-palm upward swipe, cover and uncover the camera, mute and unmute, and record the SYSTEM panel. Record device model, browser version, measured tracking FPS, inference latency and any missed or false events. Do not mark an instrument as physically accepted from synthetic tests alone.

### Follow-up correction and final release — 2026-12-31

- Review of the deployed code found that Strings still required the whole-hand swipe pulse even when the fingertip crossed a visible string. PR #16 removed that dependency and added a movement guard based on the fingertip trajectory. The optional Gesture Academy now shows a dedicated live demonstration for pinch, release, swipe, grab, hand distance, wrist angle and Air Tap.
- PR #16 merged as `15f006ae52e36b2a92cefdc2a7f10e09307d46b5`. AETHER CI run 43 (`53037141275`) passed all repository checks.
- BeOnMeet isolated deployment run 20 (`53037166615`) completed successfully after redeploying the merged AETHER main branch. Both the deployment job and the Chromium browser job passed.
- The live bundle now serves `assets/index-DDRWLojN.js`. Its `index.html`, pinned hand model and vision WASM match the local recovery build byte-for-byte. The live model remains 7,819,105 bytes with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`, and the live WASM remains 11,153,617 bytes.

