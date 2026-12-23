#!/usr/bin/env bash
# Local development for The Blood Desk.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

export BLOODBANK_MODE=records
requirements=backend/requirements.txt
case "${1:-}" in
    ""|--records) ;;
    --demo) export BLOODBANK_MODE=demo ;;
    --published) export BLOODBANK_MODE=published; requirements=backend/requirements-published.txt ;;
    *) echo "Usage: bash run.sh [--records|--demo|--published]" >&2; exit 2 ;;
esac

if [ ! -d venv ]; then python3 -m venv venv; fi
source venv/bin/activate
python -m pip install -q -r "$requirements"

(cd frontend && npm ci)
(cd backend && exec python -m uvicorn main:app --host 127.0.0.1 --port 8000) &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT
(cd frontend && HOST=127.0.0.1 npm start)
