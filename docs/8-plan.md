# MyCalendar 구현 실행 계획 (WBS)

| 항목 | 내용 |
|------|------|
| 문서 버전 | v0.2 |
| 상태 | 초안 |
| 작성일 | 2026-12-08 |

### 변경 이력

| 버전 | 일자 | 작성자 | 변경 내용 |
|------|------|--------|-----------|
| v0.1 | 2026-12-08 | | 최초 작성 (초안) |
| v0.2 | 2026-12-10 | | BE-02 완료 조건의 Refresh 쿠키 SameSite=Lax → None·Partitioned (프론트·백엔드 분리 배포에서 새로고침 시 로그아웃 해결), DB-01 uuid 기본값 문구 변경 |

> 표기: 이 문서는 규칙·요구사항 본문을 복사하지 않고 FR/NFR/BR/UC/SC/WF/원칙(P·L·N·T·S)/AA/EQ ID로만 참조한다. 이 문서에서 새로 정한 가정은 **PA-xx**로 붙인다(9.2).
> 미결 사항(PQ-01~03, AQ-01~05, EQ-07, EQ-09)은 각 문서의 권장안대로 진행한다고 전제한다(9.1).

### 참조 문서

| 문서 | 위치 | 이 계획에서의 용도 |
|---|---|---|
| 도메인 정의서 | `docs/1-domain-definition.md` | BR-xx, UC-xx, 공유 상태 모델(6.1) |
| PRD | `docs/2-prd.md` | FR 우선순위(P0/P1/P2), NFR, 일정 2일·1인, 출시 판정(8장), 리스크 R-xx |
| 사용자 시나리오 | `docs/3-user-scenario.md` | SC-01~22: 완료 조건과 수동 점검의 근거 |
| 와이어프레임 | `docs/4-wireframes.md` | WF-00~13: 프론트엔드 Task 단위 |
| 구조 설계 원칙 | `docs/5-project-principle.md` | 레이어(L-*), 네이밍(N-*), 테스트(T-*), 설정·보안(S-*), 디렉토리 구조(6장) |
| 아키텍처 다이어그램 | `docs/6-arch-diagram.md` | 시퀀스 D-3~D-6, 가정 AA-01~06 |
| ERD | `docs/7-erd.md` | 테이블·제약·인덱스, 쿼리 Q1~Q3, 규칙별 보장 위치(5장), 탈퇴 순서(7장) |
| 스키마 | `docs/7-schema.sql` | DDL (PostgreSQL 18에서 아직 실행해 보지 않음) |

---

## 1. 개요

### 1.1 목표와 범위

- 목표: PRD P0 FR 17개의 인수 조건을 통과하고, PRD 8장 출시 판정(P0 인수 조건 + NFR-07 권한 검증)을 만족하는 MVP를 만든다.
- 범위: 데이터베이스 → 백엔드 → 프론트엔드 구현과 각 단위의 검증(자동 테스트, SC 수동 점검).
- 범위 밖: 배포·운영 작업 전부(호스팅, CI/CD, 모니터링, 백업, HTTPS 인증서, 운영 환경변수 설정). 로컬 개발 환경에서 동작하는 것까지만 다룬다.

### 1.2 계획 규칙

| 규칙 | 내용 |
|---|---|
| 단위 순서 | **DB 전부 → 백엔드 전부 → 프론트엔드 전부.** BE-01의 선행은 DB-03(DB 마지막), FE-01의 선행은 BE-15(백엔드 마지막)다. FE-01은 BE-01~BE-15가 모두 끝난 뒤 시작한다 |
| 단위 안 순서 | P0 Task를 먼저 하고, P1·P2 Task는 단위 끝에 모은다. P1·P2 Task는 그 단위의 마지막 P0 Task(BE-10, FE-10)를 선행으로 둔다 |
| Task 크기 | 1인 기준 0.5~3시간 |
| 자동 테스트 | T-01이 정한 세 영역만: ① 반복 전개·진행 상태(domain 단위 테스트, T-02) ② 권한(T-03) ③ 토큰(T-04). 그 밖은 SC 기반 수동 점검(T-06) |
| 완료 조건 | 모두 검증 가능한 체크박스. API는 "입력 → 상태 코드·에러 코드", 화면은 "SC-xx Rn 수동 점검 통과"로 적는다 |
| 에러 응답 | N-07 형식. 상태 코드 매핑은 PA-05를 따른다 |

### 1.3 Task 요약

| 단위 | P0 | P1 | P2 | 합계 |
|---|---|---|---|---|
| 데이터베이스 (DB) | 3개 / 3.5h | 0 | 0 | 3개 / 3.5h |
| 백엔드 (BE) | 10개 / 19.0h | 3개 / 3.5h | 2개 / 3.0h | 15개 / 25.5h |
| 프론트엔드 (FE) | 10개 / 20.5h | 4개 / 7.0h | 3개 / 4.0h | 17개 / 31.5h |
| **합계** | **23개 / 43.0h** | **7개 / 10.5h** | **5개 / 7.0h** | **35개 / 60.5h** |

- DB 단위에는 P1·P2 Task가 없다. P1·P2 기능(재사용 감지, 탈퇴, 공유 카테고리 변경 등)은 현재 스키마로 처리되며 컬럼 추가가 필요 없다(ERD 3.6, EQ-02).

## 2. 일정 요약과 2일 적합성

### 2.1 P0 합계 계산

| 구분 | 계산 | 시간 |
|---|---|---|
| DB P0 | DB-01 1.0 + DB-02 1.5 + DB-03 1.0 | 3.5h |
| 백엔드 P0 | BE-01 1.5 + BE-02 2.5 + BE-03 1.0 + BE-04 1.5 + BE-05 2.0 + BE-06 1.5 + BE-07 2.0 + BE-08 2.5 + BE-09 3.0 + BE-10 1.5 | 19.0h |
| 프론트엔드 P0 | FE-01 2.5 + FE-02 1.5 + FE-03 1.5 + FE-04 2.0 + FE-05 1.5 + FE-06 2.5 + FE-07 2.5 + FE-08 1.5 + FE-09 3.0 + FE-10 2.0 | 20.5h |
| **P0 합계** | | **43.0h** |
| 2일 예산 | 8h × 2일 | 16.0h |
| **초과** | 43.0 − 16.0 | **27.0h (예산의 약 2.7배)** |

**결론: P0만으로도 2일(16시간) 안에 들어가지 않는다.** 1인·8시간/일 기준으로 P0는 약 5.4일이 걸린다고 본다. 추정치는 1인 수작업 기준이며, 코드 생성 도구를 쓰면 줄어들 수 있으나 그만큼 줄어든다는 근거는 없다.

### 2.2 단위 순서 규칙이 P0 완료 시점에 주는 영향

규칙상 FE-01은 백엔드 마지막 Task(BE-15, P2)를 선행으로 둔다. 따라서 프론트엔드 P0를 시작하기 전에 백엔드 P1·P2(6.5h)가 먼저 끝나야 한다.

| 누적 시점 | 끝나는 작업 | 누적 시간 | 8h/일 환산 |
|---|---|---|---|
| ① | DB 전부 (DB-01~03) | 3.5h | 0.4일 |
| ② | 백엔드 P0 (BE-01~10) — 서버 쪽 출시 판정(T-03) 통과 | 22.5h | 2.8일 |
| ③ | 백엔드 P1·P2 (BE-11~15) | 29.0h | 3.6일 |
| ④ | 프론트엔드 P0 (FE-01~10) — **MVP(P0) 출시 판정 가능** | 49.5h | 6.2일 |
| ⑤ | 프론트엔드 P1 (FE-11~14) | 56.5h | 7.1일 |
| ⑥ | 프론트엔드 P2 (FE-15~17) | 60.5h | 7.6일 |

- 화면이 생기는 시점이 ④ 구간(3.6일 이후)이라 PRD 8장의 Day 1 마일스톤("화면에서 등록·수정·삭제·완료, 목록 필터·정렬")은 이 순서로는 지킬 수 없다. Day 1 끝에 확인할 수 있는 것은 API 수준 동작뿐이다.

### 2.3 사용자가 정해야 할 선택지

| 선택지 | 내용 | P0 완료까지 | 비용 |
|---|---|---|---|
| A. 그대로 진행 | 이 계획대로 | 약 49.5h (6.2일) | 2일 목표 포기 |
| B. FE-01 선행을 BE-10으로 바꿈 | 백엔드 P1·P2를 프론트엔드 P0 뒤로 미룸 (지시 5번의 예외 승인 필요) | 약 43h (5.4일) | 단위 순서 규칙 위반 |
| C. PRD R-01 축소안 적용 | FR-23 기본 정렬만(−1h, FE-06·BE-08), FR-33 공유자별 색 대신 공유 일정 단일 색(−0.5h, FE-07) | A 또는 B에서 약 −1.5h | 여전히 2일 불가 |
| D. 2일 범위 재정의 | 예: 공유(FR-40~43)를 3일째로 미룸(BE-09 3h + FE-09 3h + BE-10 일부) | 2일 안에는 여전히 불가(약 36h) | PRD가 P0로 확정한 공유 핵심 흐름 지연 |

어느 선택지로도 P0 전체가 16시간에 들어가지 않는다. 일정(기간)을 늘리거나 P0 범위를 다시 정하는 결정이 필요하다.

---

## 3. 데이터베이스 Task (DB-01 ~ DB-03)

### DB-01 7-schema.sql을 PostgreSQL 18에서 실행해 검증

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-01~FR-45 공통 기반 / BR-03, BR-04, BR-06, BR-07b, BR-11, BR-15b, BR-16, BR-17, BR-18a, BR-39, BR-48 / S-09, S-13 / ERD 3~4장 |
| 선행 | 없음 |
| 예상 소요 | 1.0h |
| 산출물 | `backend/scripts/verify-schema.sql` (제약 검증 SQL, 실행 후 ROLLBACK) |

**수행 작업**
- 로컬에 PostgreSQL 18을 준비하고 UTF8 인코딩으로 `mycalendar_dev`, `mycalendar_test` 두 DB를 만든다(T-05).
- `docs/7-schema.sql`을 `psql -v ON_ERROR_STOP=1`로 `mycalendar_dev`에 실행한다. Windows에서는 `PGCLIENTENCODING=UTF8`을 지정해 '기본' 한글 리터럴이 깨지지 않게 한다.
- `verify-schema.sql`을 작성한다. 전체를 `BEGIN … ROLLBACK`으로 감싸고, 위반 케이스는 `DO` 블록에서 기대한 예외(check_violation 23514, unique_violation 23505, foreign_key_violation 23503)를 잡지 못하면 `RAISE EXCEPTION`으로 실패시킨다.
- 실행 중 발견한 DDL 문제는 DB-02의 `001_init.sql`에 고치고, 7-schema.sql·7-erd.md와의 차이를 목록으로 남긴다(문서 갱신은 이 계획의 범위 밖).

**완료 조건**
- [x] `7-schema.sql`이 PG18에서 오류 없이 끝나고 `\dt`에 테이블 6개(users, categories, schedules, share_requests, share_request_categories, refresh_tokens)가 보인다.
- [x] `id`를 생략한 INSERT에 `gen_random_uuid()` 값(UUID v4)이 채워진다.
- [x] '기본' 카테고리(is_default = true)가 저장되고, 조회한 이름이 '기본'으로 정확히 나온다.
- [x] `verify-schema.sql` 실행이 오류 없이 끝나며, 아래 위반 케이스가 모두 기대한 SQLSTATE로 거부된다.
  - 같은 사용자에 기본 카테고리 2개(23505), 기본 카테고리 이름이 '기본'이 아님(23514), 같은 사용자 안 중복 이름(23505), 이름 0자·21자(23514)
  - 다른 사용자의 카테고리로 일정 INSERT(23503, BR-06), `end_at < start_at`(23514), 반복 주기 없이 `recurrence_until`만 있음(23514), 제목 101자(23514)
  - 자기 자신에게 요청(23514), 같은 쌍에 REQUESTED 2건(23505), 메시지 공백만·201자(23514), REQUESTED인데 `decided_at` 있음(23514)
  - 공유자가 아닌 사용자의 카테고리를 `share_request_categories`에 INSERT(23503, BR-18a)
  - `token_hash` 31바이트(23514), `client_type = 'web'`(23514)
- [x] 정상 케이스(메시지 정확히 200자, 종료 상태 요청이 있는 쌍에 새 REQUESTED)가 성공한다.
- [x] 실행 후 DB에 검증 데이터가 남지 않는다(ROLLBACK).

### DB-02 마이그레이션 적용 방식 구축

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | S-01, S-02, S-12, S-16, T-05 / EQ-07(PA-03) / FR-01(SC-01 E2), FR-10 |
| 선행 | DB-01 |
| 예상 소요 | 1.5h |
| 산출물 | `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig.json`, `backend/.env.example`, `backend/src/config.ts`(DATABASE_URL만), `backend/migrations/001_init.sql`, `backend/migrations/002_input_length.sql`, `backend/scripts/migrate.ts`, 저장소 루트 `.gitignore` |

**수행 작업**
- 백엔드 패키지의 최소 골격을 만든다(PA-01): `"type": "module"`, Node 26, 의존성은 `pg`만. tsconfig는 원칙 문서 6.1(`erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`)을 따른다.
- `src/config.ts`에서 `DATABASE_URL`만 읽고 없으면 즉시 종료한다(S-01). 나머지 키는 BE-01에서 추가한다.
- `001_init.sql` = DB-01을 통과한 7-schema.sql에서 `BEGIN`/`COMMIT`만 뺀 내용(PA-02). 트랜잭션은 `migrate.ts`가 파일 단위로 감싼다.
- `002_input_length.sql` = EQ-07 CHECK 추가: `users.login_id ~ '^[A-Za-z0-9]{4,20}$'`, `schedules.memo` 2,000자 이하(PA-03).
- `scripts/migrate.ts`: `schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`를 만들고, `migrations/`의 파일을 번호순으로 읽어 적용되지 않은 파일만 한 트랜잭션씩 적용·기록한다. 실패하면 그 파일을 롤백하고 비 0 코드로 끝낸다.
- npm 스크립트: `migrate`(`node --env-file=.env scripts/migrate.ts`), `migrate:test`(`--env-file=.env.test`).

**완료 조건**
- [x] 빈 `mycalendar_dev`와 `mycalendar_test`에 각각 `npm run migrate`/`npm run migrate:test`를 실행하면 001·002가 적용되고 `schema_migrations`에 2행이 생긴다.
- [x] 같은 명령을 다시 실행하면 적용 0건으로 오류 없이 끝난다.
- [x] 일부러 잘못된 `003_broken.sql`을 두고 실행하면 비 0 코드로 끝나고, 003의 변경과 기록이 남지 않는다(확인 후 파일 삭제).
- [x] 002 적용 후 `login_id` 'abc'(3자)·'user_a'(밑줄)와 2,001자 메모 INSERT가 23514로 거부된다.
- [x] `DATABASE_URL` 없이 실행하면 키 이름을 알리는 메시지와 함께 비 0 코드로 끝난다.
- [x] `.env`, `.env.test`가 `git status`에 나타나지 않고 `.env.example`은 커밋 대상이다(S-02).

### DB-03 개발용 시드 데이터

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | SC-04, SC-06, SC-09, SC-11, SC-17, SC-18 전제 데이터 / BR-19, BR-35, BR-46 / ERD Q1~Q3 |
| 선행 | DB-02 |
| 예상 소요 | 1.0h |
| 산출물 | `backend/scripts/seed.sql`, npm 스크립트 `db:seed`, `db:reset` |

**수행 작업**
- `seed.sql`은 기존 데이터를 `TRUNCATE … CASCADE`로 비운 뒤 SC 등장인물 데이터를 넣는다. 비밀번호 해시는 개발 DB에만 `pgcrypto`의 `crypt('password123', gen_salt('bf', 12))`로 만든다(PA-04).
  - 사용자: `usera`(에이), `userb`(비), `userc`(씨)
  - 카테고리: A = 기본·업무 / B = 기본·가족·업무 / C = 기본·식사
  - A의 일정(SC-09 표, 날짜는 `current_date` 기준 상대값이라 언제 실행해도 상태 관계가 유지됨, Asia/Seoul): X(업무, +2일, 시작 전), Y(업무, −1~+1일 종일, 진행 중), Z(기본, −7~−3일, 지연), W(업무, −7일, 완료), "운동"(기본, 매주 무기한, 2026-12-01 07:00~08:00), "월말 정산"(기본, 2027-01-31 종일, 매월, 종료일 2027-06-30)
  - B의 일정: "가족 모임"(가족, +12일 종일, 메모 있음), "출장"(업무) / C의 일정: "점심 약속"(식사)
  - 공유: A(구독자)←B '가족' APPROVED, A←C '식사' APPROVED (`decided_at` 채움)
- `db:reset`은 dev DB의 `public` 스키마를 지우고 다시 만든 뒤 `migrate` → `seed`를 실행한다. `NODE_ENV=production`이면 실행을 거부한다(데이터 손실 방지).

**완료 조건**
- [x] `npm run db:reset` 후 users 3, categories 7, schedules 9, share_requests 2, share_request_categories 2행이다.
- [x] 연속 두 번 실행해도 같은 결과다.
- [x] ERD Q1을 usera ID와 넓은 범위로 실행하면 A의 일정 6건 + "가족 모임" + "점심 약속"이 나오고 "출장"은 없다(BR-19).
- [x] ERD Q2를 usera ID로 실행하면 기본·업무(A), 가족(B), 식사(C)가 나오고 B의 '업무'는 없다(BR-46, SC-09 R2).
- [x] ERD Q3를 B의 '가족'에 대해 트랜잭션 안에서 실행하면 "가족 모임"이 B의 '기본'으로 옮겨지고 A←B 공유가 STOPPED가 된다. 확인 후 ROLLBACK(BR-35, SC-04 A1).
- [x] `NODE_ENV=production npm run db:reset`은 아무것도 바꾸지 않고 비 0 코드로 끝난다.

---

## 4. 백엔드 Task (BE-01 ~ BE-15)

### 4.1 P0

### BE-01 백엔드 골격과 공통 HTTP

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | NFR-07, NFR-08, NFR-09 / L-01~L-04, L-10, N-07, S-01, S-02, S-06, S-08, S-10, S-11, S-13, T-05, T-07 |
| 선행 | DB-03 (DB 마지막 Task) |
| 예상 소요 | 1.5h |
| 산출물 | `backend/src/server.ts`, `backend/src/app.ts`, `backend/src/config.ts`(확장), `backend/src/db.ts`, `backend/src/http/`(AppError, 에러 핸들러, 요청 로그, X-Timezone 검증), ESLint·Prettier 설정, `backend/test/api/helpers.ts` |

**수행 작업**
- 의존성 추가: `express`, `zod`, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`(PQ-03 [가정]).
- `config.ts`에 `JWT_ACCESS_SECRET`(32바이트 이상), `CORS_ORIGIN`, `PORT`, `NODE_ENV` 추가. 형식 오류면 즉시 종료.
- `db.ts`: pg Pool(세션 TimeZone UTC, S-13)과 `withTransaction(fn)`.
- `app.ts`: cors(출처 하나 + credentials, S-06), `express.json`, cookie-parser, `/api/v1` 라우터, 404 핸들러, 에러 핸들러. 테스트가 이 앱을 임의 포트로 띄운다(T-05).
- `http/`: `AppError(code)` → 상태 코드 매핑(PA-05), zod 오류 → 400 `VALIDATION_ERROR`, 그 밖 → 500 `INTERNAL_ERROR`(스택·SQL 미포함, S-10), 요청 로그 JSON 한 줄(S-11), `X-Timezone` 유효성 검사(IANA 이름, 실패 시 400 `TIMEZONE_INVALID`).
- `npm run check` = lint + format 검사 + `tsc --noEmit` + `node --test`(T-07). `test/api/helpers.ts`에 앱 기동·종료와 fetch 도우미를 둔다.

**완료 조건**
- [x] `npm run dev`로 서버가 뜨고 `GET /api/v1/없는경로`가 404 `{ "error": { "code": "NOT_FOUND", … } }`를 반환한다.
- [x] `JWT_ACCESS_SECRET`이 없거나 32바이트 미만이면 서버가 키 이름을 알리고 비 0 코드로 끝난다.
- [x] 처리되지 않은 예외는 500 `INTERNAL_ERROR`로 응답하고 본문에 스택·SQL이 없다(임시 라우트로 확인 후 제거).
- [x] 요청 로그가 JSON 한 줄이고 `Authorization`·`Cookie` 헤더와 본문이 없다.
- [x] `CORS_ORIGIN`이 아닌 Origin의 요청에는 `Access-Control-Allow-Origin`이 붙지 않는다.
- [x] `npm run check`가 통과한다.

### BE-02 인증 API (가입·로그인·재발급·로그아웃)와 인증 미들웨어

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-01 / BR-01, BR-03, BR-48 / NFR-05, NFR-06, NFR-13~NFR-16 / SC-01, SC-02 / D-3 / L-10, S-03~S-05 / AQ-01, AQ-03, EQ-03, EQ-06, EQ-10 |
| 선행 | BE-01 |
| 예상 소요 | 2.5h |
| 산출물 | `backend/src/modules/identity/auth.{routes,controller,service,schema}.ts`, `user.repository.ts`, `refresh-token.repository.ts`, `backend/src/http/` 인증 미들웨어 |

**수행 작업**
- `POST /api/v1/auth/signup`: 아이디(영문·숫자 4~20자), 비밀번호(8자 이상), 표시 이름(1~20자) 검증 → 한 트랜잭션에서 사용자 + '기본' 카테고리 생성(BR-03) → 토큰 발급(FR-01 ⑥). '기본' 카테고리 INSERT는 identity 모듈의 자기 repository SQL로 한다(PA-15).
- `POST /api/v1/auth/login`: bcrypt cost 12 비교(S-05). 아이디 없음·비밀번호 틀림·탈퇴 사용자를 같은 401로 응답한다.
- 토큰: Access = HS256, 클레임은 `sub`·`exp`만, 15분(S-03). Refresh = 32바이트 무작위, DB에는 SHA-256만, `expires_at = 발급 시점 + 14일`(EQ-03). 웹은 `HttpOnly; Secure; SameSite=None; Partitioned; Path=/api/v1/auth` 쿠키(S-04, AQ-01), 모바일은 본문(PA-07). 응답 본문에 `accessToken`과 `user { id, loginId, displayName }`(PA-06).
- `POST /api/v1/auth/refresh`: 쿠키 또는 본문의 토큰으로 한 트랜잭션에서 `UPDATE … SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()` → 1행이면 새 토큰 발급, 아니면 401(D-3). 로그인·재발급 때 그 사용자의 만료 토큰 행을 지운다(EQ-06).
- `POST /api/v1/auth/logout`: 토큰 폐기 + 쿠키 삭제, 토큰이 없어도 204.
- 인증 미들웨어: 위 4개 경로를 뺀 모든 `/api/v1` 경로에 적용, 알고리즘 고정 검증 후 `req.userId`만 설정(L-10).

**완료 조건**
- [x] 올바른 가입 요청 → 201, 본문에 `accessToken`·`user`, `Set-Cookie`에 HttpOnly·Secure·SameSite=None·Partitioned·Path=/api/v1/auth. DB에 그 사용자의 카테고리가 '기본' 1개만 있다(SC-01 R1, FR-01 ①⑥).
- [x] 이미 있는 아이디로 가입 → 409 `USER_LOGIN_ID_TAKEN`, users 행 수 변화 없음(SC-01 E1·R3).
- [x] 아이디 'abc'·'user_a', 비밀번호 7자, 표시 이름 ''·21자 → 400 `VALIDATION_ERROR`(SC-01 E2).
- [x] 없는 아이디와 틀린 비밀번호 로그인이 같은 401 `AUTH_INVALID_CREDENTIALS`와 같은 메시지를 반환한다(WF-01).
- [x] `users.password_hash`가 `$2b$12$`로 시작하고, 서버 로그 어디에도 비밀번호·토큰이 없다(NFR-05, S-11).
- [x] 재발급 → 200, 새 쿠키 값이 이전 값과 다르다. 이전 토큰으로 다시 재발급 → 401 `AUTH_REFRESH_INVALID`(SC-02 R2·R3).
- [x] `clientType: "MOBILE"`으로 로그인하면 본문에 `refreshToken`이 오고, 그 값을 본문에 넣은 재발급이 200이다(NFR-15).
- [x] 로그아웃 → 204, 그 토큰으로 재발급 → 401(SC-02 R4).
- [x] 토큰 없이 인증 제외 경로가 아닌 `/api/v1/…` 호출 → 401 `AUTH_REQUIRED`(SC-01 R4).
- [x] Access Token을 디코딩하면 `sub`·`exp` 외 클레임이 없다(S-03).

### BE-03 토큰 흐름 자동 테스트 (T-04)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-01 ④⑤ / NFR-13, NFR-14, NFR-16 / SC-02 / T-01 ③, T-04, T-05, N-08 |
| 선행 | BE-02 |
| 예상 소요 | 1.0h |
| 산출물 | `backend/test/api/auth.test.ts`, `backend/test/api/helpers.ts`(가입 도우미·쿠키 처리 추가) |

**수행 작업**
- 테스트마다 고유 아이디로 새 사용자를 가입시킨다(T-05, 공유 픽스처 없음). `mycalendar_test` DB만 쓴다.
- 테스트 케이스: 가입 시 기본 카테고리 1개 생성 / 재발급 rotation(새 토큰이 다르고 이전 토큰은 401) / 로그아웃 후 재발급 401 / 토큰 없이 보호 API 401 / `exp`가 지난 Access Token(같은 비밀 키로 서명)으로 보호 API 401 / 다른 비밀 키로 서명한 토큰 401.

**완료 조건**
- [x] `npm test`에서 위 6개 테스트가 통과하고, 테스트 이름이 `FR-01`·`NFR-14` 같은 ID로 시작한다(N-08).
- [x] `.env.test`의 `DATABASE_URL`만 쓰며, 테스트 후 `mycalendar_dev` 데이터가 바뀌지 않는다.
- [x] 테스트를 두 번 연속 실행해도 통과한다(아이디 충돌 없음).
- [x] `npm run check`가 통과한다.

### BE-04 domain: 기간 변환과 진행 상태 판정 (+ 단위 테스트)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-10, FR-13, FR-20 / BR-07a, BR-07b, BR-10, BR-29~BR-34, BR-36, BR-37 / SC-05, SC-06 R4, SC-08, SC-09 A1 / P-02, P-07, L-07, T-02 / PQ-01, EQ-01 |
| 선행 | BE-01 |
| 예상 소요 | 1.5h |
| 산출물 | `backend/src/domain/period.ts`, `backend/src/domain/progress-status.ts`, `backend/test/domain/period.test.ts`, `backend/test/domain/progress-status.test.ts` |

**수행 작업**
- Node 26에서 `Temporal`이 기본 활성인지 먼저 확인한다. 아니면 `luxon`을 설치하고 `domain/` 안에서만 import한다(PQ-03 [가정]).
- `period.ts`: (시작·종료 일자, 선택 시간, 종일 여부, 일정 타임존) → 절대 시각. 시간이 비었거나 종일이면 시작일 00:00 ~ 종료일 다음 날 00:00(BR-36). 종료 < 시작이면 실패(BR-07b). 반복 종료일 < 시작일이면 실패(SC-06 E1 [가정]).
- `progress-status.ts`: `(일정, now)` → `NOT_STARTED | IN_PROGRESS | COMPLETED | OVERDUE`(BR-29~BR-32). 반복 일정은 시작 = 첫 회차 시작, 종료 = `recurrence_until` 다음 날 00:00(일정 타임존), 종료일이 없으면 OVERDUE가 되지 않는다(BR-34, PA-12).
- 두 파일 모두 `now`·타임존을 인자로 받고 I/O·`Date.now()`·`process.env`를 쓰지 않는다(L-07). 규칙 함수에 `// BR-xx` 주석(N-08).

**완료 조건**
- [x] 표 기반 테스트가 통과한다(T-02).
  - 2026-12-15 종일, Asia/Seoul → `2026-12-14T15:00:00Z` ~ `2026-12-15T15:00:00Z`(SC-05 R2, BR-36)
  - 종료가 시작보다 1분 앞섬 → 실패, 종료 = 시작 → 허용(BR-07b, DB CHECK와 같은 기준)
  - `now` = 시작 시각 → IN_PROGRESS, `now` = 종료 시각 → OVERDUE, `now` < 시작 → NOT_STARTED(BR-30~BR-32 경계)
  - 완료 표시면 기간과 관계없이 COMPLETED, 완료 해제 시 기간으로 재판정(BR-29, BR-33)
  - 종일 Y(종료일 12-09): 2026-12-09 23:59 KST → IN_PROGRESS, 2026-12-10 00:00 KST → OVERDUE(SC-09 A1)
  - 매주 무기한 반복, 100년 뒤 `now` → OVERDUE 아님(SC-06 R4) / 종료일이 지난 반복 → OVERDUE
- [x] `src/domain/`에서 `express`, `pg`, `process.env`, `Date.now` 검색 결과가 0건이다.
- [x] `npm run check`가 통과한다.

### BE-05 domain: 반복 회차 전개 (+ 단위 테스트)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-11, FR-32, FR-25(P1에서 사용) / BR-11, BR-13, BR-39, BR-40, BR-47 / NFR-04 / SC-06, SC-10 R3·R4 / R-02, T-02 / EQ-01 |
| 선행 | BE-04 |
| 예상 소요 | 2.0h |
| 산출물 | `backend/src/domain/recurrence.ts`, `backend/test/domain/recurrence.test.ts` |

**수행 작업**
- `expandOccurrences(일정, from, to)`: 조회 범위와 겹치는 회차만 계산한다. 회차 n은 "원래 시작 일자 + n × 주기"로 매번 원본에서 계산해 월말 표류를 막고, 없는 날짜(31일, 2월 29일)는 건너뛴다(BR-40). 계산은 일정 타임존의 로컬 날짜·시간 기준(EQ-01). 회차 길이는 원래 일정과 같다.
- 범위 시작 근처 회차 번호로 바로 건너뛰어, 무기한 반복이라도 계산량이 조회 범위에 비례하게 한다(NFR-04).
- `hasOccurrenceIn(일정, from, to)`: 범위 안 회차 존재 여부(BR-47, P1 기간 조회에서 사용).

**완료 조건**
- [x] 표 기반 테스트가 통과한다(T-02).
  - 주기 4종(YEARLY/MONTHLY/WEEKLY/DAILY) 기본 전개
  - 매월 2027-01-31 종일, 종료일 2027-06-30, 범위 2027-01-01~2027-08-01 → 1/31, 3/31, 5/31만(SC-06 R2)
  - 매년 2028-02-29 → 2029~2031년 없음, 2032-02-29 있음(BR-40)
  - 종료일 당일 시작 회차는 포함, 다음 날 이후는 없음(BR-39, PA-12)
  - 범위 밖 → 0건, 범위 시작 전에 시작해 범위에 걸친 회차는 포함
  - 매주 2026-12-01 07:00 KST 무기한 → 어느 달이든 매주 화요일 07:00 KST(SC-06 R3)
  - 매일 무기한 일정을 100년 뒤 42일 범위로 전개 → 정확히 42건
  - 2027년 2월 범위의 `hasOccurrenceIn`("월말 정산") = false, 3월 = true(SC-10 R3·R4)
- [x] `npm run check`가 통과한다.

### BE-06 카테고리 API (BR-35 공유 정리 포함)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-02, FR-22(필터 항목) / BR-02~BR-04, BR-35, BR-46 / SC-04, SC-01 R1·R2 / WF-08 / L-05, L-08, L-09 / ERD Q2, Q3 / EQ-05 |
| 선행 | BE-02 |
| 예상 소요 | 1.5h |
| 산출물 | `backend/src/modules/scheduling/category.{routes,controller,service,repository,schema}.ts`, `backend/src/modules/sharing/share-request.service.ts`·`share-request.repository.ts`(BR-35 정리 함수만 먼저 생성) |

**수행 작업**
- `GET /api/v1/categories`: 내 카테고리(일정 건수, 공유 중 여부 포함) + '승인됨' 공유에서 받은 카테고리(공유자 표시 이름)를 `isMine`과 함께 반환(PA-08, ERD Q2).
- `POST`·`PATCH /:id`: 앞뒤 공백 제거 후 1~20자(PA-13), 중복은 23505를 409로 변환. 기본 카테고리 이름 변경·삭제는 409 `CATEGORY_DEFAULT_LOCKED`.
- `DELETE /:id`: ERD Q3 순서의 한 트랜잭션. scheduling service가 sharing service의 정리 함수(공유 카테고리 행 삭제, 0개가 된 APPROVED → STOPPED)를 같은 트랜잭션으로 호출한다(L-09).
- 모든 repository 함수는 `userId`를 WHERE에 넣는다(L-05). 남의 카테고리 ID는 404 `CATEGORY_NOT_FOUND`.

**완료 조건**
- [x] '운동' 추가 → 201, '헬스'로 변경 → 200, 목록에 '헬스'가 있고 '운동'은 없다(SC-04 R1).
- [x] 이름 ''·'   '·21자 → 400, 이미 있는 '업무' → 409 `CATEGORY_NAME_TAKEN`, 데이터 변화 없음(SC-04 E1·E2·R4).
- [x] 기본 카테고리 PATCH·DELETE → 409 `CATEGORY_DEFAULT_LOCKED`, 데이터 변화 없음(SC-04 E3).
- [x] 다른 사용자의 카테고리 ID로 PATCH·DELETE → 404 `CATEGORY_NOT_FOUND`.
- [x] 시드에서 B가 '가족'을 삭제 → 204, "가족 모임"이 B의 '기본'으로 옮겨지고(삭제되지 않음) A←B 공유가 STOPPED가 된다(SC-04 R2, A1).
- [x] 시드의 usera로 `GET /categories` → 기본·업무(`isMine: true`), 가족(비)·식사(씨)(`isMine: false`), B의 '업무'는 없음(BR-46).

### BE-07 일정 등록·상세·수정·삭제·완료 API

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-10, FR-11, FR-12, FR-13, FR-42 ② / BR-05, BR-06, BR-07b, BR-08a, BR-08b, BR-12, BR-14a, BR-20a, BR-20b, BR-36, BR-38, BR-39 / SC-05, SC-06, SC-07, SC-08, SC-17 E1·E2 / D-6 / L-05, L-06, N-07 / AA-04 |
| 선행 | BE-04, BE-06 |
| 예상 소요 | 2.0h |
| 산출물 | `backend/src/modules/scheduling/schedule.{routes,controller,service,repository,schema}.ts` |

**수행 작업**
- 입력: 제목(1~100자), 메모(2,000자 이하), 시작·종료 일자(`YYYY-MM-DD`), 선택 시간(`HH:mm`), 종일 여부, 카테고리 ID(선택), 반복(주기 + 선택 종료일), `isCompleted`(PATCH). 일정 타임존은 요청의 `X-Timezone`으로 저장·갱신(EQ-01). 필드명은 이 Task에서 정하고 FE-01의 `api/types.ts`에 그대로 옮긴다.
- 카테고리 미지정 → 기본 카테고리(BR-05). 내 카테고리가 아니면 404 `CATEGORY_NOT_FOUND`(BR-06).
- `GET /:id`, `PATCH /:id`, `DELETE /:id`: 열람 가능 일정 단일 함수(L-06)로 찾는다. 내 일정이면 처리, 열람만 가능한 공유 일정의 변경은 403 `SCHEDULE_READ_ONLY`, 그 밖은 404 `SCHEDULE_NOT_FOUND`(D-6). 완료 토글도 같은 `PATCH { isCompleted }`.
- 응답에 `progressStatus`, `isMine`, 소유자 표시 이름, 카테고리명을 담는다(AA-03).

**완료 조건**
- [x] (SC-05 1) "주간 회의" 2026-12-10 14:00~15:00, 카테고리 '업무' → 201, `progressStatus: NOT_STARTED`(SC-05 R1).
- [x] (SC-05 2) "연차" 2026-12-15 시간 없음, 카테고리 없음 → 201, 카테고리 '기본', `isAllDay: true`, 기간 = BR-36(SC-05 R2).
- [x] 제목 ''·101자, 종료 < 시작, 반복 종료일 < 시작일 → 400. 다른 사용자의 카테고리 ID → 404. 모두 일정이 생성되지 않는다(SC-05 E1~E3, SC-06 E1).
- [x] 매월 반복 등록 → schedules에 1행만 생긴다(BR-12). 반복 일정 PATCH로 시간 변경 → 같은 1행이 바뀐다(BR-14a, SC-07 R1).
- [x] 시드의 Z에 `PATCH { isCompleted: true }` → 200 COMPLETED, `false` → 200 OVERDUE(SC-08 R1·R2).
- [x] usera가 "가족 모임"에 GET → 200 `isMine: false`, PATCH·DELETE·완료 → 403 `SCHEDULE_READ_ONLY`, "출장"에 GET·PATCH → 404 `SCHEDULE_NOT_FOUND`. B의 데이터 변화 없음(SC-17 E1·E2·R4, SC-08 E1).
- [x] `X-Timezone` 없음 또는 'Mars/Base' → 400 `TIMEZONE_INVALID`.

### BE-08 일정 목록·캘린더 회차 조회 API (필터·정렬)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-20, FR-21, FR-22, FR-23, FR-30, FR-32, FR-33, FR-42 / BR-10, BR-12, BR-13, BR-19, BR-24, BR-26, BR-27, BR-29~BR-34, BR-37 / NFR-03, NFR-04, NFR-07 / SC-06, SC-09, SC-11, SC-17 R1 / D-4 / L-06, S-08 / ERD Q1 / AA-03 |
| 선행 | BE-05, BE-07 |
| 예상 소요 | 2.5h |
| 산출물 | `backend/src/domain/schedule-filter.ts`, `schedule.repository.ts`의 `findVisibleSchedules`, `schedule.service`·`controller`의 목록·회차 조회, `backend/src/modules/scheduling/schedule.routes.ts`(`/occurrences` 추가) |

**수행 작업**
- `findVisibleSchedules(userId, 범위?)` = ERD Q1(범위는 선택). 목록·캘린더·상세가 모두 이 함수만 쓴다(L-06).
- `schedule-filter.ts`: 상태·카테고리 필터(항목 내 OR, 항목 간 AND, BR-24)와 정렬(시작·종료 일시, 카테고리, 진행 상태 × 오름/내림, 기본 시작 일시 오름차순, BR-27). 정렬 키는 화이트리스트(S-08).
- `GET /api/v1/schedules?status=&categoryId=&sort=&order=`: 반복 일정은 1행(BR-12), 행마다 `progressStatus`·`isMine`·소유자 ID·표시 이름·카테고리명(AA-03).
- `GET /api/v1/occurrences?from=YYYY-MM-DD&to=YYYY-MM-DD`: `from` 포함·`to` 제외, `X-Timezone` 기준, 최대 42일(S-08). 회차마다 일정 ID, 회차 기간, 종일 여부, 반복 여부, `progressStatus`(시리즈 1개 상태), `isMine`, 소유자, 카테고리명. 목록과 같은 필터 파라미터를 받는다.

**완료 조건**
- [x] 시드의 usera로 `GET /schedules` → A의 일정 6건 + "가족 모임" + "점심 약속", 반복 일정은 각 1행, "출장" 없음, 시작 일시 오름차순(SC-09 R1, FR-20 ①).
- [x] X·Y·Z·W의 `progressStatus`가 각각 NOT_STARTED·IN_PROGRESS·OVERDUE·COMPLETED다(SC-09 표).
- [x] `status=NOT_STARTED&status=OVERDUE` → IN_PROGRESS·COMPLETED 일정이 없고 X·Z·"가족 모임"이 포함된다. 여기에 `categoryId=<A의 업무>`를 더하면 X만 남는다(SC-09 R3·R4).
- [x] `sort=endAt&order=desc` → 종료 일시 내림차순(SC-09 R5). `sort=password` → 400.
- [x] `/occurrences?from=2027-01-01&to=2027-02-11` → "월말 정산"은 1/31 한 건, "운동"은 매주 화요일 07:00 KST. `from=2027-02-01&to=2027-03-01` → "월말 정산" 없음(SC-06 R2·R3).
- [x] 범위 43일 → 400(NFR-04, S-08).
- [x] B의 일정 항목은 `isMine: false`와 공유자 표시 이름 '비'를 담는다(FR-33 ②, AA-03).
- [x] 로컬에서 시드 데이터로 두 API 응답이 각각 500ms 미만이다(NFR-03 참고 측정, 운영 규모 측정은 아님).

### BE-09 공유 요청 API (요청·승인·거절·중지·해지)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-40, FR-41, FR-42, FR-43 / BR-15a, BR-15b, BR-16, BR-17, BR-18a, BR-18b, BR-19, BR-22a, BR-22b, BR-23, BR-41, BR-44 / NFR-07, NFR-16 / SC-15, SC-16, SC-17, SC-18 / WF-09~WF-11 / D-5 / L-08, L-09, N-07 / 도메인 정의서 6.1 / EQ-08 |
| 선행 | BE-06 |
| 예상 소요 | 3.0h |
| 산출물 | `backend/src/domain/share-status.ts`, `backend/src/modules/sharing/share-request.{routes,controller,service,repository,schema}.ts`, `backend/src/modules/identity/`의 로그인 아이디 조회 service 함수 |

**수행 작업**
- `share-status.ts`: 상태 전이 표(REQUESTED → APPROVED/REJECTED/CANCELED, APPROVED → STOPPED/UNSUBSCRIBED)와 전이별 행위자(공유자: approve·reject·stop, 구독자: cancel·unsubscribe).
- `POST /api/v1/share-requests { loginId, message }`: 메시지는 공백 포함 유니코드 문자(코드 포인트) 1~200자, 공백만 불가(BR-15b, PA-14). 본인 → 400 `SHARE_REQUEST_SELF`, 없거나 탈퇴한 아이디 → 404 `USER_NOT_FOUND`(identity service 호출, L-08), 활성 요청 중복(23505) → 409 `SHARE_REQUEST_DUPLICATE`.
- `GET /api/v1/share-requests`: 내가 구독자 또는 공유자인 요청 전부를 역할·상대(아이디·표시 이름)·공유 카테고리 목록과 함께 반환(PA-09).
- `POST /:id/approve { sharedCategoryIds }`(1개 이상, 공유자 본인 카테고리만, 한 트랜잭션), `/:id/reject`, `/:id/stop`, `/:id/unsubscribe`. 본인 역할이 아닌 요청 → 404 `SHARE_REQUEST_NOT_FOUND`, 허용되지 않는 전이 → 409 `SHARE_REQUEST_INVALID_STATE`. 갱신은 `UPDATE … WHERE status = '현재 상태'`로 경쟁을 막는다(ERD 5장).

**완료 조건**
- [x] 새 사용자 A가 B에게 요청 → 201 REQUESTED, A의 `GET /share-requests`에 1건(SC-15 R1).
- [x] 본인 아이디 → 400, `userB`·`user`·없는 아이디 → 404 `USER_NOT_FOUND`(응답에 사용자 정보 없음), 메시지 ''·'   '·201자 → 400, 같은 상대에게 재요청 → 409. 모두 요청이 생성되지 않는다(SC-15 E1~E4, R2·R3).
- [x] 이모지·한글을 섞은 정확히 200자 메시지 → 201(코드 포인트 기준).
- [x] 빈 `sharedCategoryIds`로 승인 → 400, 상태 REQUESTED 유지(SC-16 E1·R4). 다른 사용자의 카테고리 ID 포함 → 400 `SHARE_CATEGORY_INVALID`, 아무것도 바뀌지 않음.
- [x] 구독자 A가 자기 요청을 approve → 404. B가 '가족'으로 승인 → 200 APPROVED, `decided_at` 기록(SC-16 R2).
- [x] 거절된 요청을 다시 승인 → 409 `SHARE_REQUEST_INVALID_STATE`(SC-16 R3, WF-09 "이미 처리된 요청").
- [x] 승인 직후 A의 `GET /schedules`에 "가족 모임"이 있고 "출장"은 없다. B가 새 카테고리 '취미'에 "등산"을 만들어도 A에게 보이지 않는다(SC-17 R1·R3, BR-23).
- [x] B가 stop → A가 같은 Access Token으로 `GET /schedules`·`GET /categories`·`GET /schedules/<가족 모임 ID>` 호출 → B의 일정·카테고리 없음, 상세는 404(SC-18 R1·R2). A가 C 공유를 unsubscribe → 같은 결과(SC-18 R3).

### BE-10 권한 API 자동 테스트 (T-03, 출시 판정 필수)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-12 ①, FR-13 ②, FR-42 ②, FR-43 / BR-06, BR-08a, BR-08b, BR-19, BR-20a, BR-20b, BR-22b / NFR-07, NFR-16 / SC-05 E3, SC-07 E2, SC-08 E1, SC-17 E1·E2, SC-18 E1 / T-01 ②, T-03, T-05, T-08 / R-05 / PRD 8장 출시 판정 |
| 선행 | BE-03, BE-08, BE-09 |
| 예상 소요 | 1.5h |
| 산출물 | `backend/test/api/authorization.test.ts` |

**수행 작업**
- 테스트마다 A·B를 새로 가입시키고 API로만 데이터를 만든다(T-05).
- T-03 목록을 그대로 테스트로 옮긴다: B의 일정·카테고리·공유 요청 ID로 A가 조회·수정·삭제·완료 → 404 / 공유 일정 수정·삭제·완료·기간 변경 → 403 / 공유 중지·구독 해지 직후 같은 Access Token으로 조회 → 404 / B의 카테고리 ID로 A가 일정 등록 → 404 / 토큰 없이 보호 API → 401.

**완료 조건**
- [x] 위 5개 범주를 덮는 테스트가 모두 통과하고, 이름이 `NFR-07`·`BR-xx` ID로 시작한다(N-08).
- [x] 각 거부 케이스에서 B의 데이터가 바뀌지 않았음을 B의 토큰으로 다시 조회해 확인한다.
- [x] `npm run check`가 통과한다(BE-03·BE-04·BE-05 테스트 포함 전체).

### 4.2 P1

### BE-11 목록·캘린더 공유자 필터와 기간 조회 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-24, FR-25, FR-34 / BR-24, BR-25, BR-46, BR-47 / SC-10, SC-12 R2~R4 |
| 선행 | BE-10 (백엔드 P0 완료) |
| 예상 소요 | 1.5h |
| 산출물 | `backend/src/domain/schedule-filter.ts`, `schedule.schema.ts`·`schedule.service.ts` 수정 |

**수행 작업**
- `sharerId` 파라미터(반복, 본인 ID = '나', BR-25)를 목록·회차 조회 필터에 추가한다.
- `GET /schedules`에 `from`·`to`를 추가한다. 일반 일정은 기간 겹침, 반복 일정은 `hasOccurrenceIn`으로 1행 포함(BR-47).

**완료 조건**
- [x] 시드에서 `sharerId=<B>`만 → B의 일정만, `sharerId=<A>`만 → 내 일정만(SC-10 R2, SC-12 R3).
- [x] `from=2027-02-01&to=2027-02-28` → "월말 정산" 없음, `2027-03-01~2027-03-31` → "월말 정산" 1행(SC-10 R3·R4).
- [x] 2027-02-27~2027-03-02 일정이 두 기간 조회 모두에 포함된다(SC-10 R5).
- [x] 같은 필터 조합을 `/schedules`와 `/occurrences`에 주면 같은 일정 ID 집합이 나온다(SC-12 R4).

### BE-12 공유 요청 취소와 재요청 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-44 / BR-17, BR-41 / SC-19 / UC-14 |
| 선행 | BE-10 (백엔드 P0 완료) |
| 예상 소요 | 0.5h |
| 산출물 | `share-request.routes.ts`·`controller.ts`·`service.ts`에 `POST /:id/cancel` 추가 |

**수행 작업**
- 구독자가 REQUESTED 요청을 CANCELED로 바꾼다(`decided_at` 기록). 종료 상태 이후 같은 상대에게 새 요청은 BE-09 로직 그대로 허용된다.

**완료 조건**
- [x] REQUESTED 요청을 구독자가 cancel → 200 CANCELED, 공유자의 목록에서 '요청됨'으로 보이지 않는다(SC-19 R1).
- [x] 공유자가 cancel 호출 → 404, APPROVED·REJECTED 요청 cancel → 409(SC-19 R3).
- [x] CANCELED·STOPPED 상대에게 새 요청 → 201 REQUESTED(SC-19 R2).

### BE-13 Refresh Token 재사용 감지와 로그인 실패 제한 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-01 / NFR-08(로그인 제한), NFR-14(재사용 감지) / SC-02 A3·E1 / S-14, T-04 / AA-01 |
| 선행 | BE-10 (백엔드 P0 완료) |
| 예상 소요 | 1.5h |
| 산출물 | `auth.service.ts`, `refresh-token.repository.ts` 수정, 로그인 제한 미들웨어(`backend/src/http/`), `backend/test/api/auth.test.ts` 케이스 추가 |

**수행 작업**
- 재발급 시 토큰 해시로 찾은 행이 이미 폐기되어 있으면 그 사용자의 유효 토큰을 전부 폐기하고 401(ERD 3.6).
- 로그인 실패를 아이디+IP 기준 메모리 카운터로 세어 1분 5회 초과 시 429 `AUTH_TOO_MANY_ATTEMPTS`(S-14, 단일 서버 전제 주석 포함).

**완료 조건**
- [x] (테스트) 같은 사용자가 두 번 로그인해 토큰 T1·T2를 받고, T1 재발급 후 이전 T1을 다시 쓰면 401이고 이어서 T2 재발급도 401이다(SC-02 A3).
- [x] (테스트) 1분 안에 6번째 실패 로그인 → 429, 올바른 비밀번호도 제한 시간 동안 429(SC-02 E1).
- [x] BE-03 테스트가 계속 통과한다(정상 rotation이 재사용으로 오판되지 않음).

### 4.3 P2

### BE-14 회원 탈퇴 API (P2)

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 관련 | FR-03 / BR-44, BR-45 / NFR-16 / SC-03 / UC-13 / L-09 / ERD 7장 / PQ-02, EQ-02, EQ-09 |
| 선행 | BE-10 (백엔드 P0 완료) |
| 예상 소요 | 2.0h |
| 산출물 | `backend/src/modules/account/account.{routes,controller,service}.ts` (L-09의 최상위 `account` 모듈) |

**수행 작업**
- `DELETE /api/v1/account`(PA-11): ERD 7장 순서를 한 트랜잭션으로 처리(관련 공유 종료 → 공유 카테고리 행 삭제 → 일정·카테고리 삭제 → Refresh Token 삭제 → `users`에 탈퇴 표시). 종료 상태 공유 요청과 메시지는 남긴다(EQ-09).
- 응답 시 Refresh Token 쿠키를 지운다.

**완료 조건**
- [x] 탈퇴 → 204, B의 schedules·categories·refresh_tokens 행이 0건이고 `users.withdrawn_at`이 채워지며 `password_hash`·`display_name`이 NULL이다(SC-03 R1).
- [x] A의 `GET /schedules`·`/categories`에서 B의 데이터가 사라지고, A·C와의 공유 요청이 종료 상태(STOPPED/UNSUBSCRIBED/REJECTED/CANCELED)다(SC-03 R2).
- [x] B의 이전 Refresh Token 재발급 → 401, `userb` 로그인 → 401(SC-03 R3).
- [x] A가 `userb`에게 공유 요청 → 404 `USER_NOT_FOUND`, 같은 아이디로 재가입 → 409(SC-03 R4, EQ-02).

### BE-15 승인 후 공유 카테고리 변경 API (P2, 백엔드 마지막 Task)

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 관련 | FR-45 / BR-18a, BR-23, BR-42 / SC-20 / UC-15 |
| 선행 | BE-10 (백엔드 P0 완료). 단위 경계 규칙상 BE-11~BE-14 완료 후 착수하는 백엔드 마지막 Task |
| 예상 소요 | 1.0h |
| 산출물 | `share-request.{routes,controller,service,repository,schema}.ts` 수정 (`PATCH /api/v1/share-requests/:id`) |

**수행 작업**
- 공유자가 APPROVED 공유의 `sharedCategoryIds`를 통째로 바꾼다(PA-11). 1개 이상, 공유자 본인 카테고리만, 한 트랜잭션.

**완료 조건**
- [x] '가족' 공유에 '업무'를 더함 → 200, A의 다음 조회에 "출장"이 보인다(SC-20 R1).
- [x] '가족'을 뺌 → 200, A의 다음 조회에 "가족 모임"이 없다(SC-20 R2).
- [x] 빈 목록 → 400, 공유 카테고리 그대로(SC-20 E1·R3). 구독자가 호출 → 404, APPROVED가 아닌 요청 → 409.
- [x] 백엔드 전체 `npm run check`가 통과한다(프론트엔드 착수 조건).

---

## 5. 프론트엔드 Task (FE-01 ~ FE-17)

공통: 각 FE Task의 화면 점검은 폭 360px(모바일)과 1024px(데스크톱)에서 하고, FE-10에서 768px을 포함해 다시 점검한다(T-06). 프론트엔드 자동 테스트는 작성하지 않는다(T-01). `npm run check`(lint + format + `tsc --noEmit`)는 매 Task 통과해야 한다.

### 5.1 P0

### FE-01 프론트엔드 골격, API 클라이언트, 인증 상태, 공통 레이아웃, 캘린더 라이브러리 확인

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-01 ②④, FR-31(우선순위 확정) / NFR-01, NFR-09, NFR-15 / SC-01 E3·R4, SC-02 R1·R2·R5 / WF-00, WF-13 / L-11~L-16 / D-3 / AA-01, AA-02 / R-06, R-09 / AQ-02 |
| 선행 | BE-15 (백엔드 마지막 Task, BE-01~BE-15 전부 완료) |
| 예상 소요 | 2.5h |
| 산출물 | `frontend/package.json`, `vite.config.ts`, `index.html`, `.env.example`, `src/main.tsx`, `src/App.tsx`, `src/api/client.ts`, `src/api/types.ts`, `src/api/auth.ts`, `src/features/auth/`, `src/components/`(Layout, ConfirmDialog, Toast, ErrorState), `src/lib/`(datetime.ts, labels.ts), `src/styles/`, `src/features/calendar/CalendarView.tsx`(확인용 초안) |

**수행 작업**
- Vite + React 19 + TypeScript + react-router. 로컬 개발은 Vite 프록시로 `/api`를 백엔드에 넘긴다(PA-10).
- `api/client.ts`(유일한 fetch 지점, L-13): Bearer, `X-Timezone`(브라우저 타임존), `credentials: 'include'`, 401이면 재발급 1회 후 원요청 재시도. 동시에 여러 401이 와도 재발급은 하나로 합친다(AA-01). 재발급 실패 시 메모리 토큰을 지우고 로그인 화면으로 보내며 "다시 로그인해 주세요"를 띄운다.
- `features/auth`: AuthProvider(Access Token·사용자 정보는 메모리, L-16), 앱 시작 시 재발급으로 로그인 복원(AA-02), 보호 라우트.
- `components/Layout`(WF-00): 데스크톱 상단 메뉴, 모바일 하단 탭바, 받은 요청 배지 자리. ConfirmDialog·Toast·ErrorState(WF-13). `lib/labels.ts`(N-04 한국어 라벨), `lib/datetime.ts`(Intl 표시), 브레이크포인트 768/1024.
- 캘린더 라이브러리 호환성 확인(R-06, 30분 이내): React 19 설치 오류 없음, 월뷰 렌더, 주/일뷰 기본 제공 여부, 드래그 지원, 360px 표시. 결과로 FR-31을 P0로 당길지 정하고 README에 기록한다. 안 되면 월뷰 직접 그리드로 간다(FE-07 범위 증가, 9.3 위험 참고).

**완료 조건**
- [x] 비로그인 상태로 `/list` 접근 → 로그인 화면으로 이동(SC-01 E3·R4 화면 부분).
- [x] 로그인 후 새로고침해도 로그인 화면을 거치지 않는다(AA-02).
- [x] 로그인 후 localStorage·sessionStorage에 토큰이 없고, Refresh Token 쿠키는 HttpOnly다(SC-02 R1).
- [x] Access Token 만료 후(15분 경과) 목록 조회 → 로그인 화면 없이 표시되고, Network 탭에 재발급 요청이 1회만 보인다(SC-02 R2, AA-01). 두 요청을 동시에 보내도 재발급은 1회다.
- [x] Refresh Token 쿠키를 지우고 보호 화면을 열면 로그인 화면과 "다시 로그인해 주세요"가 보인다(SC-02 R5).
- [x] 캘린더 라이브러리 결정과 FR-31 우선순위가 README에 기록되어 있고, 라이브러리 import는 `CalendarView.tsx`에만 있다(L-15, 검색으로 확인).
- [x] 360px에서 레이아웃이 하단 탭바로, 1024px에서 상단 메뉴로 바뀌고 가로 스크롤이 없다(NFR-01).

### FE-02 로그인·회원가입·계정 화면

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-01 / BR-48 / SC-01, SC-02 / WF-01, WF-02, WF-12 |
| 선행 | FE-01 |
| 예상 소요 | 1.5h |
| 산출물 | `src/pages/LoginPage.tsx`, `SignupPage.tsx`, `AccountPage.tsx`, `src/features/auth/` 폼 컴포넌트 |

**수행 작업**
- WF-01: 아이디·비밀번호, 오류 시 구분하지 않는 문구, 로딩 중 버튼 비활성.
- WF-02: 형식 안내, 비밀번호 확인, 필드별 인라인 오류(서버 에러 코드 매핑), 입력값 유지. 가입 성공 시 캘린더로 이동(FR-01 ⑥).
- WF-12와 사용자 메뉴: 표시 이름·아이디, 로그아웃(확인 없이 즉시 → 로그인 화면).

**완료 조건**
- [x] SC-01 주요 흐름: 가입 후 로그인 화면 없이 캘린더가 보이고 보호 API가 401 없이 성공한다(SC-01 R5).
- [x] SC-01 E1·E2: 중복 아이디, 아이디 형식, 비밀번호 7자, 비밀번호 확인 불일치, 표시 이름 ''·21자가 각각 인라인 오류로 보이고 입력값이 남는다.
- [x] SC-02 E1: 틀린 비밀번호와 없는 아이디가 같은 문구로 안내된다.
- [x] SC-02 R4: 로그아웃 후 로그인 화면이 보이고, 뒤로 가기로 보호 화면에 들어가지 못한다.
- [x] 360px에서 로그인·가입 카드가 폭 100%, 가로 스크롤 없음.

### FE-03 카테고리 관리 화면

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-02 / BR-03, BR-04, BR-35 / SC-04, SC-01 R1·R2 / WF-08, WF-13 |
| 선행 | FE-02 |
| 예상 소요 | 1.5h |
| 산출물 | `src/pages/CategoryPage.tsx`, `src/features/categories/`(useCategories, CategoryEditor, index.ts), `src/api/categories.ts` |

**수행 작업**
- 내 카테고리 목록(첫 글자 아이콘, 이름, 일정 건수), 추가(0/20 카운터), 인라인 이름 변경, 삭제 확인 대화상자. 공유 중인 카테고리 삭제 시 BR-35 추가 경고. '기본' 행은 잠금 라벨만, 버튼 없음. 모바일은 `⋯` 메뉴.

**완료 조건**
- [x] SC-01 R1·R2: 새 가입자의 카테고리 화면에 '기본' 1개만 있고 이름 변경·삭제 버튼이 없다.
- [x] SC-04 R1: '운동' 추가 → '헬스'로 변경 후 목록에 '헬스'만 보인다.
- [x] SC-04 E1·E2·R4: 빈 이름·21자·'업무' 중복이 인라인 오류로 보이고 목록이 바뀌지 않는다.
- [x] SC-04 R2·A1: 시드의 B로 '가족' 삭제 시 공유 경고가 보이고, 삭제 후 '기본'의 일정 건수가 늘어난다.
- [x] 360px에서 `⋯` 메뉴로 이름 변경·삭제가 되고 가로 스크롤이 없다.

### FE-04 일정 등록/수정 폼

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-10, FR-11, FR-12 / BR-05, BR-07b, BR-14a, BR-36, BR-38, BR-39 / SC-05, SC-06 1~2단계, SC-07 1단계, SC-21 R4 / WF-06, WF-13 / R-07 |
| 선행 | FE-03 |
| 예상 소요 | 2.0h |
| 산출물 | `src/pages/ScheduleFormPage.tsx`, `src/features/schedules/ScheduleForm.tsx`, `src/api/schedules.ts` |

**수행 작업**
- WF-06 요소 전부: 제목(0/100), 시작·종료 일자와 시간, 종일 체크, 카테고리(내 카테고리만, 기본값 '기본'), 반복(없음/매년/매월/매주/매일), 종료 조건(무기한/종료일), 메모.
- 데스크톱 모달·모바일 전체 화면. 쿼리 파라미터로 날짜 미리 채움(SC-11 R5). 수정 + 반복 일정이면 "모든 회차에 적용" 배너, "이 회차만" 옵션 없음.
- 서버 400 에러를 필드 인라인 오류로 표시하고 입력값 유지. 변경 후 이탈 시 확인 대화상자. 저장 후 시작한 화면으로 복귀.

**완료 조건**
- [x] SC-05 1·2단계: "주간 회의"(업무, 시간 지정)와 "연차"(시간 비움, 카테고리 미지정)가 저장되고 상세에 각각 '업무', '기본'·"종일"로 보인다(SC-05 R1·R2).
- [x] SC-05 E1·E2·R3: 빈 제목·101자, 종료 < 시작이 인라인 오류로 보이고 입력값이 남으며 일정이 생기지 않는다.
- [x] SC-06 1·2단계: "월말 정산"(매월, 종료일)과 "운동"(매주, 무기한)이 저장된다. 반복 종료일 < 시작일은 오류(SC-06 E1).
- [x] SC-07 1단계: 반복 일정 수정 폼에 전체 적용 배너가 있고 "이 회차만" 선택지가 없다(SC-07 E1).
- [x] SC-21 R4: 360px에서 모든 입력 항목이 가로 스크롤 없이 보이고 저장 버튼이 하단에 고정된다.

### FE-05 일정 상세 (내 일정 / 공유 일정)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-12, FR-13, FR-42 / BR-14a, BR-20a, BR-20b, BR-43 / SC-07 R2·R3, SC-08, SC-17 R2, SC-11 R4 / WF-07, WF-13 |
| 선행 | FE-04 |
| 예상 소요 | 1.5h |
| 산출물 | `src/pages/ScheduleDetailPage.tsx`, `src/features/schedules/ProgressBadge.tsx` |

**수행 작업**
- 공통: 제목, 기간(종일 표시), 카테고리명, 진행 상태 배지(글자 포함), 메모, 반복 요약.
- 내 일정(`isMine`): 아이콘, 완료 처리/해제, 수정(→ FE-04), 삭제(확인 대화상자, 반복이면 전체 회차 문구).
- 공유 일정: 공유자 칩 + 색, "읽기 전용", 버튼 없음. 상세 GET이 404·403이면 "볼 수 없는 일정입니다".

**완료 조건**
- [x] SC-08 R1·R2: 시드의 Z에서 완료 처리 → 새로고침 없이 '완료', 완료 해제 → '지연'.
- [x] SC-07 R2·R3: "주간 회의" 삭제 후 목록에 없고, 반복 일정 삭제 시 확인 문구에 "모든 회차"가 있다.
- [x] SC-17 R2·SC-08 R3: usera로 "가족 모임" 상세에 제목·기간·메모·카테고리명 '가족'·공유자 '비'가 보이고 수정·삭제·완료 버튼이 없다.
- [x] B의 "출장" ID로 상세 URL을 직접 열면 "볼 수 없는 일정입니다"가 보인다(WF-13, SC-17 E2 화면 부분).

### FE-06 일정 목록 (진행 상태·카테고리 필터, 정렬)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-13, FR-20, FR-21, FR-22, FR-23, FR-42 / BR-12, BR-24, BR-26, BR-27, BR-46 / NFR-02 / SC-09, SC-17 R1, SC-22 R1·R2 / WF-03 |
| 선행 | FE-05 |
| 예상 소요 | 2.5h |
| 산출물 | `src/pages/ScheduleListPage.tsx`, `src/features/schedules/`(useSchedules, ScheduleFilterPanel, index.ts), `src/lib/sharerColor.ts`(BR-28, 목록·캘린더 공용) |

**수행 작업**
- 필터 선택을 API 쿼리 파라미터로 그대로 보낸다(계산은 서버, L-14). 상태 4개, 카테고리(내 것 + 공유받은 것, 공유자 이름 병기), 정렬 기준 + 오름/내림.
- 행: 완료 토글(내 일정만, 실패 시 원상 복구 + 토스트), 아이콘 또는 공유자 칩·색, 제목(말줄임), 기간, 카테고리명, 상태 배지, 반복 `↻`. 행 클릭 → 상세.
- 빈 상태 두 가지, 로딩 스켈레톤, 오류 + 다시 시도. 모바일은 접이식 필터(진입 시 접힘, 선택 유지, 선택 건수 표시).

**완료 조건**
- [x] SC-09 R1: 시드의 usera 목록이 시작 일시 오름차순이고 X·Y·Z·W 배지가 시작 전·진행 중·지연·완료, 반복 일정은 1행이다.
- [x] SC-09 R2: 카테고리 필터에 기본·업무·가족(비)·식사(씨)가 있고 B의 '업무'는 없다.
- [x] SC-09 R3·R4: '시작 전'+'지연' → X·Z가 포함되고 진행 중·완료 일정이 없다. '업무'를 더하면 X만 남는다.
- [x] SC-09 R5: '종료 일시 내림차순'으로 순서가 바뀐다.
- [x] SC-17 R1(목록): "가족 모임"이 공유자 칩과 함께 보이고 완료 토글 칸이 비어 있으며 "출장"은 없다.
- [x] SC-22 R1·R2: 360px에서 필터 패널이 접힌 채 시작하고, '진행 중' 체크 후 접었다 펴도 선택이 유지되며 결과가 1024px과 같다.

### FE-07 캘린더 월뷰 (데스크톱)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-30, FR-32, FR-33, FR-42 / BR-13, BR-21, BR-28 / SC-11, SC-06 R2·R3, SC-07 R1, SC-17 R1 / WF-04 / L-14, L-15 / R-06, R-07 / AA-03 |
| 선행 | FE-05 |
| 예상 소요 | 2.5h |
| 산출물 | `src/pages/CalendarPage.tsx`, `src/features/calendar/`(CalendarView.tsx, useOccurrences.ts, index.ts), `src/api/occurrences.ts` |

**수행 작업**
- 보이는 6주(최대 42일)를 `/occurrences`로 조회하고 받은 회차를 그대로 그린다(L-14).
- 내 일정: 카테고리 첫 글자 아이콘 + 내 색. 공유 일정: `sharerColor`로 공유자별 색 + 공유자 이름, 아이콘 없음. 색 범례 줄. 칸이 넘치면 `+N건`.
- 이전/다음/오늘 이동, 일정 클릭 → 상세(FE-05), 빈 날짜 클릭 → 날짜가 채워진 등록 폼(FE-04). 로딩·빈 월·오류 상태. 드래그는 끈다(P1).

**완료 조건**
- [x] SC-11 R1·R2: 내 일정에 '업' 같은 첫 글자 아이콘이 붙고, B·C의 일정은 내 색과 다르며 서로 다른 색이고 공유자 이름이 보인다.
- [x] SC-11 R3: 다음 달 → 이전 달 이동 시 2027년 1월 → 2026년 12월로 바뀐다.
- [x] SC-11 R4·R5: X 클릭 → 수정 가능한 상세, "가족 모임" 클릭 → 버튼 없는 상세, 빈 날짜 2026-12-24 클릭 → 시작·종료일이 2026-12-24인 등록 폼.
- [x] SC-06 R2·R3: 2027년 1~7월을 넘기며 "월말 정산"이 1/31·3/31·5/31에만 있고, "운동"은 매주 같은 요일 07:00에 있다.
- [x] SC-07 R1: "운동" 시간을 07:30으로 바꾼 뒤 지난달·다음 달 회차도 07:30이다.

### FE-08 캘린더 월뷰 (모바일 축약과 날짜 탭 목록)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-30, FR-33, FR-10, FR-12 / NFR-01, NFR-02 / SC-21 / WF-04 모바일 |
| 선행 | FE-07 |
| 예상 소요 | 1.5h |
| 산출물 | `src/features/calendar/`(DayScheduleSheet 등), `src/styles/` 수정 |

**수행 작업**
- 768px 미만에서 날짜 칸을 점(내 일정 원, 공유자별 마름모·색)과 `+N`으로 축약한다.
- 날짜 탭 → 그날 일정 목록(데스크톱 `+N건`과 같은 컴포넌트), `+ 이 날짜에 등록`. 모바일은 드래그 없음.

**완료 조건**
- [x] SC-21 R1: 360px에서 날짜 칸이 제목 대신 점·건수로 보이고 가로 스크롤이 없다.
- [x] SC-21 R2: 일정이 3건인 날짜를 탭하면 3건 목록이 보이고 B 일정은 다른 색과 공유자 이름으로 구분된다.
- [x] SC-21 R3: 목록에서 X → 상세 → 수정 폼으로 기간을 이틀 뒤로 바꾸면 새 날짜 칸에 표시되고 원래 날짜 건수가 1 줄어든다.
- [x] SC-21 A1: 일정을 길게 눌러 끌어도 기간이 바뀌지 않는다.

### FE-09 공유 화면 (요청 작성, 받은 요청 승인·거절, 공유 중지, 구독 해지, 배지)

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | FR-40, FR-41, FR-43 / BR-15b, BR-16, BR-17, BR-18b, BR-23, BR-44 / SC-15, SC-16, SC-18 R3·R4, SC-22 R3·R4 / WF-00(배지), WF-09, WF-10, WF-11, WF-13 / PA-09 |
| 선행 | FE-02 |
| 예상 소요 | 3.0h |
| 산출물 | `src/pages/SharingPage.tsx`, `src/features/sharing/`(useShareRequests, ShareRequestForm, ApproveDialog, index.ts), `src/api/shareRequests.ts`, `Layout` 배지 연결 |

**수행 작업**
- 한 페이지 4구역(보낸 요청 / 받은 요청 / 공유 중 / 구독 중). `GET /share-requests` 결과를 역할·상태로 나눠 보여 준다(PA-09). 데스크톱 2×2, 모바일 아코디언(받은 요청이 있으면 펼침).
- WF-10: 아이디 + 메시지(코드 포인트 기준 0/200 카운터, 200자에서 입력 차단), 서버 에러 코드별 인라인 오류.
- WF-11: 내 카테고리 체크박스('기본' 포함), 미선택 오류, BR-23 안내 문구. 거절·공유 중지·구독 해지는 확인 대화상자.
- 받은 요청 건수 배지를 화면 진입·이동 시 갱신한다(WF-00).

**완료 조건**
- [x] SC-15 R1·R2: 새 사용자 A가 B에게 요청하면 '보낸 요청'에 '요청됨' 1건. 본인 아이디, `userB`, 빈·공백만 메시지, 같은 상대 재요청이 인라인 오류로 보이고 요청이 생기지 않는다.
- [x] SC-15 E3: 200자에서 더 입력되지 않고, 201자를 붙여넣으면 "200자 이내로 줄여 주세요".
- [x] SC-16 R1: B와 C가 요청한 사용자의 배지에 2가 보이고, 승인·거절 후 배지가 사라진다.
- [x] SC-16 R2·R3·R4: '가족'만 승인 → B의 '공유 중'과 A의 '구독 중'에 '가족' 칩. 거절 → C의 '보낸 요청'에 '거절됨'. 카테고리 미선택 승인 → 오류, 요청은 '요청됨' 그대로.
- [x] SC-18 R3·R4: 구독 해지·공유 중지 후 두 사람의 해당 구역에서 사라지고, 확인 문구에 "새 요청 필요"가 있다.
- [x] SC-22 R3·R4: 360px에서 4구역과 승인 동작이 가로 스크롤 없이 동작하고 결과가 SC-16 R2와 같다.

### FE-10 P0 통합 수동 점검과 출시 판정

| 항목 | 내용 |
|---|---|
| 우선순위 | P0 |
| 관련 | P0 FR 전체 / NFR-01, NFR-02, NFR-07, NFR-10 / SC-01, SC-02, SC-04~SC-09, SC-11, SC-15~SC-18, SC-21, SC-22 / T-03, T-06 / PRD 8장 출시 판정 |
| 선행 | FE-06, FE-08, FE-09 |
| 예상 소요 | 2.0h (발견 결함 수정 포함) |
| 산출물 | `README.md`의 로컬 실행 방법과 SC 점검 결과표(SC ID × 폭 360/768/1024 × 통과 여부) |

**수행 작업**
- `npm run db:reset` 상태에서 P0 SC를 폭 360/768/1024px로 점검하고 결과를 README 표에 적는다. 발견한 결함은 해당 Task 범위에서 고친다(domain·권한 결함이면 재현 테스트부터, T-08).
- 화면 간 연결 점검: SC-17 R1(목록·캘린더 둘 다), SC-18 R1(목록·캘린더·필터에서 B 사라짐), SC-04 R3(공유 카테고리 2개 중 하나 삭제 시 나머지 공유 유지 + 삭제분 미노출).
- 사용 가능한 브라우저(Chrome, Edge 최신)에서 점검하고, Safari(iOS)·Samsung Internet은 실기기가 있으면 점검, 없으면 "미점검"으로 기록한다(NFR-10).

**완료 조건**
- [x] 위 P0 SC 전체의 기대 결과(Rn)가 360/768/1024px 각각에서 통과로 기록되어 있다.
- [x] 백엔드 `npm run check`(T-02·T-03·T-04 테스트 포함)와 프론트엔드 `npm run check`가 모두 통과한다.
- [x] 모든 P0 화면에서 360px 가로 스크롤이 없다(NFR-01).
- [x] NFR-10 대상 브라우저별 점검 결과(통과/미점검)가 기록되어 있다.
- [x] 출시 판정: P0 FR 17개 인수 조건 통과 + BE-10 권한 테스트 통과(PRD 8장).

### 5.2 P1

### FE-11 목록 공유자 필터와 기간 조회 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-24, FR-25 / BR-24, BR-25, BR-47 / SC-10 / WF-03 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 1.5h |
| 산출물 | `src/features/schedules/ScheduleFilterPanel.tsx` 수정 |

**수행 작업**
- 공유자 체크박스('나' 포함, 기본 전체 선택)와 기간(시작~종료일) 입력을 필터 패널에 추가하고 API 파라미터로 보낸다.

**완료 조건**
- [x] SC-10 R1·R2: 공유자 필터에 나·비·씨가 있고, '나'를 끄고 '비'만 켜면 B의 일정만 보인다.
- [x] SC-10 R3·R4·R5: 2027년 2월 기간에는 "월말 정산"이 없고 3월에는 1행이며, 경계에 걸친 일정은 두 기간 모두에 나온다.
- [x] 360px 접이식 패널에서도 두 필터가 동작하고 가로 스크롤이 없다.

### FE-12 캘린더 주뷰·일뷰와 체크박스 필터 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 (FE-01에서 라이브러리가 주/일뷰를 기본 제공하면 주/일뷰 부분은 P0로 당김) |
| 관련 | FR-31, FR-34 / BR-24, BR-25, BR-46 / SC-12 / WF-04(필터 패널), WF-05 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 2.5h |
| 산출물 | `src/features/calendar/CalendarView.tsx`, `CalendarPage.tsx` 수정, 캘린더 필터 패널(목록 필터 컴포넌트 재사용) |

**수행 작업**
- 월/주/일 전환(기준 날짜 유지), 시간대 배치, 종일 줄. 모바일은 일뷰 중심.
- 카테고리·공유자 체크박스를 목록과 같은 컴포넌트·파라미터로 `/occurrences`에 보낸다.

**완료 조건**
- [x] SC-12 R1: 2026-12-10 기준으로 주뷰는 그 주, 일뷰는 그날을 보여 주고 일정이 시간대 위치에 있다.
- [x] SC-12 R2·R3: B와 '업무'를 끄면 해당 일정이 사라지고, '나'를 끄면 내 일정이 모두 사라진다.
- [x] SC-12 R4: 같은 체크 조합을 목록에 주면 같은 일정 집합이다.

### FE-13 드래그 앤 드롭 기간 변경 (단일 일정, P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-35, FR-36(P1 단계 차단) / BR-09a, BR-09b, BR-20a / SC-13 / WF-04, WF-05 / D-6 / AA-04, AA-05 / NFR-02 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 2.0h |
| 산출물 | `src/features/calendar/CalendarView.tsx` 수정 |

**수행 작업**
- 데스크톱에서 내 단일 일정만 끌 수 있게 하고, 이동량으로 길이를 유지한 새 기간을 만들어 `PATCH /schedules/:id`로 보낸다(AA-04). 공유 일정은 끌 수 없고, 반복 일정은 끌면 "수정 폼에서 변경해 주세요" 안내. 실패 시 원위치 + 토스트(AA-05).

**완료 조건**
- [x] SC-13 R1·R2: Z를 12-11로 끌면 12-11~12-15가 되고 상태가 '지연'→'시작 전'으로 바뀐다.
- [ ] SC-13 E1·E2·R3: 공유 일정은 끌리지 않고, 반복 일정은 이동되지 않고 안내가 뜨며 기간이 바뀌지 않는다.
- [x] 서버가 403을 반환하도록 만든 경우(공유 직후 중지된 일정 등) 일정이 원위치로 돌아가고 토스트가 보인다.

### FE-14 요청 취소·다시 요청, 로그인 제한 안내 (P1)

| 항목 | 내용 |
|---|---|
| 우선순위 | P1 |
| 관련 | FR-44, FR-01(NFR-08 안내) / BR-17, BR-41 / SC-19, SC-02 E1 / WF-01, WF-09, WF-13 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 1.0h |
| 산출물 | `src/features/sharing/` 수정, `src/pages/LoginPage.tsx` 수정 |

**수행 작업**
- 보낸 요청의 '요청됨' 행에 요청 취소(확인 대화상자), 거절됨·취소됨 행에 다시 요청(아이디가 채워진 WF-10). 로그인 429 응답 시 일시 제한 안내.

**완료 조건**
- [x] SC-19 R1·R2: 취소 후 상대의 받은 요청에 없고 내 쪽은 '취소됨', 다시 요청하면 '요청됨'이 생긴다.
- [x] SC-19 R3: '승인됨'(구독 중)·'거절됨' 항목에 취소 버튼이 없다.
- [x] 6번째 실패 로그인에서 일시 제한 안내가 보인다(SC-02 E1).

### 5.3 P2

### FE-15 회원 탈퇴 화면 (P2)

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 관련 | FR-03 / BR-45 / SC-03 / WF-12, WF-13 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 1.0h |
| 산출물 | `src/pages/AccountPage.tsx` 수정, `src/api/auth.ts`(탈퇴 호출) |

**수행 작업**
- 계정 화면 하단 위험 영역에 회원 탈퇴. 확인 대화상자에서 로그인 아이디를 다시 입력해야 실행되고, 완료 후 메모리 토큰을 지우고 로그인 화면으로 이동.

**완료 조건**
- [x] 아이디를 틀리게 입력하면 탈퇴 버튼이 비활성이다.
- [x] SC-03 R1~R4: B 탈퇴 후 A·C 화면에서 B의 일정과 공유가 사라지고, B로 로그인할 수 없으며, A가 `userb`에게 요청하면 오류가 보인다.

### FE-16 반복 일정 드래그로 전체 이동 (P2)

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 관련 | FR-36 / BR-14b, BR-40 / SC-14 / WF-04 / AA-04 |
| 선행 | FE-10 (프론트엔드 P0 완료), FE-13 |
| 예상 소요 | 2.0h |
| 산출물 | `src/features/calendar/CalendarView.tsx` 수정 |

**수행 작업**
- FE-13의 반복 일정 차단을 풀고, 끈 회차의 이동량만큼 시작·종료 일시와 반복 종료일을 함께 옮겨 `PATCH`로 보낸다. 회차 재계산은 서버 응답(재조회)으로만 한다(L-14).

**완료 조건**
- [x] SC-14 R1: "월말 정산"의 3/31 회차를 3/30으로 끌면 시작일 2027-01-30, 반복 종료일 2027-06-29가 된다.
- [x] SC-14 R2·R3: 회차가 1/30·3/30·4/30·5/30에 표시되고 2월은 없으며, 목록에는 여전히 1행이다.

### FE-17 승인 후 공유 카테고리 변경 화면 (P2)

| 항목 | 내용 |
|---|---|
| 우선순위 | P2 |
| 관련 | FR-45 / BR-23, BR-42 / SC-20 / WF-09, WF-11 |
| 선행 | FE-10 (프론트엔드 P0 완료) |
| 예상 소요 | 1.0h |
| 산출물 | `src/features/sharing/` 수정(ApproveDialog의 카테고리 선택 재사용) |

**수행 작업**
- '공유 중' 항목의 카테고리 변경 버튼 → 현재 공유 카테고리가 체크된 선택 목록 → 저장.

**완료 조건**
- [x] SC-20 R1·R2: '업무'를 추가하면 A의 다음 조회에 "출장"이 보이고, '가족'을 빼면 "가족 모임"이 사라진다.
- [x] SC-20 E1·R3: 마지막 카테고리까지 빼면 오류가 보이고 공유 카테고리가 그대로다.

---

## 6. 전체 의존 관계

실선은 선행 관계, 점선은 "단위 경계 규칙상 먼저 끝나야 함"을 뜻한다. P1·P2 Task는 라벨에 표시했다.

```mermaid
flowchart TB
    subgraph DBU["데이터베이스"]
        DB01["DB-01 스키마 실행 검증"] --> DB02["DB-02 마이그레이션"] --> DB03["DB-03 시드"]
    end

    subgraph BEU["백엔드"]
        BE01["BE-01 골격·공통 HTTP"]
        BE02["BE-02 인증 API"]
        BE03["BE-03 토큰 테스트"]
        BE04["BE-04 기간·진행 상태"]
        BE05["BE-05 반복 전개"]
        BE06["BE-06 카테고리 API"]
        BE07["BE-07 일정 CRUD"]
        BE08["BE-08 목록·회차 조회"]
        BE09["BE-09 공유 API"]
        BE10["BE-10 권한 테스트"]
        BE11["BE-11 공유자·기간 필터 (P1)"]
        BE12["BE-12 요청 취소 (P1)"]
        BE13["BE-13 재사용 감지·로그인 제한 (P1)"]
        BE14["BE-14 회원 탈퇴 (P2)"]
        BE15["BE-15 공유 카테고리 변경 (P2)"]

        BE01 --> BE02 --> BE03
        BE01 --> BE04 --> BE05
        BE02 --> BE06
        BE04 --> BE07
        BE06 --> BE07
        BE05 --> BE08
        BE07 --> BE08
        BE06 --> BE09
        BE03 --> BE10
        BE08 --> BE10
        BE09 --> BE10
        BE10 --> BE11
        BE10 --> BE12
        BE10 --> BE13
        BE10 --> BE14
        BE10 --> BE15
        BE11 -.-> BE15
        BE12 -.-> BE15
        BE13 -.-> BE15
        BE14 -.-> BE15
    end

    subgraph FEU["프론트엔드"]
        FE01["FE-01 골격·API 클라이언트·라이브러리 확인"]
        FE02["FE-02 로그인·가입·계정"]
        FE03["FE-03 카테고리"]
        FE04["FE-04 일정 폼"]
        FE05["FE-05 일정 상세"]
        FE06["FE-06 일정 목록"]
        FE07["FE-07 월뷰 데스크톱"]
        FE08["FE-08 월뷰 모바일"]
        FE09["FE-09 공유 화면"]
        FE10["FE-10 P0 통합 점검"]
        FE11["FE-11 공유자·기간 필터 (P1)"]
        FE12["FE-12 주·일뷰·체크박스 (P1)"]
        FE13["FE-13 드래그 (P1)"]
        FE14["FE-14 요청 취소 UI (P1)"]
        FE15["FE-15 회원 탈퇴 UI (P2)"]
        FE16["FE-16 반복 드래그 (P2)"]
        FE17["FE-17 공유 카테고리 변경 UI (P2)"]

        FE01 --> FE02 --> FE03 --> FE04 --> FE05
        FE05 --> FE06
        FE05 --> FE07 --> FE08
        FE02 --> FE09
        FE06 --> FE10
        FE08 --> FE10
        FE09 --> FE10
        FE10 --> FE11
        FE10 --> FE12
        FE10 --> FE13 --> FE16
        FE10 --> FE14
        FE10 --> FE15
        FE10 --> FE17
    end

    DB03 --> BE01
    BE15 --> FE01
```

## 7. FR → Task 추적표

| FR | 우선 | DB | 백엔드 | 프론트엔드 | 수동 점검 SC |
|---|---|---|---|---|---|
| FR-01 | P0 | DB-01, DB-02 | BE-01, BE-02, BE-03, BE-13(P1) | FE-01, FE-02, FE-14(P1) | SC-01, SC-02 |
| FR-02 | P0 | DB-01, DB-03 | BE-06 | FE-03 | SC-04 |
| FR-03 | P2 | DB-01 | BE-14 | FE-15 | SC-03 |
| FR-10 | P0 | DB-01, DB-02 | BE-04, BE-07 | FE-04, FE-08 | SC-05, SC-21 |
| FR-11 | P0 | DB-01 | BE-05, BE-07 | FE-04 | SC-06 |
| FR-12 | P0 | - | BE-07, BE-10 | FE-04, FE-05, FE-08 | SC-07, SC-21 |
| FR-13 | P0 | - | BE-04, BE-07, BE-10 | FE-05, FE-06 | SC-08 |
| FR-20 | P0 | DB-03 | BE-04, BE-08 | FE-06 | SC-09, SC-22 |
| FR-21 | P0 | - | BE-08 | FE-06 | SC-09, SC-22 |
| FR-22 | P0 | DB-03 | BE-06, BE-08 | FE-06 | SC-09, SC-22 |
| FR-23 | P0 | - | BE-08 | FE-06 | SC-09 |
| FR-24 | P1 | - | BE-11 | FE-11 | SC-10 |
| FR-25 | P1 | - | BE-05, BE-11 | FE-11 | SC-10 |
| FR-30 | P0 | - | BE-08 | FE-07, FE-08 | SC-11, SC-21 |
| FR-31 | P1 (FE-01 결과에 따라 P0) | - | BE-08 | FE-01(결정), FE-12 | SC-12 |
| FR-32 | P0 | - | BE-05, BE-08 | FE-07 | SC-06 |
| FR-33 | P0 | - | BE-08 | FE-06, FE-07, FE-08 | SC-11, SC-21 |
| FR-34 | P1 | - | BE-11 | FE-12 | SC-12 |
| FR-35 | P1 | - | BE-07(같은 PATCH, AA-04), BE-10(403) | FE-13 | SC-13 |
| FR-36 | P2 | - | BE-07(같은 PATCH) | FE-16 | SC-14 |
| FR-40 | P0 | DB-01 | BE-09 | FE-09 | SC-15 |
| FR-41 | P0 | DB-01 | BE-09 | FE-09 | SC-16, SC-22 |
| FR-42 | P0 | DB-03 | BE-07, BE-08, BE-09, BE-10 | FE-05, FE-06, FE-07 | SC-17 |
| FR-43 | P0 | - | BE-09, BE-10 | FE-09 | SC-18 |
| FR-44 | P1 | - | BE-12 | FE-14 | SC-19 |
| FR-45 | P2 | - | BE-15 | FE-17 | SC-20 |

- 누락 FR 없음(26개 모두 Task 1개 이상). P0 FR 17개는 모두 P0 Task로만 완성된다.
- 주요 NFR: NFR-01·02 → FE-01, FE-06, FE-08, FE-10 / NFR-03·04 → BE-05, BE-08 / NFR-05·06·13~16 → BE-02, BE-03, BE-13, FE-01 / NFR-07 → BE-07, BE-09, BE-10 / NFR-08 → BE-01, BE-02, BE-13 / NFR-09 → BE-01, BE-04, FE-01 / NFR-10 → FE-10. NFR-11(운영·백업)은 범위 밖.

---

## 8. 자동 테스트 범위 요약

| 영역 (T-01) | Task | 테스트 파일 |
|---|---|---|
| ① 반복 전개·진행 상태 | BE-04, BE-05 | `backend/test/domain/period.test.ts`, `progress-status.test.ts`, `recurrence.test.ts` |
| ② 권한 | BE-10 | `backend/test/api/authorization.test.ts` |
| ③ 토큰 | BE-03, BE-13(P1) | `backend/test/api/auth.test.ts` |

그 밖(카테고리·일정 CRUD, 필터·정렬, 공유 상태 전이, 프론트엔드)은 각 Task 완료 조건의 API 호출 확인과 SC 수동 점검으로 검증한다.

---

## 9. 가정과 위험

### 9.1 계획이 기대고 있는 [가정] (각 문서의 권장안)

| ID | 따르는 권장안 | 영향 Task |
|---|---|---|
| PQ-01 / AQ-04 / EQ-01 | 일정에 등록 시 `X-Timezone`을 `schedules.time_zone`으로 저장해 종일·반복 기준으로 쓰고, 표시는 조회자 타임존 | DB-01, BE-04, BE-05, BE-07 |
| PQ-02 / EQ-02 | 탈퇴 시 `users` 행을 남기고 `withdrawn_at` 기록, FK는 CASCADE 없음 | DB-01, BE-14 |
| PQ-03 | TypeScript(Node 26 타입 제거 실행), pg, zod, jsonwebtoken, bcrypt, cookie-parser, cors, Temporal(없으면 luxon), node:test, ESLint+Prettier, Vite, react-router, CSS Modules. 캘린더 라이브러리는 FE-01 확인 결과로 정함 | BE-01, BE-04, FE-01 |
| AQ-01 | Refresh Token 쿠키 `Path=/api/v1/auth`(S-04) | BE-02 |
| AQ-02 | 배포 방식은 범위 밖. 로컬 개발은 Vite `/api` 프록시(같은 출처), CORS 설정은 S-06대로 구현만 함 | BE-01, FE-01 |
| AQ-03 / EQ-03 | 재발급 토큰 만료 = 발급 시점 + 14일 | BE-02 |
| AQ-05 | AA-01(재발급 합치기), AA-02(시작 시 재발급), AA-03(`isMine`·공유자 필드), AA-04(드래그도 같은 PATCH), AA-05(실패 시 원위치·토스트) 승인. AA-06은 배포 해석이라 이 계획과 무관 | BE-07, BE-08, FE-01, FE-13 |
| EQ-07 | 입력 길이: `login_id`는 PRD 5.1 [확정] 규칙(영문·숫자 4~20자, 대소문자 구분), `memo` 2,000자 → 002 마이그레이션 CHECK(PA-03) | DB-02, BE-02, BE-07 |
| EQ-09 | 탈퇴 사용자가 관련된 종료 상태 공유 요청과 메시지는 남긴다 | BE-14 |

### 9.2 이 계획에서 새로 정한 가정 (PA)

| ID | 내용 | 근거 |
|---|---|---|
| PA-01 | DB 단위에서 백엔드 패키지 최소 골격(package.json, tsconfig, `config.ts`의 DATABASE_URL, `migrate.ts`)을 먼저 만든다 | 마이그레이션 스크립트가 `pg`와 설정을 써야 하고, 단위 순서상 DB가 먼저다 |
| PA-02 | `001_init.sql` = 7-schema.sql에서 `BEGIN`/`COMMIT`만 뺀 내용. 파일 단위 트랜잭션은 `migrate.ts`가 건다 | 이중 트랜잭션 방지, 검증된 DDL을 그대로 사용 |
| PA-03 | EQ-07 CHECK는 001을 건드리지 않고 `002_input_length.sql`로 분리. `login_id`는 EQ-07 제안(영소문자)이 아니라 PRD 5.1(영문·숫자)을 따른다 | PRD가 [확정]이고 EQ-07 제안보다 우선 |
| PA-04 | 시드 비밀번호 해시는 개발 DB에서만 `pgcrypto`로 만들고, 시드 계정 비밀번호는 공통 `password123`(개발 전용) | 백엔드 코드 없이 DB 단위에서 시드를 끝내기 위함. node bcrypt는 `$2a$` 해시도 검증한다 |
| PA-05 | 상태 코드 매핑: 입력 검증 400(`VALIDATION_ERROR`, `TIMEZONE_INVALID`, `SHARE_REQUEST_SELF`, `SHARE_CATEGORY_INVALID`), 인증 401(`AUTH_*`), 읽기 전용 403(`SCHEDULE_READ_ONLY`), 없음·타인 소유 404(`*_NOT_FOUND`), 중복·상태 충돌 409(`*_TAKEN`, `SHARE_REQUEST_DUPLICATE`, `SHARE_REQUEST_INVALID_STATE`, `CATEGORY_DEFAULT_LOCKED`), 로그인 제한 429 | N-07은 403·404만 정해 완료 조건을 검증 가능하게 쓰려면 나머지가 필요하다 |
| PA-06 | 가입·로그인·재발급 응답 본문에 `user { id, loginId, displayName }`를 담고 별도 `/me` API는 두지 않는다 | 헤더·계정 화면(WF-00, WF-12)에 필요한 최소 정보, API 추가 없음 |
| PA-07 | 로그인·가입 본문의 `clientType`이 없거나 `WEB`이면 Refresh Token을 쿠키로만, `MOBILE`이면 본문으로 준다 | NFR-15의 클라이언트별 보관을 한 API로 처리 |
| PA-08 | `GET /api/v1/categories`가 내 카테고리(일정 건수, 공유 중 여부)와 공유받은 카테고리(공유자 표시 이름)를 `isMine`과 함께 반환한다 | WF-08(건수·공유 경고)과 BR-46 필터 항목을 API 하나로 제공 |
| PA-09 | `GET /api/v1/share-requests`는 내가 관련된 요청 전부를 역할·상대·공유 카테고리와 함께 반환하고, 4구역 분류와 배지 건수는 프론트가 역할·상태로 나눈다 | 표시 분류일 뿐 BR 계산이 아니므로 L-14에 어긋나지 않는다 |
| PA-10 | 로컬 개발은 Vite 프록시로 같은 출처를 만든다 | 배포 방식(AQ-02)과 무관하게 쿠키가 동작하는 가장 단순한 방법 |
| PA-11 | P2 API 경로: 탈퇴 `DELETE /api/v1/account`, 공유 카테고리 변경 `PATCH /api/v1/share-requests/:id { sharedCategoryIds }` | N-06 표에 P2 경로가 없다 |
| PA-12 | 반복 일정의 진행 상태 종료 시각과 회차 포함 기준: `recurrence_until` 당일 시작 회차까지 포함, 판정 종료 시각은 그 다음 날 00:00(일정 타임존) | ERD 3.3이 "그날 끝까지"로 해석하고 판정식은 domain에 위임했다 |
| PA-13 | 카테고리 이름은 앞뒤 공백을 제거한 뒤 1~20자를 검사한다 | BR-04 "비어 있을 수 없음"(첫 글자 아이콘) |
| PA-14 | 요청 메시지 길이는 서버·프론트 모두 코드 포인트(`[...str].length`)로 센다 | BR-15b "유니코드 문자 수", DB `char_length`와 같은 기준. JS `length`(UTF-16)는 이모지를 2로 센다 |
| PA-15 | 가입 시 '기본' 카테고리 INSERT는 identity 모듈이 자기 repository SQL로 한다 | L-08 방향(scheduling → sharing → identity)상 identity가 scheduling을 호출할 수 없다. L-09의 "자기 repository 읽기 SQL" 선례를 쓰기로 확장 |

### 9.3 문서 간 불일치

| ID | 내용 | 이 계획의 처리 |
|---|---|---|
| X-01 | ERD EQ-07은 "`login_id` 길이·허용 문자가 어느 문서에도 없다"고 하지만 PRD 5.1에 "영문·숫자 4~20자 [확정]"이 있다. EQ-07 제안(영소문자)과 PRD(영문)도 다르다 | PRD를 따름(PA-03). ERD EQ-07 갱신 필요 |
| X-02 | 가입 시 기본 카테고리 생성(BR-03, identity 흐름)이 L-08 모듈 방향(identity는 scheduling을 모름)과 충돌한다. 원칙 문서에 처리 방법이 없다 | PA-15. 원칙 문서 L-09에 추가할지 결정 필요 |
| X-03 | 단위 순서 규칙(지시 5번)과 PRD 8장 릴리스 계획(Day 1 화면 마일스톤), R-06(Day 1 시작 시 캘린더 라이브러리 확인)이 맞지 않는다. 라이브러리 확인이 FE-01(누적 약 29h 뒤)로 밀려 FR-31 우선순위 확정과 R-06 대응(월뷰 직접 구현)이 늦게 결정된다 | 2.2·2.3에 영향과 선택지 기재 |
| X-04 | 단위 순서 규칙상 FE-01이 BE-15(P2)를 선행으로 두므로 P0 완료가 백엔드 P1·P2(6.5h)를 기다린다. "2일 목표는 P0만 기준"과 맞지 않는다 | 지시대로 BE-15를 선행으로 두고 2.3 선택지 B로 제시 |
| X-05 | PRD NFR-15는 쿠키 경로를 "재발급 API로 한정", S-04는 `/api/v1/auth`(AQ-01) | S-04를 따름 |
| X-06 | 6-arch D-4는 반복 일정 후보 조건을 "첫 회차·종료일로 거름"이라 했지만 ERD Q1은 반복 일정에 시작 조건만 건다 | Q1(단순한 쪽)을 따르고 회차 판정은 domain이 함. 1만 행 규모에서 성능 영향 작다고 봄 |

### 9.4 위험

| ID | 위험 | 영향 | 대응 |
|---|---|---|---|
| K-01 | P0 43h가 2일(16h)의 약 2.7배 | MVP 2일 출시 불가 | 2.3 선택지 중 사용자 결정 필요 |
| K-02 | 7-schema.sql 미검증. Windows `psql` 기본 인코딩에서 '기본' 리터럴이 깨지면 `categories_default_name_chk`로 가입이 전부 실패한다 | 가입 불가 | DB-01에서 `PGCLIENTENCODING=UTF8`와 한글 조회를 완료 조건으로 확인 |
| K-03 | Node 26에서 `Temporal`이 기본 활성이 아닐 수 있다 | BE-04·05 지연 | BE-04 첫 단계에서 확인, 안 되면 luxon(PQ-03 대안) |
| K-04 | 캘린더 라이브러리의 React 19 호환·모바일 표시 문제(R-06)가 FE-01에서야 드러난다 | 월뷰 직접 구현 시 FE-07·FE-08이 약 +2~3h | FE-01에서 30분 안에 판정, 결과에 따라 FE-07 추정 조정 |
| K-05 | 공유 상태 전이(`share-status.ts`)와 필터·정렬(`schedule-filter.ts`)은 T-01 범위 밖이라 자동 테스트가 없다 | 회귀 버그를 수동 점검에서만 발견 | BE-08·BE-09 완료 조건의 API 확인, FE-10 SC 점검. 버그가 나오면 T-08대로 재현 테스트 추가 여부 결정 |
| K-06 | Safari(iOS)·Samsung Internet 실기기가 없으면 NFR-10을 확인할 수 없다 | 모바일 호환 결함 미발견 | FE-10에 "미점검"으로 기록 |
| K-07 | 시드 날짜를 `current_date` 상대값으로 두므로 SC 문서의 고정 날짜(2026-12-08 기준)와 화면 날짜가 다르다 | 점검 시 혼동 | 진행 상태 관계(X~W)만 맞추고 고정 날짜가 필요한 SC-06·SC-14는 시드의 고정 날짜 일정을 쓴다 |
| K-08 | NFR-03(동시 50명 p95 500ms)은 부하 측정 Task가 없다(BE-08은 로컬 단건 참고 측정) | 운영 성능 미검증 | 1만 행 규모라 위험 낮다고 봄. 필요하면 P1 이후 `EXPLAIN ANALYZE` Task 추가 |
| K-09 | 탈퇴(BE-14) 직후에도 Access Token은 최대 15분 유효하다(인증 미들웨어는 DB를 보지 않음) | 탈퇴 사용자가 빈 데이터로 API 호출 가능 | 데이터가 모두 삭제되어 노출은 없음. P2 착수 시 허용 여부 확인 |
