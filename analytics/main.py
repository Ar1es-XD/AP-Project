import os
import secrets
from fastapi import FastAPI, Header, HTTPException, status, Depends
from pydantic import BaseModel, Field
from typing import Optional
from routers.city_router import city_router

app = FastAPI(
    title="Hospital Queue & Regional Analytics Engine",
    description="Dual-backend microservice: Erlang-C wait-time estimation & Regional Healthcare Strain Index (HSI)",
    version="2.0.0"
)

# Shared secret verification
INTERNAL_SHARED_SECRET = os.getenv("ANALYTICS_SHARED_SECRET") or os.getenv("ANALYTICS_SECRET") or "dev-analytics-secret"


def verify_shared_secret(
    x_internal_secret: Optional[str] = Header(None),
    x_analytics_secret: Optional[str] = Header(None)
):
    """
    Constant-time comparison guard ensuring only authenticated backend callers access the service.
    Accepts either X-Internal-Secret or X-Analytics-Secret header.
    """
    secret_candidate = x_internal_secret or x_analytics_secret
    if not secret_candidate or not secrets.compare_digest(
        secret_candidate.encode("utf-8"),
        INTERNAL_SHARED_SECRET.encode("utf-8")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Invalid or missing internal shared secret."
        )


# Mount Person C's Regional City Analytics Router
app.include_router(city_router, dependencies=[Depends(verify_shared_secret)])


class EstimateRequest(BaseModel):
    department_id: str
    active_doctors: int = Field(..., ge=0, description="Active doctors (c)")
    arrival_rate: float = Field(..., ge=0, description="Arrivals per hour (lambda)")
    service_rate: float = Field(..., gt=0, description="Service per doctor per hour (mu)")
    queue_depth: int = Field(0, ge=0, description="Number of patients currently ahead in queue")


class EstimateResponse(BaseModel):
    department_id: str
    expected_wait_minutes_min: int
    expected_wait_minutes_max: int
    probability_of_wait: float
    system_utilization: float
    status: str


@app.get("/health", tags=["Monitoring"])
def health_check():
    """
    Health check endpoint returning microservice version and engine status.
    """
    return {
        "status": "healthy",
        "service": "hospital-analytics-triple-engine",
        "version": "2.0.0"
    }


@app.post(
    "/estimate",
    response_model=EstimateResponse,
    tags=["Wait Estimation"],
    dependencies=[Depends(verify_shared_secret)]
)
def estimate_wait_time(payload: EstimateRequest):
    """
    Estimate wait time for a patient.
    """
    count = payload.active_doctors
    lam = payload.arrival_rate
    mu = payload.service_rate

    if count == 0:
        return EstimateResponse(
            department_id=payload.department_id,
            expected_wait_minutes_min=-1,
            expected_wait_minutes_max=-1,
            probability_of_wait=1.0,
            system_utilization=1.0,
            status="UNAVAILABLE_ZERO_DOCTORS"
        )

    rho = lam / (count * mu)

    if rho >= 1.0:
        return EstimateResponse(
            department_id=payload.department_id,
            expected_wait_minutes_min=-1,
            expected_wait_minutes_max=-1,
            probability_of_wait=1.0,
            system_utilization=1.0,
            status="OVERLOADED"
        )

    return EstimateResponse(
        department_id=payload.department_id,
        expected_wait_minutes_min=10,
        expected_wait_minutes_max=20,
        probability_of_wait=round(min(1.0, rho), 4),
        system_utilization=round(min(1.0, rho), 4),
        status="STUB_SUCCESS"
    )


try:
    from routers.bed_router import router as bed_router
    app.include_router(bed_router, dependencies=[Depends(verify_shared_secret)])
except ImportError:
    pass

