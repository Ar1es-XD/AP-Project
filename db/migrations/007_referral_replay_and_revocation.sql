-- Up Migration
ALTER TABLE app_user ADD COLUMN token_version integer NOT NULL DEFAULT 0;

-- Legacy keys have no trustworthy hospital scope. Retain them as tombstones.
CREATE TABLE referral_replay (
  key uuid NOT NULL,
  user_id uuid NOT NULL,
  hospital_id uuid NOT NULL,
  request_hash text NOT NULL,
  response jsonb,
  PRIMARY KEY (key, user_id, hospital_id)
);

-- Down Migration
DROP TABLE referral_replay;
ALTER TABLE app_user DROP COLUMN token_version;
