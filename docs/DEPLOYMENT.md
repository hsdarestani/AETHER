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
2. Put the official MediaPipe `hand_landmarker.task` at `public/models/hand_landmarker.task` before the build. The model is intentionally not committed as a binary.
3. Run the workflow or build locally with `docker build -t aether:latest .`.
4. Start the isolated container with `docker compose -f docker-compose.aether.yml up -d --build`.
5. Add a dedicated Caddy site block that proxies `aether.smarbiz.sbs` to `127.0.0.1:4180` and let Caddy issue HTTPS. Do not edit the existing BeOnMeet site block.
6. Validate and reload the proxy only after the AETHER container health check passes.
7. Verify `curl -fsS https://aether.smarbiz.sbs/` and inspect the browser diagnostic panel.

## Observed pre-deployment state

Before AETHER deployment, `http://aether.smarbiz.sbs/` returned the stock Nginx welcome page while HTTPS returned HTTP 503 with an upstream connection failure. This is consistent with a missing or inactive TLS reverse-proxy route for AETHER. It is not evidence that the AETHER application is running.

## Rollback

Keep the previous image tag. If a release fails, stop only the AETHER container and restore the previous image tag. Do not restart shared BeOnMeet services.

## Physical-camera acceptance

The execution environment has no physical camera and cannot certify real-device behavior. On each target browser, verify camera permission, mirrored rendering, both-hand tracking, calibration progression, string creation, string plucking, instrument selection through pointing and pinch, upward open-palm switching, audio context recovery after backgrounding, portrait layout, and tracking-loss messaging.
