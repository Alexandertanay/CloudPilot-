
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_discovery_endpoint():
    response = client.get("/api/v1/discovery")

    assert response.status_code == 200

    result = response.json()

    assert result["success"] is True
    assert "data" in result
    assert "resources" in result["data"]


def test_recommendations_endpoint():
    response = client.get("/api/v1/recommendations")

    assert response.status_code == 200

    result = response.json()

    assert result["success"] is True
    assert "data" in result
    assert isinstance(result["data"], list)


def test_history_endpoint():
    response = client.get("/api/v1/history")

    assert response.status_code == 200

    result = response.json()

    assert result["success"] is True
    assert "data" in result
