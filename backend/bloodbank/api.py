"""Local role-based workspace with an optional reports-only deployment."""
from contextlib import asynccontextmanager
import os

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from .published import reports


def guard(request: Request):
    from .database import read_only

    if (request.app.state.mode == "records" or read_only()) and request.method not in {"GET", "HEAD", "OPTIONS"} and request.url.path != "/api/auth/login":
        raise HTTPException(403, "This workspace is read-only")


@asynccontextmanager
async def lifespan(api):
    if api.state.mode == "records":
        from .database import get_db
        from .records import workspace
        with workspace() as sessions:
            def records_db():
                with sessions() as db:
                    yield db
            api.dependency_overrides[get_db] = records_db
            try:
                yield
            finally:
                del api.dependency_overrides[get_db]
        return
    if api.state.mode == "demo":
        from .database import init_db, read_only
        # Never populate a custom database or reset an existing workspace.
        if os.environ.get("BLOODBANK_DB_PATH") or read_only():
            init_db()
        else:
            from .seed import seed
            seed()
    yield


def create_app(mode="demo"):
    if mode not in {"published", "records", "demo"}:
        raise ValueError("BLOODBANK_MODE must be records, published or demo")

    api = FastAPI(title="The Blood Desk", version="3.1.0", lifespan=lifespan)
    api.state.mode = mode
    api.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
        allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
    )

    @api.get("/api/workspace")
    def workspace():
        return {"mode": mode}

    # Loading the reviewed files at startup prevents a failed report validation
    # from silently opening a demo or exposing a directory of uploaded files.
    published = reports()

    @api.get("/api/public/reports")
    def public_reports():
        return published

    if mode == "published":
        @api.get("/api/health")
        def health():
            return {"status": "ok", "mode": mode, "database": "disabled"}
    else:
        from .routers import accounts, donors, evidence, monitoring, operations, requests, system, transfers

        for module in (accounts, system, operations, donors, requests, evidence, transfers, monitoring):
            api.include_router(module.router, dependencies=[Depends(guard)])
    return api


app = create_app(os.environ.get("BLOODBANK_MODE", "records"))
