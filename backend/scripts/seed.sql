-- DB-03 개발용 시드 (개발 DB 전용). 실행: npm run db:seed / npm run db:reset
-- SC 등장인물: usera(에이, 구독자) / userb(비) / userc(씨). 비밀번호는 모두 password123 (PA-04).
-- 날짜는 current_date(Asia/Seoul) 기준 상대값이라 언제 실행해도 진행 상태 관계(SC-09)가 유지된다.
-- 종일 일정: start_at = 시작일 00:00, end_at = 종료일 다음 날 00:00 (ERD 3.3).

BEGIN;
SET LOCAL TIME ZONE 'Asia/Seoul';
CREATE EXTENSION IF NOT EXISTS pgcrypto;

TRUNCATE users, categories, schedules, share_requests, share_request_categories, refresh_tokens CASCADE;

INSERT INTO users (id, login_id, password_hash, display_name) VALUES
  ('00000000-0000-7000-8000-00000000000a', 'usera', crypt('password123', gen_salt('bf', 12)), '에이'),
  ('00000000-0000-7000-8000-00000000000b', 'userb', crypt('password123', gen_salt('bf', 12)), '비'),
  ('00000000-0000-7000-8000-00000000000c', 'userc', crypt('password123', gen_salt('bf', 12)), '씨');

INSERT INTO categories (id, owner_id, name, is_default) VALUES
  ('00000000-0000-7000-8000-0000000000a0', '00000000-0000-7000-8000-00000000000a', '기본', true),
  ('00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-00000000000a', '업무', false),
  ('00000000-0000-7000-8000-0000000000b0', '00000000-0000-7000-8000-00000000000b', '기본', true),
  ('00000000-0000-7000-8000-0000000000b1', '00000000-0000-7000-8000-00000000000b', '가족', false),
  ('00000000-0000-7000-8000-0000000000b2', '00000000-0000-7000-8000-00000000000b', '업무', false),
  ('00000000-0000-7000-8000-0000000000c0', '00000000-0000-7000-8000-00000000000c', '기본', true),
  ('00000000-0000-7000-8000-0000000000c1', '00000000-0000-7000-8000-00000000000c', '식사', false);

INSERT INTO schedules (owner_id, category_id, title, memo, start_at, end_at, is_all_day, time_zone,
                       recurrence_frequency, recurrence_until, is_completed) VALUES
  -- A (SC-09 표)
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a1', 'X', NULL,
   current_date + 2 + time '10:00', current_date + 2 + time '11:00', false, 'Asia/Seoul', NULL, NULL, false),  -- 시작 전
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a1', 'Y', NULL,
   (current_date - 1)::timestamp, (current_date + 2)::timestamp, true, 'Asia/Seoul', NULL, NULL, false),     -- 진행 중 (−1~+1일 종일)
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a0', 'Z', NULL,
   (current_date - 7)::timestamp, (current_date - 2)::timestamp, true, 'Asia/Seoul', NULL, NULL, false),     -- 지연 (−7~−3일 종일)
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a1', 'W', NULL,
   current_date - 7 + time '10:00', current_date - 7 + time '11:00', false, 'Asia/Seoul', NULL, NULL, true),  -- 완료
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a0', '운동', NULL,
   '2026-12-01 07:00', '2026-12-01 08:00', false, 'Asia/Seoul', 'WEEKLY', NULL, false),                     -- 매주 무기한
  ('00000000-0000-7000-8000-00000000000a', '00000000-0000-7000-8000-0000000000a0', '월말 정산', NULL,
   '2027-01-31 00:00', '2027-02-01 00:00', true, 'Asia/Seoul', 'MONTHLY', '2027-06-30', false),             -- 매월 31일
  -- B
  ('00000000-0000-7000-8000-00000000000b', '00000000-0000-7000-8000-0000000000b1', '가족 모임', '장소: 본가, 케이크 준비',
   (current_date + 12)::timestamp, (current_date + 13)::timestamp, true, 'Asia/Seoul', NULL, NULL, false),
  ('00000000-0000-7000-8000-00000000000b', '00000000-0000-7000-8000-0000000000b2', '출장', NULL,
   current_date + 5 + time '09:00', current_date + 6 + time '18:00', false, 'Asia/Seoul', NULL, NULL, false),
  -- C
  ('00000000-0000-7000-8000-00000000000c', '00000000-0000-7000-8000-0000000000c1', '점심 약속', NULL,
   current_date + 1 + time '12:00', current_date + 1 + time '13:00', false, 'Asia/Seoul', NULL, NULL, false);

-- 공유: A(구독자) ← B '가족', A ← C '식사' (승인됨)
INSERT INTO share_requests (id, subscriber_id, sharer_id, message, status, decided_at) VALUES
  ('00000000-0000-7000-8000-0000000000ab', '00000000-0000-7000-8000-00000000000a',
   '00000000-0000-7000-8000-00000000000b', '가족 일정 공유 부탁해요', 'APPROVED', now()),
  ('00000000-0000-7000-8000-0000000000ac', '00000000-0000-7000-8000-00000000000a',
   '00000000-0000-7000-8000-00000000000c', '식사 일정 같이 봐요', 'APPROVED', now());

INSERT INTO share_request_categories (share_request_id, category_id, sharer_id) VALUES
  ('00000000-0000-7000-8000-0000000000ab', '00000000-0000-7000-8000-0000000000b1', '00000000-0000-7000-8000-00000000000b'),
  ('00000000-0000-7000-8000-0000000000ac', '00000000-0000-7000-8000-0000000000c1', '00000000-0000-7000-8000-00000000000c');

COMMIT;
