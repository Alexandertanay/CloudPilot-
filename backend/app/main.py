
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import init_db
from app.api.routes import router
from app.core.config import settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables when the backend starts
    init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME + " API",
    description="Cloud infrastructure intelligence platform",
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
    lifespan=lifespan,
)

# Register API routes
app.include_router(
    router,
    prefix="/api/v1",
)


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


