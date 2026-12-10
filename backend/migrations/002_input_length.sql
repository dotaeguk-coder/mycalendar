-- EQ-07 입력 길이 (PA-03): login_id는 PRD 5.1 영문·숫자 4~20자, memo는 2,000자 이하
ALTER TABLE users ADD CONSTRAINT users_login_id_chk CHECK (login_id ~ '^[A-Za-z0-9]{4,20}$');
ALTER TABLE schedules ADD CONSTRAINT schedules_memo_chk CHECK (char_length(memo) <= 2000);
