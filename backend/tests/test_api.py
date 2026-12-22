
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_root_endpoint():
    response = client.get("/")

    assert response.status_code == 200

    data = response.json()

    assert data["success"] is True
    assert data["message"] == "Welcome to CloudPilot API"


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_discovery_endpoint():
    response = client.get("/api/v1/discovery")

    assert response.status_code == 200

    body = response.json()

    assert body["success"] is True
    assert "account" in body["data"]
    assert "summary" in body["data"]
    assert "resources" in body["data"]


def test_recommendations_endpoint():
    response = client.get("/api/v1/recommendations")

    assert response.status_code == 200


def test_history_endpoint():
    response = client.get("/api/v1/history")

    assert response.status_code == 200


def test_costs_endpoint():
    response = client.get("/api/v1/costs")

    assert response.status_code == 200

