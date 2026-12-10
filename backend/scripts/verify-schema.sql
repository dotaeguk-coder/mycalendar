-- DB-01: 7-schema.sql 제약 검증. 모든 데이터는 마지막 ROLLBACK으로 사라진다.
-- 실행 (Windows는 PGCLIENTENCODING=UTF8 필수):
--   PGCLIENTENCODING=UTF8 psql -v ON_ERROR_STOP=1 -d mycalendar_dev -f backend/scripts/verify-schema.sql

\set ON_ERROR_STOP 1
\pset tuples_only on
BEGIN;

-- stmt가 expected SQLSTATE로 실패해야 통과. 성공하거나 다른 SQLSTATE면 전체 실행을 중단한다.
CREATE FUNCTION pg_temp.expect_error(label text, expected text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE EXCEPTION USING ERRCODE = 'VF001', MESSAGE = format('FAIL %s: 성공함 (기대 %s)', label, expected);
EXCEPTION
  WHEN SQLSTATE 'VF001' THEN RAISE;
  WHEN OTHERS THEN
    IF SQLSTATE <> expected THEN
      RAISE EXCEPTION 'FAIL %: SQLSTATE % (%) (기대 %)', label, SQLSTATE, SQLERRM, expected;
    END IF;
    RAISE NOTICE 'ok   % -> %', label, expected;
END $$;

-- ---------- 픽스처 ----------
INSERT INTO users (id, login_id, password_hash, display_name) VALUES
  ('00000000-0000-7000-8000-0000000000a1', 'verify_u1', 'x', 'U1'),
  ('00000000-0000-7000-8000-0000000000a2', 'verify_u2', 'x', 'U2'),
  ('00000000-0000-7000-8000-0000000000a3', 'verify_u3', 'x', 'U3');

-- id 생략: gen_random_uuid() 기본값 확인용
INSERT INTO categories (owner_id, name, is_default)
  VALUES ('00000000-0000-7000-8000-0000000000a1', '기본', true);
INSERT INTO categories (id, owner_id, name) VALUES
  ('00000000-0000-7000-8000-0000000000c1', '00000000-0000-7000-8000-0000000000a1', '업무'),
  ('00000000-0000-7000-8000-0000000000c2', '00000000-0000-7000-8000-0000000000a2', '업무');

DO $$
DECLARE r categories;
BEGIN
  SELECT * INTO r FROM categories WHERE owner_id = '00000000-0000-7000-8000-0000000000a1' AND is_default;
  IF uuid_extract_version(r.id) IS DISTINCT FROM 4 THEN
    RAISE EXCEPTION 'FAIL gen_random_uuid 기본값: %', r.id;
  END IF;
  -- 클라이언트 인코딩과 무관하게 바이트로 비교: U&'\AE30\BCF8' = '기본'
  IF r.name <> U&'\AE30\BCF8' THEN
    RAISE EXCEPTION 'FAIL 기본 이름 깨짐: % (bytes %)', r.name, convert_to(r.name, 'UTF8');
  END IF;
  RAISE NOTICE 'ok   gen_random_uuid 기본값 (%), 기본 카테고리 이름', r.id;
END $$;

-- ---------- categories ----------
SELECT pg_temp.expect_error('기본 카테고리 2개', '23505',
  $s$INSERT INTO categories (owner_id, name, is_default) VALUES ('00000000-0000-7000-8000-0000000000a1', '기본', true)$s$);
SELECT pg_temp.expect_error('기본 카테고리 이름이 기본 아님', '23514',
  $s$INSERT INTO categories (owner_id, name, is_default) VALUES ('00000000-0000-7000-8000-0000000000a2', '홈', true)$s$);
SELECT pg_temp.expect_error('같은 사용자 중복 이름', '23505',
  $s$INSERT INTO categories (owner_id, name) VALUES ('00000000-0000-7000-8000-0000000000a1', '업무')$s$);
SELECT pg_temp.expect_error('카테고리 이름 0자', '23514',
  $s$INSERT INTO categories (owner_id, name) VALUES ('00000000-0000-7000-8000-0000000000a1', '')$s$);
SELECT pg_temp.expect_error('카테고리 이름 21자', '23514',
  $s$INSERT INTO categories (owner_id, name) VALUES ('00000000-0000-7000-8000-0000000000a1', repeat('가', 21))$s$);

-- ---------- schedules ----------
SELECT pg_temp.expect_error('다른 사용자 카테고리로 일정 (BR-06)', '23503',
  $s$INSERT INTO schedules (owner_id, category_id, title, start_at, end_at, time_zone)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000c2', 't', now(), now(), 'Asia/Seoul')$s$);
SELECT pg_temp.expect_error('end_at < start_at', '23514',
  $s$INSERT INTO schedules (owner_id, category_id, title, start_at, end_at, time_zone)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000c1', 't', now(), now() - interval '1 minute', 'Asia/Seoul')$s$);
SELECT pg_temp.expect_error('반복 주기 없이 recurrence_until', '23514',
  $s$INSERT INTO schedules (owner_id, category_id, title, start_at, end_at, time_zone, recurrence_until)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000c1', 't', now(), now(), 'Asia/Seoul', current_date)$s$);
SELECT pg_temp.expect_error('제목 101자', '23514',
  $s$INSERT INTO schedules (owner_id, category_id, title, start_at, end_at, time_zone)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000c1', repeat('가', 101), now(), now(), 'Asia/Seoul')$s$);

-- ---------- share_requests ----------
-- 정상: u1 -> u2 REQUESTED, 메시지 정확히 200자
INSERT INTO share_requests (id, subscriber_id, sharer_id, message) VALUES
  ('00000000-0000-7000-8000-0000000000b1', '00000000-0000-7000-8000-0000000000a1',
   '00000000-0000-7000-8000-0000000000a2', repeat('가', 200));

SELECT pg_temp.expect_error('자기 자신에게 요청', '23514',
  $s$INSERT INTO share_requests (subscriber_id, sharer_id, message)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a1', 'm')$s$);
SELECT pg_temp.expect_error('같은 쌍에 REQUESTED 2건', '23505',
  $s$INSERT INTO share_requests (subscriber_id, sharer_id, message)
     VALUES ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'm')$s$);
SELECT pg_temp.expect_error('메시지 공백만', '23514',
  $s$INSERT INTO share_requests (subscriber_id, sharer_id, message)
     VALUES ('00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', E' \t ')$s$);
SELECT pg_temp.expect_error('메시지 201자', '23514',
  $s$INSERT INTO share_requests (subscriber_id, sharer_id, message)
     VALUES ('00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', repeat('가', 201))$s$);
SELECT pg_temp.expect_error('REQUESTED인데 decided_at 있음', '23514',
  $s$INSERT INTO share_requests (subscriber_id, sharer_id, message, decided_at)
     VALUES ('00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', 'm', now())$s$);

-- 정상: 종료 상태(REJECTED) 요청이 있는 쌍에 새 REQUESTED
INSERT INTO share_requests (subscriber_id, sharer_id, message, status, decided_at)
  VALUES ('00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a1', 'm', 'REJECTED', now());
INSERT INTO share_requests (subscriber_id, sharer_id, message)
  VALUES ('00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a1', 'm');
\echo 'ok   정상: 메시지 200자, 종료 상태 쌍에 새 REQUESTED'

-- ---------- share_request_categories ----------
INSERT INTO share_request_categories (share_request_id, category_id, sharer_id) VALUES
  ('00000000-0000-7000-8000-0000000000b1', '00000000-0000-7000-8000-0000000000c2', '00000000-0000-7000-8000-0000000000a2');
SELECT pg_temp.expect_error('공유자 아닌 사용자 카테고리 (BR-18a)', '23503',
  $s$INSERT INTO share_request_categories (share_request_id, category_id, sharer_id)
     VALUES ('00000000-0000-7000-8000-0000000000b1', '00000000-0000-7000-8000-0000000000c1', '00000000-0000-7000-8000-0000000000a2')$s$);

-- ---------- refresh_tokens ----------
INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
  VALUES ('00000000-0000-7000-8000-0000000000a1', sha256('ok'), 'WEB', now() + interval '1 day');
SELECT pg_temp.expect_error('token_hash 31바이트', '23514',
  $s$INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
     VALUES ('00000000-0000-7000-8000-0000000000a1', substring(sha256('x') FROM 1 FOR 31), 'WEB', now() + interval '1 day')$s$);
SELECT pg_temp.expect_error('client_type = web', '23514',
  $s$INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
     VALUES ('00000000-0000-7000-8000-0000000000a1', sha256('y'), 'web', now() + interval '1 day')$s$);

\echo 'ALL PASSED'
ROLLBACK;
