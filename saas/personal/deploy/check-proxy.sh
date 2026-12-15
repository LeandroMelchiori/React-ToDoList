#!/bin/sh
# Local-only fixture. Run from saas/personal with the oidc-check prerequisites.
set -eu
: "${TLS_CERT_FILE:?}" "${TLS_KEY_FILE:?}" "${TRAEFIK_TEST_BIN:?}"
tmpdir=$(mktemp -d)
cleanup() {
  if [ -n "${proxy_pid:-}" ]; then kill "$proxy_pid" 2>/dev/null || true; wait "$proxy_pid" || true; fi
  rm -f "$tmpdir/dynamic.yaml"
  rmdir "$tmpdir"
}
trap cleanup EXIT
cat > "$tmpdir/dynamic.yaml" <<CONFIG
tls:
  certificates:
    - certFile: "$TLS_CERT_FILE"
      keyFile: "$TLS_KEY_FILE"
http:
  routers:
    taskflow-check:
      rule: "Host(\`localhost\`)"
      entryPoints: [websecure]
      tls: {}
      middlewares: [private]
      service: app
  middlewares:
    private:
      ipAllowList: {sourceRange: ["127.0.0.1/32"]}
  services:
    app:
      loadBalancer:
        servers: [{url: "http://127.0.0.1:4292"}]
CONFIG
"$TRAEFIK_TEST_BIN" --entrypoints.websecure.address=127.0.0.1:4290 \
  --providers.file.filename="$tmpdir/dynamic.yaml" --global.checknewversion=false \
  --global.sendanonymoususage=false --log.level=ERROR &
proxy_pid=$!
NODE_ENV=test node oidc-check.mjs --behind-proxy
