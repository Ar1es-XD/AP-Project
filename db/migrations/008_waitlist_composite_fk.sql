-- Up Migration
ALTER TABLE waitlist
  DROP CONSTRAINT IF EXISTS waitlist_patient_id_fkey,
  ADD CONSTRAINT waitlist_patient_matches_hospital
    FOREIGN KEY (patient_id, hospital_id)
    REFERENCES patient(patient_id, hospital_id)
    ON DELETE CASCADE;

-- Down Migration
ALTER TABLE waitlist
  DROP CONSTRAINT IF EXISTS waitlist_patient_matches_hospital,
  ADD CONSTRAINT waitlist_patient_id_fkey
    FOREIGN KEY (patient_id)
    REFERENCES patient(patient_id)
    ON DELETE CASCADE;
