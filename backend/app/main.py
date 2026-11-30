
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import init_db
from app.api.routes import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite tables when the backend starts
    init_db()
    yield


app = FastAPI(
    title="CloudPilot API",
    description="Cloud infrastructure intelligence platform",
    version="1.0.0",
    lifespan=lifespan
)


# Register API routes
app.include_router(
    router,
    prefix="/api/v1"
)


@app.get("/")
def root():
    return {
        "success": True,
        "message": "Welcome to CloudPilot API"
    }


@app.get("/health")
def health_check():
    return {
        "success": True,
        "status": "healthy"
    }

