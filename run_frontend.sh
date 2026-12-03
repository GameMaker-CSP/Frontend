#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# macOS ships an old Ruby; prefer Homebrew Ruby when it is installed.
if command -v brew >/dev/null 2>&1; then
    ruby_prefix="$(brew --prefix ruby 2>/dev/null || true)"
    if [ -n "$ruby_prefix" ] && [ -x "$ruby_prefix/bin/ruby" ]; then
        export PATH="$ruby_prefix/bin:$PATH"
    fi
fi
export BUNDLE_GEMFILE="$PWD/Gemfile.local"
bundle check || bundle install

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-4700}"
LIVERELOAD_PORT="${LIVERELOAD_PORT:-35729}"

# A crashed or backgrounded Jekyll server holds these ports. Stop only the
# previous Jekyll dev server so restarts do not fail inside LiveReload.
free_port() {
    local port="$1" pids pid
    pids="$(lsof -ti "tcp:${port}" -sTCP:LISTEN 2>/dev/null || true)"
    [ -z "$pids" ] && return 0
    for pid in $pids; do
        if ! ps -p "$pid" -o command= 2>/dev/null | grep -q "jekyll serve"; then
            echo "Port $port is in use by another process (PID $pid)." >&2
            exit 1
        fi
    done
    echo "Stopping previous Jekyll server on port $port..."
    kill $pids 2>/dev/null || true
    for _ in {1..20}; do
        lsof -ti "tcp:${port}" -sTCP:LISTEN >/dev/null 2>&1 || return 0
        sleep 0.25
    done
    echo "Could not stop the previous Jekyll server on port $port." >&2
    exit 1
}

free_port "$PORT"
free_port "$LIVERELOAD_PORT"

exec bundle exec jekyll serve --config _config.yml,_config.local.yml \
    --host "$HOST" --port "$PORT" --livereload --livereload-port "$LIVERELOAD_PORT"
