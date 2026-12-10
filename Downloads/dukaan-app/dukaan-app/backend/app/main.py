from contextlib import asynccontextmanager

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db import Base, engine
from .routers import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)  # swap for Alembic migrations before real use
    yield


app = FastAPI(title="Dukaan AI Sync", version="0.1.0", lifespan=lifespan)
# The Android app's WebView runs at https://localhost (Capacitor). Add your web origin via
# CORS_ORIGINS="https://a.example,https://b.example" if you also serve a web version.
_origins = ["https://localhost", "http://localhost", "capacitor://localhost"]
_origins += [o for o in os.getenv("CORS_ORIGINS", "").split(",") if o]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(router)


@app.get("/health", tags=["meta"])
def health():
    return {"ok": True}
