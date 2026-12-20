CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE advertisers (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  owner VARCHAR(255) NOT NULL
);

CREATE TABLE campaigns (
  id BIGSERIAL PRIMARY KEY,
  external_id VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  region VARCHAR(255) NOT NULL,
  status VARCHAR(255) NOT NULL,
  budget NUMERIC(19, 2) NOT NULL,
  advertiser_id BIGINT NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
  UNIQUE (advertiser_id, name)
);

CREATE INDEX idx_campaigns_advertiser_id ON campaigns (advertiser_id);
CREATE INDEX idx_advertisers_owner ON advertisers (owner);
