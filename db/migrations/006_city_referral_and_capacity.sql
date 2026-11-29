-- Up Migration

-- 1. Inter-Hospital Patient Referral Table
CREATE TABLE IF NOT EXISTS referral (
  referral_id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origin_hospital_id      uuid NOT NULL REFERENCES hospital(hospital_id) ON DELETE CASCADE,
  destination_hospital_id uuid NOT NULL REFERENCES hospital(hospital_id) ON DELETE CASCADE,
  patient_id              uuid NOT NULL REFERENCES patient(patient_id) ON DELETE CASCADE,
  reason                  text NOT NULL,
  priority                text NOT NULL DEFAULT 'ROUTINE'
                          CHECK (priority IN ('ROUTINE', 'URGENT', 'EMERGENCY')),
  status                  text NOT NULL DEFAULT 'PENDING'
                          CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED')),
  requested_by            uuid REFERENCES app_user(user_id) ON DELETE SET NULL,
  reviewed_by             uuid REFERENCES app_user(user_id) ON DELETE SET NULL,
  notes                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  expires_at              timestamptz NOT NULL,
  updated_at              timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT referral_different_hospitals
    CHECK (origin_hospital_id <> destination_hospital_id),
  CONSTRAINT referral_expiry_valid
    CHECK (expires_at > created_at)
);

CREATE INDEX idx_referral_origin ON referral (origin_hospital_id, status);
CREATE INDEX idx_referral_destination ON referral (destination_hospital_id, status);
CREATE INDEX idx_referral_patient ON referral (patient_id);
CREATE INDEX idx_referral_expires_at ON referral (expires_at) WHERE status = 'PENDING';

-- 2. Aggregated Hospital Capacity View (Zero PHI, Safe for Regional / City Viewers)
CREATE OR REPLACE VIEW v_hospital_capacity AS
WITH bed_metrics AS (
  SELECT
    h.hospital_id,
    COUNT(b.bed_id)::int AS total_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'AVAILABLE')::int AS available_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'OCCUPIED')::int AS occupied_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'CLEANING')::int AS cleaning_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'RESERVED')::int AS reserved_beds,
    COUNT(b.bed_id) FILTER (WHERE UPPER(w.ward_type) LIKE '%ICU%')::int AS icu_total_beds,
    COUNT(b.bed_id) FILTER (WHERE UPPER(w.ward_type) LIKE '%ICU%' AND b.status = 'AVAILABLE')::int AS icu_available_beds,
    COUNT(b.bed_id) FILTER (WHERE UPPER(w.ward_type) LIKE '%ICU%' AND b.status = 'OCCUPIED')::int AS icu_occupied_beds
  FROM hospital h
  LEFT JOIN ward w ON w.hospital_id = h.hospital_id
  LEFT JOIN bed b ON b.ward_id = w.ward_id
  GROUP BY h.hospital_id
),
queue_metrics AS (
  SELECT
    h.hospital_id,
    COUNT(qe.entry_id) FILTER (WHERE qe.status = 'WAITING')::int AS active_queue_count
  FROM hospital h
  LEFT JOIN opd_queue q ON q.hospital_id = h.hospital_id AND q.queue_date = CURRENT_DATE AND q.status = 'OPEN'
  LEFT JOIN queue_entry qe ON qe.queue_id = q.queue_id
  GROUP BY h.hospital_id
),
doctor_metrics AS (
  SELECT
    h.hospital_id,
    COUNT(ds.session_id) FILTER (WHERE ds.status = 'ACTIVE')::int AS live_doctors_count
  FROM hospital h
  LEFT JOIN doctor_session ds ON ds.hospital_id = h.hospital_id
  GROUP BY h.hospital_id
)
SELECT
  h.hospital_id,
  h.name AS hospital_name,
  h.hospital_type,
  c.city_id,
  c.name AS city_name,
  COALESCE(bm.total_beds, 0) AS total_beds,
  COALESCE(bm.available_beds, 0) AS available_beds,
  COALESCE(bm.occupied_beds, 0) AS occupied_beds,
  COALESCE(bm.cleaning_beds, 0) AS cleaning_beds,
  COALESCE(bm.reserved_beds, 0) AS reserved_beds,
  COALESCE(bm.icu_total_beds, 0) AS icu_total_beds,
  COALESCE(bm.icu_available_beds, 0) AS icu_available_beds,
  COALESCE(bm.icu_occupied_beds, 0) AS icu_occupied_beds,
  CASE
    WHEN COALESCE(bm.total_beds, 0) > 0 THEN
      ROUND((bm.occupied_beds::numeric / bm.total_beds::numeric), 4)
    ELSE 0.0000
  END AS bed_occupancy_rate,
  CASE
    WHEN COALESCE(bm.icu_total_beds, 0) > 0 THEN
      ROUND((bm.icu_occupied_beds::numeric / bm.icu_total_beds::numeric), 4)
    ELSE 0.0000
  END AS icu_occupancy_rate,
  COALESCE(qm.active_queue_count, 0) AS active_queue_count,
  COALESCE(dm.live_doctors_count, 0) AS live_doctors_count,
  NOW() AS aggregated_at
FROM hospital h
JOIN city c ON c.city_id = h.city_id
LEFT JOIN bed_metrics bm ON bm.hospital_id = h.hospital_id
LEFT JOIN queue_metrics qm ON qm.hospital_id = h.hospital_id
LEFT JOIN doctor_metrics dm ON dm.hospital_id = h.hospital_id;

-- Down Migration
DROP VIEW IF EXISTS v_hospital_capacity;
DROP TABLE IF EXISTS referral;
