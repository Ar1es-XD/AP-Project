"""
Pytest Test Suite for Regional Healthcare Strain Index (HSI) & Referral Optimization.
Author: Person C (Chinmaya)
Course: Advanced Programming (AP) Project
"""

import sys
import os
import pytest

# Add analytics parent directory to import path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from core.city_analytics import (
    calculate_healthcare_strain_index,
    recommend_optimal_referral,
)


class TestHealthcareStrainIndex:
    def test_hsi_normal_conditions(self):
        """Test low occupancy yielding NORMAL category (< 0.50)."""
        res = calculate_healthcare_strain_index(
            icu_occupied=2,
            icu_total=10,       # 0.20 * 0.4 = 0.08
            opd_rho=0.30,       # 0.30 * 0.3 = 0.09
            ward_occupied=20,
            ward_total=100      # 0.20 * 0.3 = 0.06 -> total = 0.23
        )
        assert res["strain_index_hsi"] == 0.23
        assert res["severity_category"] == "NORMAL"
        assert res["is_emergency"] is False

    def test_hsi_elevated_conditions(self):
        """Test moderate occupancy yielding ELEVATED category (0.50 - 0.70)."""
        res = calculate_healthcare_strain_index(
            icu_occupied=6,
            icu_total=10,       # 0.60 * 0.4 = 0.24
            opd_rho=0.60,       # 0.60 * 0.3 = 0.18
            ward_occupied=60,
            ward_total=100      # 0.60 * 0.3 = 0.18 -> total = 0.60
        )
        assert res["strain_index_hsi"] == 0.60
        assert res["severity_category"] == "ELEVATED"
        assert res["is_emergency"] is False

    def test_hsi_high_conditions(self):
        """Test high occupancy yielding HIGH category (0.70 - 0.85)."""
        res = calculate_healthcare_strain_index(
            icu_occupied=8,
            icu_total=10,       # 0.80 * 0.4 = 0.32
            opd_rho=0.75,       # 0.75 * 0.3 = 0.225
            ward_occupied=80,
            ward_total=100      # 0.80 * 0.3 = 0.24 -> total = 0.785
        )
        assert res["strain_index_hsi"] == 0.785
        assert res["severity_category"] == "HIGH"
        assert res["is_emergency"] is False

    def test_hsi_critical_emergency_threshold(self):
        """Test severe saturation exceeding 0.85 emergency threshold."""
        res = calculate_healthcare_strain_index(
            icu_occupied=10,
            icu_total=10,       # 1.0 * 0.4 = 0.40
            opd_rho=1.5,        # min(1, 1.5) = 1.0 * 0.3 = 0.30
            ward_occupied=95,
            ward_total=100      # 0.95 * 0.3 = 0.285 -> total = 0.985
        )
        assert res["strain_index_hsi"] == 0.985
        assert res["severity_category"] == "CRITICAL"
        assert res["is_emergency"] is True

    def test_hsi_zero_capacity_boundary(self):
        """Test that facilities with 0 total ICU or Ward beds do not crash with division by zero."""
        res = calculate_healthcare_strain_index(
            icu_occupied=0,
            icu_total=0,
            opd_rho=0.5,
            ward_occupied=10,
            ward_total=20
        )
        assert 0.0 <= res["strain_index_hsi"] <= 1.0
        assert res["components"]["icu_utilization"] == 0.0

    def test_hsi_negative_inputs_raise_error(self):
        """Test validation error on negative occupancy."""
        with pytest.raises(ValueError, match="non-negative"):
            calculate_healthcare_strain_index(
                icu_occupied=-1,
                icu_total=10,
                opd_rho=0.5,
                ward_occupied=5,
                ward_total=20
            )

    def test_hsi_custom_weights(self):
        """Test custom weight re-normalization."""
        res = calculate_healthcare_strain_index(
            icu_occupied=10,
            icu_total=10,
            opd_rho=0.0,
            ward_occupied=0,
            ward_total=10,
            w_icu=1.0,
            w_opd=0.0,
            w_ward=0.0
        )
        assert res["strain_index_hsi"] == 1.0
        assert res["severity_category"] == "CRITICAL"


class TestReferralRecommendation:
    def test_recommend_referral_basic_ranking(self):
        """Test that facility with highest capacity/distance ratio is chosen."""
        origin_id = "hosp-origin"
        candidates = [
            {"hospital_id": "hosp-A", "hospital_name": "Hospital A", "free_beds": 10, "distance_km": 5.0},
            {"hospital_id": "hosp-B", "hospital_name": "Hospital B", "free_beds": 20, "distance_km": 5.0},
        ]
        # Score A: 10 / (1 + 0.1 * 5) = 10 / 1.5 = 6.6667
        # Score B: 20 / (1 + 0.1 * 5) = 20 / 1.5 = 13.3333
        res = recommend_optimal_referral(
            origin_hospital_id=origin_id,
            origin_hsi=0.90,
            candidate_hospitals=candidates,
            alpha=0.1
        )
        assert res["recommended_hospital_id"] == "hosp-B"
        assert res["score"] == 13.3333
        assert len(res["candidates_ranked"]) == 2

    def test_recommend_referral_distance_penalty(self):
        """Test that a closer facility with fewer beds can win over a distant facility."""
        origin_id = "hosp-origin"
        candidates = [
            {"hospital_id": "hosp-close", "free_beds": 10, "distance_km": 2.0},   # 10 / (1 + 0.5*2) = 10/2 = 5.0
            {"hospital_id": "hosp-far", "free_beds": 12, "distance_km": 20.0},    # 12 / (1 + 0.5*20) = 12/11 = 1.09
        ]
        res = recommend_optimal_referral(
            origin_hospital_id=origin_id,
            origin_hsi=0.88,
            candidate_hospitals=candidates,
            alpha=0.5
        )
        assert res["recommended_hospital_id"] == "hosp-close"

    def test_recommend_referral_excludes_origin_facility(self):
        """Test that the transferring facility cannot refer to itself."""
        origin_id = "hosp-origin"
        candidates = [
            {"hospital_id": origin_id, "free_beds": 50, "distance_km": 0.0},
            {"hospital_id": "hosp-other", "free_beds": 5, "distance_km": 10.0},
        ]
        res = recommend_optimal_referral(
            origin_hospital_id=origin_id,
            origin_hsi=0.92,
            candidate_hospitals=candidates
        )
        assert res["recommended_hospital_id"] == "hosp-other"

    def test_recommend_referral_excludes_zero_capacity(self):
        """Test that facilities with 0 free beds are excluded from recommendations."""
        origin_id = "hosp-origin"
        candidates = [
            {"hospital_id": "hosp-full", "free_beds": 0, "distance_km": 1.0},
            {"hospital_id": "hosp-open", "free_beds": 4, "distance_km": 8.0},
        ]
        res = recommend_optimal_referral(
            origin_hospital_id=origin_id,
            origin_hsi=0.86,
            candidate_hospitals=candidates
        )
        assert res["recommended_hospital_id"] == "hosp-open"
        assert len(res["candidates_ranked"]) == 1

    def test_recommend_referral_empty_or_all_full(self):
        """Test graceful response when all facilities are saturated or list is empty."""
        origin_id = "hosp-origin"
        candidates = [
            {"hospital_id": "hosp-1", "free_beds": 0, "distance_km": 3.0},
            {"hospital_id": "hosp-2", "free_beds": 0, "distance_km": 7.0},
        ]
        res = recommend_optimal_referral(
            origin_hospital_id=origin_id,
            origin_hsi=0.95,
            candidate_hospitals=candidates
        )
        assert res["recommended_hospital_id"] is None
        assert res["score"] == 0.0
        assert "100% capacity" in res["transfer_reason"]
