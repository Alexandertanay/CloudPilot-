
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST

from app.database import init_db
from app.api.routes import router
from app.core.config import settings
from app.core.logging_config import setup_logging
from app.core.metrics import (
    REQUEST_COUNT,
    REQUEST_DURATION,
    REQUEST_ERRORS,
)

setup_logging()
logger = logging.getLogger("cloudpilot.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting CloudPilot API")
    init_db()
    logger.info("Database initialized successfully")
    yield
    logger.info("Shutting down CloudPilot API")


app = FastAPI(
    title=settings.APP_NAME + " API",
    description="Cloud infrastructure intelligence platform",
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
    lifespan=lifespan,
)


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    start_time = time.perf_counter()

    try:
        response = await call_next(request)
        duration = time.perf_counter() - start_time

        endpoint = request.url.path
        method = request.method
        status_code = response.status_code

        REQUEST_COUNT.labels(
            method=method,
            endpoint=endpoint,
            status_code=str(status_code),
        ).inc()

        REQUEST_DURATION.labels(
            method=method,
            endpoint=endpoint,
        ).observe(duration)

        if status_code >= 500:
            REQUEST_ERRORS.labels(
                method=method,
                endpoint=endpoint,
            ).inc()

        logger.info(
            "%s %s | Status: %s | Duration: %.3fs",
            method,
            endpoint,
            status_code,
            duration,
        )

        return response

    except Exception:
        duration = time.perf_counter() - start_time

        REQUEST_COUNT.labels(
            method=request.method,
            endpoint=request.url.path,
            status_code="500",
        ).inc()

        REQUEST_DURATION.labels(
            method=request.method,
            endpoint=request.url.path,
        ).observe(duration)

        REQUEST_ERRORS.labels(
            method=request.method,
            endpoint=request.url.path,
        ).inc()

        logger.exception(
            "Request failed: %s %s",
            request.method,
            request.url.path,
        )
        raise


app.include_router(router, prefix="/api/v1")


@app.get("/")
def root():
    return {
        "success": True,
        "message": "Welcome to CloudPilot API",
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/health")
def health_check():
    return {
        "success": True,
        "status": "healthy",
    }


@app.get("/metrics", include_in_schema=False)
def metrics():
    return Response(
        content=generate_latest(),
        media_type=CONTENT_TYPE_LATEST,
    )




