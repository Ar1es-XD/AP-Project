"""
Regional Healthcare Strain Index (HSI) & Optimization Engine.
Author: Person C (Chinmaya)
Course: Advanced Programming (AP) Project

Mathematical Foundations:
1. Composite Strain: HSI = w_icu * (ICU_occ / ICU_tot) + w_opd * min(1, rho) + w_ward * (Ward_occ / Ward_tot)
2. Optimal Referral: Score_j = C_free,j / (1 + alpha * D_ij)
"""

from typing import Dict, Any, Optional, List


def calculate_healthcare_strain_index(
    icu_occupied: int,
    icu_total: int,
    opd_rho: float,
    ward_occupied: int,
    ward_total: int,
    w_icu: float = 0.4,
    w_opd: float = 0.3,
    w_ward: float = 0.3
) -> Dict[str, Any]:
    """
    Computes composite Regional Healthcare Strain Index (HSI) between 0.0 and 1.0.

    Parameters:
    - icu_occupied: Number of currently occupied ICU beds (ge=0)
    - icu_total: Total licensed ICU beds (ge=0)
    - opd_rho: OPD utilization / traffic intensity parameter (lambda / (c * mu))
    - ward_occupied: Number of currently occupied inpatient general ward beds
    - ward_total: Total licensed inpatient general ward beds
    - w_icu, w_opd, w_ward: Relative weights summing to 1.0 (default: 0.4, 0.3, 0.3)

    Returns dictionary containing:
    - strain_index_hsi: float rounded to 4 decimals
    - severity_category: NORMAL, ELEVATED, HIGH, or CRITICAL
    - is_emergency: True if HSI >= 0.85
    - components: Breakdown of ratios used
    """
    if icu_occupied < 0 or icu_total < 0 or ward_occupied < 0 or ward_total < 0:
        raise ValueError("Occupancy and capacity bed counts must be non-negative integers")

    if icu_occupied > icu_total and icu_total > 0:
        icu_occupied = icu_total

    if ward_occupied > ward_total and ward_total > 0:
        ward_occupied = ward_total

    # Normalize weights
    weight_sum = w_icu + w_opd + w_ward
    if weight_sum <= 0:
        w_icu, w_opd, w_ward = 0.4, 0.3, 0.3
    else:
        w_icu /= weight_sum
        w_opd /= weight_sum
        w_ward /= weight_sum

    # Component ratios
    icu_ratio = (icu_occupied / icu_total) if icu_total > 0 else 0.0
    opd_ratio = min(1.0, max(0.0, float(opd_rho))) if opd_rho is not None else 0.0
    ward_ratio = (ward_occupied / ward_total) if ward_total > 0 else 0.0

    # Composite formula
    hsi = (w_icu * icu_ratio) + (w_opd * opd_ratio) + (w_ward * ward_ratio)
    hsi = max(0.0, min(1.0, round(hsi, 4)))

    # Categorization
    if hsi >= 0.85:
        category = "CRITICAL"
    elif hsi >= 0.70:
        category = "HIGH"
    elif hsi >= 0.50:
        category = "ELEVATED"
    else:
        category = "NORMAL"

    return {
        "strain_index_hsi": hsi,
        "severity_category": category,
        "is_emergency": hsi >= 0.85,
        "components": {
            "icu_utilization": round(icu_ratio, 4),
            "opd_saturation": round(opd_ratio, 4),
            "ward_utilization": round(ward_ratio, 4)
        }
    }


def recommend_optimal_referral(
    origin_hospital_id: str,
    origin_hsi: float,
    candidate_hospitals: List[Dict[str, Any]],
    alpha: float = 0.1
) -> Dict[str, Any]:
    """
    Computes optimal referral destination hospital balancing bed surplus and transit distance.
    Model: Score_j = C_j,free / (1 + alpha * D_ij)

    Parameters:
    - origin_hospital_id: UUID of transferring hospital
    - origin_hsi: Current Healthcare Strain Index of origin facility
    - candidate_hospitals: List of candidate facilities [{ hospital_id, free_beds, distance_km, hospital_name? }]
    - alpha: Distance penalty factor (default 0.1)

    Returns:
    - recommended_hospital_id: UUID of best matching facility (or None if no capacity)
    - score: Optimal facility score
    - transfer_reason: Clinical rationale string
    - candidates_ranked: Sorted list of evaluated candidates
    """
    if not candidate_hospitals:
        return {
            "recommended_hospital_id": None,
            "score": 0.0,
            "transfer_reason": "No candidate hospitals provided for evaluation.",
            "candidates_ranked": []
        }

    scored_candidates = []

    for cand in candidate_hospitals:
        hosp_id = cand.get("hospital_id")
        if hosp_id == origin_hospital_id:
            continue  # Cannot refer to oneself

        free_beds = max(0, int(cand.get("free_beds", 0)))
        distance_km = max(0.0, float(cand.get("distance_km", 1.0)))

        # Facilities with 0 free beds are excluded
        if free_beds <= 0:
            continue

        score = free_beds / (1.0 + (alpha * distance_km))
        score = round(score, 4)

        scored_candidates.append({
            "hospital_id": hosp_id,
            "hospital_name": cand.get("hospital_name", "Regional Facility"),
            "free_beds": free_beds,
            "distance_km": round(distance_km, 1),
            "score": score
        })

    if not scored_candidates:
        return {
            "recommended_hospital_id": None,
            "score": 0.0,
            "transfer_reason": "All regional candidate facilities are operating at 100% capacity.",
            "candidates_ranked": []
        }

    # Sort descending by score; if tied, sort ascending by distance
    scored_candidates.sort(key=lambda x: (-x["score"], x["distance_km"]))
    best = scored_candidates[0]

    reason = (
        f"Recommended {best['hospital_name']} with {best['free_beds']} available beds "
        f"at a transit distance of {best['distance_km']} km (Optimization Score: {best['score']})."
    )

    return {
        "recommended_hospital_id": best["hospital_id"],
        "score": best["score"],
        "transfer_reason": reason,
        "candidates_ranked": scored_candidates
    }
