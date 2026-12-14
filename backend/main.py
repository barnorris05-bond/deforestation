"""FastAPI application entrypoint for Multi-Temporal Deforestation & GFW Gap Analysis."""

from __future__ import annotations

import json
import logging
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import settings
from backend.routers.geospatial import router as geospatial_router
from backend.routers.health import router as health_router
from backend.routers.inference import router as inference_router
from backend.routers.metrics import router as metrics_router


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        return json.dumps(payload)


handler = logging.StreamHandler()
handler.setFormatter(JsonLogFormatter())
logger = logging.getLogger("deforestation.api")
logger.setLevel(logging.INFO)
if not logger.handlers:
    logger.addHandler(handler)


RATE_LIMIT_MAX = 120
RATE_LIMIT_WINDOW_SEC = 60.0
_request_windows: dict[str, deque[float]] = defaultdict(deque)


def create_app() -> FastAPI:
    app = FastAPI(
        title="TERRA // GAP-NET Inference & Geospatial Telemetry API",
        description=(
            "Calibrated ResNet50 (T=0.5794) Sentinel-2 land-cover inference and "
            "Q1-Q4 Global Forest Watch spatial gap analysis backend."
        ),
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_origin_regex=settings.allowed_origin_regex,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def telemetry_and_rate_limit_middleware(request: Request, call_next):
        start = time.perf_counter()
        client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        window = _request_windows[client_ip]
        while window and now - window[0] > RATE_LIMIT_WINDOW_SEC:
            window.popleft()
        window.append(now)
        remaining = max(0, RATE_LIMIT_MAX - len(window))

        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        response.headers["X-RateLimit-Limit"] = str(RATE_LIMIT_MAX)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-RateLimit-Window"] = f"{int(RATE_LIMIT_WINDOW_SEC)}s"
        response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"

        logger.info(
            json.dumps(
                {
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": response.status_code,
                    "duration_ms": round(elapsed_ms, 2),
                }
            )
        )
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": "http_error", "detail": str(exc.detail)},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.error("Unhandled API exception: %s", exc, exc_info=True)
        return JSONResponse(
            status_code=500,
            content={
                "error": "internal_server_error",
                "detail": "An unexpected error occurred while processing the request.",
            },
        )

    app.include_router(health_router)
    app.include_router(metrics_router)
    app.include_router(inference_router)
    app.include_router(geospatial_router)
    return app


app = create_app()
