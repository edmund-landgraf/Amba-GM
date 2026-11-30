#!/usr/bin/env bash
set -eu
AMBA_ENV="${AMBA_ENV:-$HOME/node-sites/AdventureMakerByAct/.env}"
GM_ENV="${GM_ENV:-$HOME/node-sites/Amba-GM/.env}"
DATA_DIR="${AMBA_GM_DATA_DIR:-$HOME/amba-gm-data}"
ORIGIN="${AMBA_GM_RUNTIME_ORIGIN:-https://amba-gm.unwhelm.online}"
BACKEND="${AMBA_GM_RUNTIME_BACKEND:-postgres}"
API_BASE="${AMBA_GM_API_BASE:-https://amba.unwhelm.online/api/v1}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

case "$BACKEND" in
  postgres)
    node "$SCRIPT_DIR/check-sqlite-cutover.mjs" "$GM_ENV" "$DATA_DIR"
    ;;
  sqlite) ;;
  *) echo "Unknown GM runtime backend: $BACKEND" >&2; exit 1 ;;
esac

if [ -L "$GM_ENV" ] || { [ -e "$GM_ENV" ] && [ ! -f "$GM_ENV" ]; }; then
  echo "GM_ENV must be a regular file, not a symlink." >&2
  exit 1
fi
# Stage privately and replace only after successful preflight and rendering.
umask 077
TEMP_ENV="$(mktemp "$(dirname -- "$GM_ENV")/.gm-env.XXXXXXXX")"
trap 'rm -f -- "$TEMP_ENV"' EXIT

if [ "$BACKEND" = "postgres" ]; then
cat >"$TEMP_ENV" <<EOF
# Amba-GM server (Node 22.13+). Do not commit.
PORT=3010
AMBA_GM_RUNTIME_BACKEND=postgres
AMBA_GM_RUNTIME_ORIGIN=$ORIGIN
AMBA_GM_API_BASE=$API_BASE
EOF
else
SECRET="$(grep '^AMBA_GM_RUNTIME_SECRET=' "$AMBA_ENV" | cut -d= -f2-)"
if ! [[ "$SECRET" =~ ^[a-fA-F0-9]{64}$ ]]; then
  echo "AMBA runtime secret missing or invalid." >&2
  exit 1
fi
mkdir -p "$DATA_DIR"
chmod 700 "$DATA_DIR"
cat >"$TEMP_ENV" <<EOF
# Amba-GM server (Node 22.13+). Do not commit.
PORT=3010
AMBA_GM_RUNTIME_BACKEND=sqlite
AMBA_GM_RUNTIME_SECRET=$SECRET
AMBA_GM_RUNTIME_ORIGIN=$ORIGIN
AMBA_GM_DATA_DIR=$DATA_DIR
EOF
fi
chmod 600 "$TEMP_ENV"
mv -f -- "$TEMP_ENV" "$GM_ENV"
echo "Updated $GM_ENV (secret redacted):"
grep -v SECRET "$GM_ENV"
