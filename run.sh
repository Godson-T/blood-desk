#!/usr/bin/env bash
# One-command launcher for the Blood Bank Prediction & Redistribution System
# Usage: ./run.sh
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 1. Create venv if it doesn't exist
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

# 2. Activate venv
source venv/bin/activate

# 3. Install backend dependencies
echo "Installing backend dependencies..."
pip install -q -r backend/requirements.txt

# 4. Seed the database
echo "Seeding database..."
(cd backend && python seed_data.py)

# 5. Start backend in the background
echo "Starting FastAPI backend on :8000..."
(cd backend && uvicorn main:app --host 0.0.0.0 --port 8000) &
BACKEND_PID=$!

# 6. Install frontend dependencies & start
echo "Installing frontend dependencies..."
(cd frontend && npm install --silent)

echo "Starting React frontend on :3000..."
trap "kill $BACKEND_PID" EXIT
(cd frontend && npm start)
