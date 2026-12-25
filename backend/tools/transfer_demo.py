"""Run the persistent local rehearsal without touching regular workspaces."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import uvicorn
from fastapi.staticfiles import StaticFiles


def main():
    frontend = Path(__file__).resolve().parents[2] / "frontend"
    build = frontend / "node_modules/react-scripts/scripts/build.js"
    if not build.exists():
        raise SystemExit("Run npm ci in frontend before starting the transfer simulation.")
    with TemporaryDirectory(prefix="blood-desk-simulation-") as directory:
        root = Path(directory)
        public = root / "public"
        # Never reuse a records session, a user's database, or a private courier file.
        os.environ["BLOODBANK_MODE"] = "demo"
        folder = Path.home() / ".blood-desk" / "transfer-simulation"
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        database = folder / "scenario.sqlite3"
        if database.is_symlink():
            raise RuntimeError("Expected a dedicated local simulation file.")
        os.environ["BLOODBANK_DB_PATH"] = str(database)
        os.environ.pop("BLOODBANK_COURIER_SCHEDULE", None)
        os.environ.pop("SECRET_KEY", None)
        from bloodbank.database import engine, read_only, SessionLocal
        if read_only():
            raise SystemExit("This installation is configured as read-only.")
        from bloodbank.api import app
        from bloodbank.simulation import initialize, install

        subprocess.run(
            ["node", str(build)], cwd=frontend, check=True,
            env={**os.environ, "BUILD_PATH": str(public), "GENERATE_SOURCEMAP": "false",
                 "REACT_APP_TRANSFER_SIMULATION": "true", "REACT_APP_API_URL": "http://127.0.0.1:8001"},
        )
        try:
            initialize(engine, fresh=not database.exists())
            install(app, SessionLocal)
            app.mount("/", StaticFiles(directory=public, html=True), name="simulation")
            uvicorn.run(app, host="127.0.0.1", port=8001)
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
