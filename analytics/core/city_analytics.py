"""
Regional Healthcare Strain Index (HSI) & Optimization Engine.
Author: Person C (Chinmaya)
Course: Advanced Programming (AP) Project

Mathematical Foundation:
HSI = w_icu * (ICU_occupied / ICU_total) + w_opd * min(1, rho) + w_ward * (Ward_occupied / Ward_total)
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
