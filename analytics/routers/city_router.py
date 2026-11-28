from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from core.city_analytics import calculate_healthcare_strain_index, recommend_optimal_referral

city_router = APIRouter(prefix="/analytics/city", tags=["Regional & City Analytics"])


class StrainRequest(BaseModel):
    icu_occupied: int = Field(..., ge=0, description="Occupied ICU beds")
    icu_total: int = Field(..., ge=0, description="Total licensed ICU beds")
    opd_rho: float = Field(0.0, ge=0.0, description="OPD traffic intensity parameter rho")
    ward_occupied: int = Field(..., ge=0, description="Occupied general ward beds")
    ward_total: int = Field(..., ge=0, description="Total licensed general ward beds")
    w_icu: Optional[float] = Field(0.4, ge=0.0, le=1.0, description="ICU weight")
    w_opd: Optional[float] = Field(0.3, ge=0.0, le=1.0, description="OPD weight")
    w_ward: Optional[float] = Field(0.3, ge=0.0, le=1.0, description="Ward weight")


class StrainResponse(BaseModel):
    strain_index_hsi: float
    severity_category: str
    is_emergency: bool
    components: Dict[str, float]


class CandidateHospital(BaseModel):
    hospital_id: str
    hospital_name: Optional[str] = "Regional Facility"
    free_beds: int = Field(..., ge=0)
    distance_km: float = Field(..., ge=0.0)


class ReferralRequest(BaseModel):
    origin_hospital_id: str
    origin_hsi: float = Field(..., ge=0.0, le=1.0)
    candidate_hospitals: List[CandidateHospital]
    alpha: Optional[float] = Field(0.1, ge=0.0, description="Distance penalty factor")


class ScoredCandidate(BaseModel):
    hospital_id: str
    hospital_name: str
    free_beds: int
    distance_km: float
    score: float


class ReferralResponse(BaseModel):
    recommended_hospital_id: Optional[str]
    score: float
    transfer_reason: str
    candidates_ranked: List[ScoredCandidate]


@city_router.post("/strain", response_model=StrainResponse)
def compute_city_strain(payload: StrainRequest):
    """
    Computes Regional Healthcare Strain Index (HSI).
    """
    try:
        result = calculate_healthcare_strain_index(
            icu_occupied=payload.icu_occupied,
            icu_total=payload.icu_total,
            opd_rho=payload.opd_rho,
            ward_occupied=payload.ward_occupied,
            ward_total=payload.ward_total,
            w_icu=payload.w_icu,
            w_opd=payload.w_opd,
            w_ward=payload.w_ward,
        )
        return StrainResponse(**result)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@city_router.post("/recommend-referral", response_model=ReferralResponse)
def recommend_referral_endpoint(payload: ReferralRequest):
    """
    Ranks candidate regional hospitals and recommends the optimal transfer destination.
    """
    candidates_raw = [c.model_dump() for c in payload.candidate_hospitals]
    result = recommend_optimal_referral(
        origin_hospital_id=payload.origin_hospital_id,
        origin_hsi=payload.origin_hsi,
        candidate_hospitals=candidates_raw,
        alpha=payload.alpha,
    )
    return ReferralResponse(**result)
