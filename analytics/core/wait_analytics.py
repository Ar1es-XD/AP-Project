"""
Queueing Theory & Erlang-C Wait-Time Analytics Engine.
Author: Person B (Aarpan)
Course: Advanced Programming (AP) Project

Mathematical Foundations:
1. Traffic Intensity (Offered Load):
   a = lambda / mu  (in Erlangs)

2. Server Utilization:
   rho = a / c = lambda / (c * mu)
   Stability Condition: rho < 1.0

3. Erlang-C Formula (Probability that an arriving customer must wait):
   P(Wait > 0) = C(c, a) = [ (a^c / c!) * (1 / (1 - rho)) ] /
                           [ sum_{k=0}^{c-1} (a^k / k!) + (a^c / c!) * (1 / (1 - rho)) ]

4. Mean Waiting Time in Queue for Arrivals:
   W_q = C(c, a) / (c * mu - lambda)  (in hours)

5. Backlog Queue Delay for existing waiting patients (FIFO):
   W_backlog = queue_depth / (c * mu)  (in hours)

6. Total Expected Wait Duration:
   W_total = W_q + W_backlog
"""

import math
from typing import Dict, Any


def calculate_erlang_c(
    active_doctors: int,
    arrival_rate: float,
    service_rate: float,
    queue_depth: int = 0,
) -> Dict[str, Any]:
    """
    Computes Erlang-C wait time estimation for M/M/c multi-server queues.

    Parameters:
    - active_doctors (c): Number of concurrently active clinical servers (c >= 0).
    - arrival_rate (lambda): Average patient arrivals per hour (lambda >= 0).
    - service_rate (mu): Average service capacity per doctor per hour (mu > 0).
    - queue_depth: Number of patients currently waiting ahead in the queue (>= 0).

    Returns dictionary containing:
    - expected_wait_minutes_min: Conservative lower-bound wait time in minutes.
    - expected_wait_minutes_max: Conservative upper-bound wait time in minutes.
    - probability_of_wait: Erlang-C delay probability C(c, a) rounded to 4 decimals.
    - system_utilization: Traffic intensity rho rounded to 4 decimals.
    - status: UNAVAILABLE_ZERO_DOCTORS, OVERLOADED, or CALCULATED.
    """
    if active_doctors <= 0:
        return {
            "expected_wait_minutes_min": -1,
            "expected_wait_minutes_max": -1,
            "probability_of_wait": 1.0,
            "system_utilization": 1.0,
            "status": "UNAVAILABLE_ZERO_DOCTORS",
        }

    if service_rate <= 0:
        raise ValueError("Service rate (mu) must be strictly greater than 0")

    if arrival_rate < 0:
        raise ValueError("Arrival rate (lambda) cannot be negative")

    queue_depth = max(0, queue_depth)
    c = active_doctors
    lam = float(arrival_rate)
    mu = float(service_rate)

    # 1. Calculate offered load (a) and system utilization (rho)
    a = lam / mu
    rho = a / c

    # System unstable / saturated (arrival rate exceeds combined service capacity)
    if rho >= 1.0:
        return {
            "expected_wait_minutes_min": -1,
            "expected_wait_minutes_max": -1,
            "probability_of_wait": 1.0,
            "system_utilization": 1.0,
            "status": "OVERLOADED",
        }

    # If zero arrivals and empty queue, expected wait is 0
    if lam == 0.0 and queue_depth == 0:
        return {
            "expected_wait_minutes_min": 0,
            "expected_wait_minutes_max": 0,
            "probability_of_wait": 0.0,
            "system_utilization": 0.0,
            "status": "CALCULATED",
        }

    # 2. Erlang-C Probability of Delay C(c, a) using stable iterative term expansion
    # sum_{k=0}^{c-1} (a^k / k!)
    term = 1.0
    sum_terms = 1.0
    for k in range(1, c):
        term *= (a / k)
        sum_terms += term

    term_c = term * (a / c)
    c_term = term_c / (1.0 - rho)
    denominator = sum_terms + c_term

    p_wait = (c_term / denominator) if denominator > 0 else 0.0
    p_wait = max(0.0, min(1.0, p_wait))

    # 3. Expected wait time for arriving patients in queue: Wq = C(c, a) / (c*mu - lambda)
    capacity_excess = (c * mu) - lam
    wq_hours = (p_wait / capacity_excess) if capacity_excess > 0 else 0.0
    wq_minutes = wq_hours * 60.0

    # 4. Backlog delay due to patients already waiting ahead: queue_depth / (c * mu)
    backlog_hours = queue_depth / (c * mu)
    backlog_minutes = backlog_hours * 60.0

    total_expected_minutes = wq_minutes + backlog_minutes

    # 5. Compute realistic min/max confidence bounds for clinical display
    if total_expected_minutes <= 0.5:
        wait_min = 0
        wait_max = int(math.ceil(total_expected_minutes))
    else:
        wait_min = max(1, int(math.floor(total_expected_minutes * 0.8)))
        wait_max = max(wait_min + 1, int(math.ceil(total_expected_minutes * 1.25)))

    return {
        "expected_wait_minutes_min": wait_min,
        "expected_wait_minutes_max": wait_max,
        "probability_of_wait": round(p_wait, 4),
        "system_utilization": round(rho, 4),
        "status": "CALCULATED",
    }
