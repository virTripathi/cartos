#!/usr/bin/env bash
# Start every CartOS workspace app in its own terminal (from repo root).
#
# Usage:
#   chmod +x ./setup.sh && ./setup.sh
#
# Prefer: from repo root run `npm run dev` (Turbo dev for ./apps/*).
# Windows (Git Bash / MSYS): optional `cmd` window per app (`start ... cmd /k`).
# macOS: generates `.cartos-dev-launch/*.command` and `open`s each (Terminal.app).
# Linux: gnome-terminal (tabs) or xterm, using `.cartos-dev-launch/*.sh`.
#
# Requires npm on PATH.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCH_DIR="$ROOT/.cartos-dev-launch"

if ! command -v npm >/dev/null 2>&1; then
  echo 'npm is required on PATH.' >&2
  exit 1
fi

LAUNCH_ROWS=(
  "commerce-core|@cartos/commerce-core"
  "event-engine|@cartos/event-engine"
  "ai-engine|@cartos/ai-engine"
  "messaging-gateway|@cartos/messaging-gateway"
  "mcp-server|@cartos/mcp-server"
  "payments|@cartos/payments"
  "auth-server|@cartos/auth-server"
  "admin-panel|@cartos/admin-panel"
)

safe_name() {
  printf '%s' "$1" | tr -c 'a-zA-Z0-9._-' '_'
}

write_launch_scripts() {
  rm -rf "$LAUNCH_DIR"
  mkdir -p "$LAUNCH_DIR"
  local row title filter base
  for row in "${LAUNCH_ROWS[@]}"; do
    IFS='|' read -r title filter <<<"$row"
    base="$(safe_name "$title")"
    cat >"$LAUNCH_DIR/${base}.sh" <<EOF
#!/usr/bin/env bash
cd "$(printf '%s\n' "$ROOT")"
exec npm run dev --workspace="$(printf '%s\n' "$filter")"
EOF
    chmod +x "$LAUNCH_DIR/${base}.sh"
  done
}

launch_windows_start() {
  local title="$1"
  local filter="$2"
  local batchcmd
  batchcmd="cd /d \"$ROOT\" && npm run dev --workspace=$filter"
  cmd.exe /c start "$title" cmd /k "$batchcmd"
}

launch_linux_gnome() {
  local args=() row title filter base inner
  for row in "${LAUNCH_ROWS[@]}"; do
    IFS='|' read -r title filter <<<"$row"
    base="$(safe_name "$title")"
    inner="exec bash $(printf '%q' "$LAUNCH_DIR/${base}.sh"); echo; echo '[$title] exited ('\$?'). Press Enter.'; read _"
    args+=(--tab --title="$title" -- bash -c "$inner")
  done
  gnome-terminal "${args[@]}" >/dev/null 2>&1 &
}

launch_linux_xterm() {
  local row title filter base
  for row in "${LAUNCH_ROWS[@]}"; do
    IFS='|' read -r title filter <<<"$row"
    base="$(safe_name "$title")"
    xterm -title "$title" -e bash --noprofile --norc -c "bash $(printf '%q' "$LAUNCH_DIR/${base}.sh"); exec bash" &
  done
}

launch_macos_terminal() {
  local row title filter base
  for row in "${LAUNCH_ROWS[@]}"; do
    IFS='|' read -r title filter <<<"$row"
    base="$(safe_name "$title")"
    cp "$LAUNCH_DIR/${base}.sh" "$LAUNCH_DIR/${base}.command"
    chmod +x "$LAUNCH_DIR/${base}.command"
    open "$LAUNCH_DIR/${base}.command"
  done
}

free_ports_root() {
  (cd "$ROOT" && npm run free:dev-ports) || true
}

# --- Windows (Git Bash / MSYS / Cygwin) ---
if [[ "${OSTYPE:-}" == msys* || "${OSTYPE:-}" == cygwin* ]]; then
  echo 'Freeing CartOS dev ports (root kill-port sweep)...'
  free_ports_root
  echo "Launching ${#LAUNCH_ROWS[@]} apps (separate cmd windows)..."
  for row in "${LAUNCH_ROWS[@]}"; do
    IFS='|' read -r title filter <<<"$row"
    launch_windows_start "$title" "$filter"
  done
  echo "Done."
  exit 0
fi

write_launch_scripts

echo 'Freeing CartOS dev ports (root kill-port sweep)...'
free_ports_root

# --- macOS ---
if [[ "$(uname -s)" == "Darwin" ]]; then
  echo "Launching ${#LAUNCH_ROWS[@]} apps via Terminal.app (.command files in $LAUNCH_DIR)..."
  launch_macos_terminal
  echo "Done."
  exit 0
fi

# --- Linux ---
if command -v gnome-terminal >/dev/null 2>&1; then
  echo "Launching ${#LAUNCH_ROWS[@]} apps in gnome-terminal (tabs)..."
  launch_linux_gnome
  echo "Done."
  exit 0
fi

if command -v xterm >/dev/null 2>&1; then
  echo "Launching ${#LAUNCH_ROWS[@]} apps in xterm windows..."
  launch_linux_xterm
  echo "Done."
  exit 0
fi

echo "No supported terminal found (gnome-terminal / xterm). From $ROOT run:" >&2
for row in "${LAUNCH_ROWS[@]}"; do
  IFS='|' read -r title filter <<<"$row"
  echo "  (${title}) npm run dev --workspace=${filter}" >&2
done
exit 1
