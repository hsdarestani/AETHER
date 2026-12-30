# AETHER deployment

## Active production workflow

Production deployment is performed by the established BeOnMeet workflow:

- Repository: `hsdarestani/beonmeet`
- Workflow: `.github/workflows/deploy-aether.yml`
- Workflow name: **Deploy isolated AETHER service**
- Target: `https://aether.smarbiz.sbs/`

The workflow checks out the selected AETHER ref (default: `main`), runs the reproducible production build, uploads the release bundle, and deploys only the isolated AETHER Docker Compose service under `/opt/aether`. It configures and reloads the dedicated AETHER Nginx route and verifies the AETHER certificate, root page, MediaPipe model, WASM asset and running container. It does not modify the BeOnMeet Compose stack or unrelated virtual hosts.

Use the deployment credentials already configured in the BeOnMeet repository. Do not copy credentials into AETHER, print them in logs, or replace the established host authentication method.

The AETHER repository's older `.github/workflows/deploy.yml` is not the active production route. Its historical run `52634410507` failed because its `AETHER_DEPLOY_HOST` setting was empty. Do not treat that run as a deployment receipt.

## Verified production release — 2026-12-30

- AETHER production source: `b223684aa9841ec856d7d421cbb7e9f8721594f2`.
- BeOnMeet deployment run: [52701894000, attempt 2](https://github.com/hsdarestani/beonmeet/actions/runs/52701894000) — success.
- The dedicated certificate presented for SNI `aether.smarbiz.sbs` contains SAN `DNS:aether.smarbiz.sbs`.
- Nginx configuration validation passed; the isolated AETHER container is running.
- The production model endpoint matches the pinned 7,819,105-byte model with SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`; the WASM endpoint was also verified.
- Post-deployment public Chromium acceptance: [run 52721633519](https://github.com/hsdarestani/beonmeet/actions/runs/52721633519) — success. It confirms the live six-step calibration header, first matching instruction, `0/6` initial progress, model readiness and audio toggle.

The repository's `deploy/Caddyfile.aether` is a legacy/proposed Caddy snippet; the verified production route is the dedicated Nginx configuration managed by the BeOnMeet workflow. Do not install both routes or change the shared BeOnMeet proxy configuration.

## Rollback

Use the BeOnMeet AETHER deployment workflow and inspect its run log before rollback. Preserve the previous AETHER image and release directory. If rollback is necessary, stop or restore only the isolated AETHER container and its dedicated Nginx route. Do not restart, reconfigure or remove shared BeOnMeet services.

## Physical-camera acceptance

CI and public browser acceptance use deterministic gesture frames and a synthetic camera stream. They do not substitute for a physical handset test. On a real Android Chrome device, verify camera permission, mirrored hand landmarks, all six calibration gestures, all eight Academy gestures, final transitions, pinch-and-hold instrument selection, gesture switching, tracking-loss recovery and audio recovery after backgrounding. Record the device/browser version and evidence. Do not claim physical-device acceptance until that test is performed.


## Gesture precision release — 2026-12-30

AETHER PR [#13](https://github.com/hsdarestani/AETHER/pull/13) merged as `6617b1290f2c77ce5740b0b28d183f44455413a2` and was deployed by BeOnMeet run [52787464008](https://github.com/hsdarestani/beonmeet/actions/runs/52787464008).

The deployment run checked out that exact AETHER commit, built and uploaded the release, recreated only the isolated AETHER container, validated the dedicated Nginx route and certificate, and verified the public HTML, pinned MediaPipe model and both WASM assets against the build output. Both deploy and post-deployment Chromium browser jobs passed.

The workflow still supports the preferred `workflow_dispatch` trigger. A guarded push fallback is also available for a commit that changes this workflow and whose commit title explicitly contains `[deploy-aether]`; it was added in BeOnMeet PR [#75](https://github.com/hsdarestani/beonmeet/pull/75). Ordinary pushes do not deploy AETHER.

### Gesture-specific release notes

Pinch uses two-frame hysteresis; swipe and downward Air Tap use short multi-frame trajectories; index extension uses joint angle plus reach. The overlay and instrument hit zones now apply the same mirrored `object-fit: cover` transform, and selector targeting follows the actual responsive card-grid bounds and CSS column count. Piano, drums, synth and theremin use those same screen coordinates.

The diagnostic panel can be opened from SYSTEM and reports pinch confidence, pinch active state, index extension, Air Tap event and downward velocity. Automated and synthetic-camera browser checks passed, but they do not replace a real Android hand-camera test.


## Android field-evidence follow-up — 2026-12-30

Owner-provided Android recordings exposed a second Air Tap issue after the earlier gesture release: the engine measured motion from wrist landmark 0 even though the Air Tap action is performed by moving the index fingertip. The recording showed `Index Extended = YES`, `Air Tap Event = NO`, and wrist-derived downward velocity near zero. It also showed mobile inference cadence falling to 6–17 FPS in several moments and latency reaching 184 ms.

AETHER PR [#14](https://github.com/hsdarestani/AETHER/pull/14) merged as `a45820af61557f83025add0df8878f24d769cf8b`. The engine now keeps wrist motion for whole-hand gestures and a separate index-tip trajectory/velocity for Air Tap. The mobile camera is capped at 640×480 / 30 FPS; desktop capture remains 1280×720. The SYSTEM diagnostic now shows fingertip downward velocity.

AETHER CI [52791248822](https://github.com/hsdarestani/AETHER/actions/runs/52791248822) and main CI [52791375232](https://github.com/hsdarestani/AETHER/actions/runs/52791375232) passed. Production deployment and post-deployment Chromium acceptance [52791521143](https://github.com/hsdarestani/beonmeet/actions/runs/52791521143) passed and deployed the exact AETHER source commit above. A real-device recording after deployment is still required for final physical-camera confirmation.
