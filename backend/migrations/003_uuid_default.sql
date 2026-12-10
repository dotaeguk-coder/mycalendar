-- 기본 키 기본값을 uuidv7()에서 gen_random_uuid()(UUID v4)로 바꾼다. 001을 이미 적용한 DB용이며, 새 DB에서는 같은 값을 다시 설정할 뿐이다.
ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE categories ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE schedules ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE share_requests ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE refresh_tokens ALTER COLUMN id SET DEFAULT gen_random_uuid();
