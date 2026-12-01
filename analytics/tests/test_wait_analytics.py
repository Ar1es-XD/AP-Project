"""
Unit Tests for Queueing Theory & Erlang-C Wait-Time Analytics.
Author: Person B (Aarpan)
"""

import pytest
from core.wait_analytics import calculate_erlang_c
from fastapi.testclient import TestClient
from main import app, INTERNAL_SHARED_SECRET

client = TestClient(app)
AUTH_HEADERS = {"x-internal-secret": INTERNAL_SHARED_SECRET}


def test_erlang_c_zero_doctors():
    result = calculate_erlang_c(active_doctors=0, arrival_rate=5.0, service_rate=4.0)
    assert result["status"] == "UNAVAILABLE_ZERO_DOCTORS"
    assert result["expected_wait_minutes_min"] == -1
    assert result["expected_wait_minutes_max"] == -1
    assert result["probability_of_wait"] == 1.0
    assert result["system_utilization"] == 1.0


def test_erlang_c_overloaded():
    # 2 doctors, arrival 10/hr, service 4/hr -> capacity 8/hr -> rho = 1.25 >= 1.0
    result = calculate_erlang_c(active_doctors=2, arrival_rate=10.0, service_rate=4.0)
    assert result["status"] == "OVERLOADED"
    assert result["expected_wait_minutes_min"] == -1
    assert result["expected_wait_minutes_max"] == -1
    assert result["probability_of_wait"] == 1.0
    assert result["system_utilization"] == 1.0


def test_erlang_c_single_server_mm1():
    # M/M/1 queue: c=1, lambda=3, mu=4 -> rho = 0.75
    # For M/M/1, P(wait) = rho = 0.75
    # Wq = lambda / (mu * (mu - lambda)) = 3 / (4 * 1) = 0.75 hours = 45 minutes
    result = calculate_erlang_c(active_doctors=1, arrival_rate=3.0, service_rate=4.0, queue_depth=0)
    assert result["status"] == "CALCULATED"
    assert result["probability_of_wait"] == 0.75
    assert result["system_utilization"] == 0.75
    # Expected wait ~45 mins -> min ~36, max ~57
    assert 30 <= result["expected_wait_minutes_min"] <= 40
    assert 50 <= result["expected_wait_minutes_max"] <= 60


def test_erlang_c_multi_server_mmc():
    # c=2, lambda=6, mu=4 -> a = 1.5, rho = 0.75
    # P(wait) = C(2, 1.5) = 4.5 / 7.0 = 0.6429
    # Wq = 0.642857 / (8 - 6) = 0.3214 hours = 19.28 minutes
    result = calculate_erlang_c(active_doctors=2, arrival_rate=6.0, service_rate=4.0, queue_depth=0)
    assert result["status"] == "CALCULATED"
    assert result["probability_of_wait"] == 0.6429
    assert result["system_utilization"] == 0.75
    assert result["expected_wait_minutes_min"] >= 10
    assert result["expected_wait_minutes_max"] >= result["expected_wait_minutes_min"]


def test_erlang_c_with_queue_depth():
    # Queue depth adds deterministic backlog delay
    no_queue = calculate_erlang_c(active_doctors=2, arrival_rate=4.0, service_rate=4.0, queue_depth=0)
    with_queue = calculate_erlang_c(active_doctors=2, arrival_rate=4.0, service_rate=4.0, queue_depth=5)
    assert with_queue["expected_wait_minutes_min"] > no_queue["expected_wait_minutes_min"]
    assert with_queue["expected_wait_minutes_max"] > no_queue["expected_wait_minutes_max"]


def test_erlang_c_empty_queue_zero_arrival():
    result = calculate_erlang_c(active_doctors=2, arrival_rate=0.0, service_rate=4.0, queue_depth=0)
    assert result["status"] == "CALCULATED"
    assert result["probability_of_wait"] == 0.0
    assert result["system_utilization"] == 0.0
    assert result["expected_wait_minutes_min"] == 0
    assert result["expected_wait_minutes_max"] == 0


def test_erlang_c_invalid_inputs():
    with pytest.raises(ValueError, match="Service rate"):
        calculate_erlang_c(active_doctors=2, arrival_rate=4.0, service_rate=0.0)

    with pytest.raises(ValueError, match="Arrival rate"):
        calculate_erlang_c(active_doctors=2, arrival_rate=-1.0, service_rate=4.0)


def test_estimate_endpoint_authorized():
    payload = {
        "department_id": "dept-1234",
        "active_doctors": 2,
        "arrival_rate": 6.0,
        "service_rate": 4.0,
        "queue_depth": 1,
    }
    response = client.post("/estimate", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["department_id"] == "dept-1234"
    assert data["status"] == "CALCULATED"
    assert data["probability_of_wait"] == 0.6429
    assert data["system_utilization"] == 0.75
    assert data["expected_wait_minutes_min"] > 0
    assert data["expected_wait_minutes_max"] >= data["expected_wait_minutes_min"]


def test_estimate_endpoint_unauthorized():
    payload = {
        "department_id": "dept-1234",
        "active_doctors": 2,
        "arrival_rate": 6.0,
        "service_rate": 4.0,
        "queue_depth": 0,
    }
    response = client.post("/estimate", json=payload, headers={"x-internal-secret": "wrong-secret"})
    assert response.status_code == 401
