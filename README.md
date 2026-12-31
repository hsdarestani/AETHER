# AETHER

AETHER is a camera-native musical instrument. It turns a live camera view into a playable space through local hand landmarks, gesture intent, and browser-native procedural synthesis.

> Music exists beyond matter.

## Current release

The repository contains the Phase 1 playable foundation and the Phase 2 instrument surface.

- Full-screen camera canvas with mirrored front-camera rendering
- Genuine MediaPipe Hand Landmarker integration with two-hand landmarks, handedness, confidence, smoothing primitives, velocity and gesture hysteresis helpers
- Calibration and gesture academy that advance from real landmarks
- AETHER Strings with pinch-to-create, release-to-suspend and fingertip plucking
- Air Piano, Air Drums, Theremin, Air Synth and Air Conductor using distinct gesture models
- Web Audio synthesis with plucked strings, percussion, ADSR, filters, polyphony and a safe master compressor
- Camera, model, hands, FPS and latency diagnostics
- English and Persian UI with RTL support
- PWA-ready static deployment, Docker image and GitHub Actions workflow

No pointer, touch or keyboard path triggers musical notes. The only conventional action in the experience is the browser-permission entry action and the emergency/diagnostic controls.

## Run locally

```bash
npm install
# Put the official hand_landmarker.task in public/models/hand_landmarker.task
npm run dev
```

A secure context is required for camera access. `localhost` is treated as secure by browsers. For a LAN device test, use HTTPS.

Environment variables are documented in `.env.example`. The default model path is `/models/hand_landmarker.task`. If the task model is missing, AETHER keeps the camera visible and reports tracking as unavailable. It never simulates hand landmarks.

## Verification

```bash
npm test
npm run lint
npm run build
```

The automated tests validate gesture mathematics and synthetic landmark helpers. They are not a physical-camera acceptance test. Complete the real-device procedure in `docs/DEPLOYMENT.md` on Android Chrome, iOS Safari and a desktop browser.

## Privacy

Video frames are passed from the local `<video>` element to the local MediaPipe runtime. AETHER has no upload endpoint and does not persist camera frames.

## Deployment

See `docs/DEPLOYMENT.md` for a deployment that stays isolated from the existing BeOnMeet services. The repository workflow expects `AETHER_DEPLOY_HOST`, `AETHER_DEPLOY_USER`, `AETHER_DEPLOY_SSH_KEY` and `AETHER_DEPLOY_PATH` secrets. It builds a static container and serves it independently on port 4180, with a reverse-proxy snippet for `aether.smarbiz.sbs`.

## Functional recovery diagnostics

Open **SYSTEM** during the experience to inspect tracking FPS, inference latency, stable hand identity, pinch confidence, active instrument zone and the last audio event. The local recognizer also accepts prerecorded landmark trajectories through `GestureEngine.ingestLandmarks`, which is used by the regression suite. This path does not claim to replace a physical camera test.
