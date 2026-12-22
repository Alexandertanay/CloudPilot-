
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from app.database import init_db
from app.api.routes import router
from app.core.config import settings
from app.core.logging_config import setup_logging


# Initialize centralized logging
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
async def request_logging_middleware(
    request: Request,
    call_next
):
    start_time = time.perf_counter()

    try:
        response = await call_next(request)

        duration = time.perf_counter() - start_time

        logger.info(
            "%s %s | Status: %s | Duration: %.3fs",
            request.method,
            request.url.path,
            response.status_code,
            duration,
        )

        return response

    except Exception:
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
        "status": "healthy"
    }



