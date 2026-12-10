-- MyCalendar 데이터베이스 스키마 (PostgreSQL 18)
-- 근거: docs/7-erd.md v0.1 (부록 A). 테이블·제약의 근거 BR/FR은 7-erd.md 3~5장 참고.
-- [가정] EQ-01 schedules.time_zone, EQ-02 users.withdrawn_at, EQ-03 refresh_tokens.expires_at 기준
-- 원본: docs/7-schema.sql 에서 BEGIN/COMMIT만 제거 (PA-02). 트랜잭션은 scripts/migrate.ts가 건다.
-- 기본 키는 gen_random_uuid()(UUID v4, PostgreSQL 13+ 내장)로 만든다.


CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  login_id      text NOT NULL UNIQUE,
  password_hash text,
  display_name  text CHECK (char_length(display_name) BETWEEN 1 AND 20),
  withdrawn_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_active_has_credentials
    CHECK (withdrawn_at IS NOT NULL OR (password_hash IS NOT NULL AND display_name IS NOT NULL))
);

CREATE TABLE categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL REFERENCES users (id),
  name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 20),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_owner_name_key UNIQUE (owner_id, name),
  CONSTRAINT categories_id_owner_key UNIQUE (id, owner_id),
  CONSTRAINT categories_default_name_chk CHECK (NOT is_default OR name = '기본')
);
CREATE UNIQUE INDEX categories_one_default_uq ON categories (owner_id) WHERE is_default;

CREATE TABLE schedules (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id             uuid NOT NULL REFERENCES users (id),
  category_id          uuid NOT NULL,
  title                text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  memo                 text,
  start_at             timestamptz NOT NULL,
  end_at               timestamptz NOT NULL,
  is_all_day           boolean NOT NULL DEFAULT false,
  time_zone            text NOT NULL,
  recurrence_frequency text CHECK (recurrence_frequency IN ('YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY')),
  recurrence_until     date,
  is_completed         boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schedules_category_fk FOREIGN KEY (category_id, owner_id) REFERENCES categories (id, owner_id),
  CONSTRAINT schedules_period_chk CHECK (end_at >= start_at),
  CONSTRAINT schedules_recurrence_chk CHECK (recurrence_frequency IS NOT NULL OR recurrence_until IS NULL)
);
CREATE INDEX schedules_owner_start_idx ON schedules (owner_id, start_at);
CREATE INDEX schedules_category_idx ON schedules (category_id);

CREATE TABLE share_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id uuid NOT NULL REFERENCES users (id),
  sharer_id     uuid NOT NULL REFERENCES users (id),
  message       text NOT NULL,
  status        text NOT NULL DEFAULT 'REQUESTED'
                CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELED', 'STOPPED', 'UNSUBSCRIBED')),
  requested_at  timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT share_requests_id_sharer_key UNIQUE (id, sharer_id),
  CONSTRAINT share_requests_not_self_chk CHECK (sharer_id <> subscriber_id),
  CONSTRAINT share_requests_message_chk
    CHECK (char_length(message) BETWEEN 1 AND 200 AND message ~ '[^[:space:]]'),
  CONSTRAINT share_requests_decided_chk CHECK ((status = 'REQUESTED') = (decided_at IS NULL))
);
CREATE UNIQUE INDEX share_requests_active_pair_uq ON share_requests (subscriber_id, sharer_id)
  WHERE status IN ('REQUESTED', 'APPROVED');
CREATE INDEX share_requests_sharer_idx ON share_requests (sharer_id);

CREATE TABLE share_request_categories (
  share_request_id uuid NOT NULL,
  category_id      uuid NOT NULL,
  sharer_id        uuid NOT NULL,
  PRIMARY KEY (share_request_id, category_id),
  CONSTRAINT src_share_request_fk FOREIGN KEY (share_request_id, sharer_id)
    REFERENCES share_requests (id, sharer_id) ON DELETE CASCADE,
  CONSTRAINT src_category_fk FOREIGN KEY (category_id, sharer_id)
    REFERENCES categories (id, owner_id)
);
CREATE INDEX share_request_categories_category_idx ON share_request_categories (category_id);

CREATE TABLE refresh_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users (id),
  token_hash  bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  client_type text NOT NULL CHECK (client_type IN ('WEB', 'MOBILE')),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refresh_tokens_expiry_chk CHECK (expires_at > created_at)
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);

