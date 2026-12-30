# AETHER deployment

## Preflight

The existing BeOnMeet repository uses Caddy and Docker Compose. AETHER is deployed as an independent static container and must not be added to BeOnMeet's compose file. Before rollout, inspect the host's available resources, ports and current reverse-proxy configuration. Keep a copy of the active proxy configuration for rollback.

The included workflow uses the following repository secrets:

- `AETHER_DEPLOY_HOST`
- `AETHER_DEPLOY_USER`
- `AETHER_DEPLOY_SSH_KEY`
- `AETHER_DEPLOY_PATH`, for example `/opt/aether`

The server user needs Docker access. The workflow never receives or stores BeOnMeet credentials.

## Dedicated Caddy site block

Use the included `deploy/Caddyfile.aether` as a separate site block. The equivalent configuration is:

```caddy
aether.smarbiz.sbs {
    encode zstd gzip
    reverse_proxy 127.0.0.1:4180
}
```

Validate the complete active Caddy configuration before reloading it. Keep the existing BeOnMeet site block unchanged.

## Host setup

1. Create the isolated directory in `AETHER_DEPLOY_PATH`.
2. Run the reproducible build. The build downloads the official Google MediaPipe Hand Landmarker float16 version 1 from `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`, verifies SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`, and places it at `dist/models/hand_landmarker.task`.
3. Build the image with `docker compose -f docker-compose.aether.yml build`.
4. Start the isolated container with `docker compose -f docker-compose.aether.yml up -d`. Its only host binding is `127.0.0.1:4180:80`.
5. Check `curl --fail http://127.0.0.1:4180/` and confirm the AETHER container is healthy or starting. Do not edit the existing BeOnMeet stack.
6. Back up the active Caddy configuration, validate the full configuration and add the dedicated AETHER site block.
7. Reload Caddy only after validation succeeds.
8. Verify `curl -fsS https://aether.smarbiz.sbs/`, the JavaScript and CSS assets, the WASM asset and `https://aether.smarbiz.sbs/models/hand_landmarker.task`. Inspect the browser diagnostic panel afterward.

## Deployment attempt on 2026-12-30

Manual workflow run `52634410507` was dispatched from `main` at commit `525f5a79a1681cfc2419c7be329b00c9d1db06cc`. The build and packaging steps completed. The SSH upload step failed with:

```
ssh: Could not resolve hostname : Name or service not known
scp: Connection closed
```

This indicates that `AETHER_DEPLOY_HOST` was empty or unavailable to the workflow. No SSH connection, container restart, Caddy change or BeOnMeet change is proven by this run. Populate the four deployment secrets through the authorized GitHub settings and rerun only after confirming the host and path.

## Observed public state

The HTTP endpoint currently returns the stock Nginx welcome page with HTTP 200 and a 615-byte HTML response. HTTPS currently returns HTTP 503 with:

```
upstream connect error or disconnect/reset before headers. reset reason: remote connection failure
```

The same HTTPS 503 is returned for `/models/hand_landmarker.task`. The domain and certificate route must be rechecked after the isolated container and dedicated Caddy site block are deployed. These responses do not demonstrate that AETHER is live.

## Rollback

Keep the previous image tag and the Caddy backup. If a release fails, stop only the AETHER container and restore the previous AETHER image or release directory. Remove only the dedicated AETHER Caddy site block if it was added for this release. Do not restart or modify shared BeOnMeet services.

## Physical-camera acceptance

The execution environment has no physical camera and cannot certify real-device behavior. On each available target browser, verify camera permission, mirrored rendering, one-hand and two-hand tracking, 21 landmarks and handedness, calibration progression, Gesture Academy, gesture-based instrument selection, gesture switching, tracking-loss recovery, AudioContext recovery after backgrounding, portrait and landscape layouts, tracking-loss messaging, and actual sound generation for AETHER Strings, Air Piano, Air Drums, Theremin, Air Synth and Air Conductor. Record device and browser evidence before release.
