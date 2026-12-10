# MyCalendar ERD (초안)

| 항목 | 내용 |
|------|------|
| 문서 버전 | v0.2 |
| 상태 | 초안 |
| 최종 수정일 | 2026-12-10 |

### 변경 이력

| 버전 | 일자 | 작성자 | 변경 내용 |
|------|------|--------|-----------|
| v0.1 | 2026-12-08 | | 최초 작성 (초안) |
| v0.2 | 2026-12-10 | | PK 기본값을 `uuidv7()`에서 `gen_random_uuid()`로 변경 (N-05) |

> 표기: **[결정]** 도메인 정의서·PRD·구조 설계 원칙·아키텍처 다이어그램에 이미 정해진 내용 / **[가정]** 이 문서에서 권장안으로 정한 내용(근거 한 줄 포함, 확인 필요). 미결·가정 ID는 EQ-xx로 붙인다(8장).
> 규칙·요구사항 본문은 복사하지 않고 BR/FR/NFR/원칙 ID로만 참조한다. 이 문서는 구조 설계 원칙(`5-project-principle.md`)의 N-05(DB 네이밍)·S-09(DB 제약)를 따르며, 어긋나면 8장에 적는다.

### 참조 문서
| 문서 | 위치 | 용도 |
|---|---|---|
| 도메인 정의서 | `docs/1-domain-definition.md` | 도메인 모델(4장), BR-xx(5장), 상태 모델(6장) — ERD의 1차 근거 |
| PRD | `docs/2-prd.md` | FR/NFR, 특히 NFR-03(성능 규모), NFR-05(비밀번호), NFR-13~16(토큰) |
| 사용자 시나리오 | `docs/3-user-scenario.md` | SC-03(회원 탈퇴) 등 기대 결과 |
| 구조 설계 원칙 | `docs/5-project-principle.md` | N-03 용어 매핑, N-05 DB 네이밍, L-05·L-06 repository 원칙, S-04·S-09·S-12·S-13, PQ-01~02 |
| 아키텍처 다이어그램 | `docs/6-arch-diagram.md` | 5장 데이터 저장 전략, AQ-03 |

## 1. 개요

| 항목 | 내용 |
|---|---|
| DBMS | PostgreSQL 18 [결정, PRD 7장] |
| 식별자 | 모든 엔티티 테이블의 PK는 `id uuid DEFAULT gen_random_uuid()` [결정, N-05]. 연결 테이블 1개만 복합 PK(EQ-04) |
| 시각 | 절대 시각은 `timestamptz`(UTC 세션, S-13). 날짜만 필요한 반복 종료일은 `date` [결정, N-03] |
| 열거값 | `text` + CHECK, 값은 영문 UPPER_SNAKE_CASE [결정, N-04, N-05] |
| 파생값 | 진행 상태·일정 발생(회차)은 저장하지 않는다. 반복 일정은 1행 [결정, P-06, BR-12] |
| 삭제 정책 | 하드 삭제. 사용자 행만 탈퇴 표시 후 남긴다(EQ-02) |
| 감사 컬럼 | `created_at`(DEFAULT now()), 변경되는 테이블은 `updated_at`. `updated_at`은 repository의 UPDATE 문이 `now()`로 설정하고 트리거는 두지 않는다 [가정: P-01, 트리거 없이 충분] |
| 규모 | 가입 1,000명 × 사용자당 일정 약 10건 → `schedules` 약 1만 행(NFR-03). 인덱스는 FK·고유 제약·핵심 조회만 둔다 |

테이블 목록 (6개)

| 테이블 | 도메인 개념 | 근거 |
|---|---|---|
| `users` | 사용자 애그리거트 | FR-01, BR-01, BR-44, BR-48 |
| `categories` | 카테고리 애그리거트 | FR-02, BR-02~BR-04, BR-35 |
| `schedules` | 일정 애그리거트 (기간·반복 규칙 값 객체 포함) | FR-10~FR-13, BR-05~BR-14b, BR-36~BR-40 |
| `share_requests` | 공유 요청 애그리거트 (승인 후 = 공유) | FR-40~FR-45, BR-15a~BR-17, 도메인 정의서 6.1 |
| `share_request_categories` | 공유 요청의 공유 카테고리 ID 목록 | BR-18a, BR-18b, BR-23, BR-35, BR-42 |
| `refresh_tokens` | Refresh Token (도메인 모델 밖, 인증 인프라) | NFR-14, NFR-16, FR-01 ④⑤, S-04 |

- 마이그레이션 적용 기록용 `schema_migrations`(S-12)는 도구 테이블이라 ERD에서 뺀다.
- 반복 규칙은 별도 테이블 없이 `schedules`의 컬럼 2개로 둔다. 일정당 0..1개이고 종료 조건이 '무기한/종료일' 둘뿐이어서(BR-39) 컬럼 2개로 표현할 수 있다.

## 2. ERD

```mermaid
erDiagram
    users ||--o{ categories : "소유"
    users ||--o{ schedules : "소유"
    categories ||--o{ schedules : "분류"
    users ||--o{ share_requests : "구독자"
    users ||--o{ share_requests : "공유자"
    share_requests ||--o{ share_request_categories : "공유 카테고리"
    categories ||--o{ share_request_categories : "공유됨"
    users ||--o{ refresh_tokens : "발급"

    users {
        uuid id PK "gen_random_uuid"
        text login_id UK "로그인 아이디, 정확 일치"
        text password_hash "bcrypt, 탈퇴 시 NULL"
        text display_name "1~20자, 탈퇴 시 NULL"
        timestamptz withdrawn_at "탈퇴 시각, 가정 EQ-02"
        timestamptz created_at
        timestamptz updated_at
    }

    categories {
        uuid id PK "gen_random_uuid"
        uuid owner_id FK "users.id"
        text name "1~20자, 소유자 내 유일"
        boolean is_default "사용자당 1개"
        timestamptz created_at
        timestamptz updated_at
    }

    schedules {
        uuid id PK "gen_random_uuid"
        uuid owner_id FK "users.id"
        uuid category_id FK "categories.id, 같은 소유자"
        text title "1~100자"
        text memo "선택"
        timestamptz start_at "시작 절대 시각"
        timestamptz end_at "종료 절대 시각, 미포함"
        boolean is_all_day "종일 여부"
        text time_zone "등록 타임존 IANA, 가정 EQ-01"
        text recurrence_frequency "YEARLY MONTHLY WEEKLY DAILY 또는 NULL"
        date recurrence_until "반복 종료일, NULL이면 무기한"
        boolean is_completed "완료 표시"
        timestamptz created_at
        timestamptz updated_at
    }

    share_requests {
        uuid id PK "gen_random_uuid"
        uuid subscriber_id FK "users.id"
        uuid sharer_id FK "users.id"
        text message "1~200자, 공백만 불가"
        text status "6.1 상태 6종"
        timestamptz requested_at "요청 시각"
        timestamptz decided_at "요청됨을 벗어난 시각"
        timestamptz updated_at "마지막 상태 변경"
    }

    share_request_categories {
        uuid share_request_id PK, FK "share_requests.id"
        uuid category_id PK, FK "categories.id"
        uuid sharer_id FK "복합 FK용 중복, EQ-04"
    }

    refresh_tokens {
        uuid id PK "gen_random_uuid"
        uuid user_id FK "users.id"
        bytea token_hash UK "SHA-256 32바이트"
        text client_type "WEB 또는 MOBILE"
        timestamptz expires_at "발급 + 14일, 가정 EQ-03"
        timestamptz revoked_at "폐기 시각"
        timestamptz created_at "발급 시각"
    }
```

## 3. 테이블별 명세

표의 "NULL"은 NULL 허용 여부(Y/N)다. 길이 CHECK의 `char_length`는 유니코드 코드 포인트 수로, BR-15b의 "유니코드 문자 수"와 같은 기준으로 쓴다.

### 3.1 users

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| id | uuid | N | gen_random_uuid() | PK | N-05 |
| login_id | text | N | - | UNIQUE | FR-01 ③, BR-44 |
| password_hash | text | Y | - | CHECK ① 참조 | NFR-05, S-05, EQ-02 |
| display_name | text | Y | - | CHECK `char_length BETWEEN 1 AND 20`, CHECK ① 참조 | BR-48, EQ-02 |
| withdrawn_at | timestamptz | Y | - | - | BR-44, BR-45, EQ-02 |
| created_at | timestamptz | N | now() | - | - |
| updated_at | timestamptz | N | now() | - | - |

- ① CHECK `users_active_has_credentials`: `withdrawn_at IS NOT NULL OR (password_hash IS NOT NULL AND display_name IS NOT NULL)`. 활동 중인 사용자는 비밀번호와 표시 이름이 반드시 있다. 탈퇴하면 두 값을 NULL로 지운다(EQ-02).
- `login_id`의 길이·허용 문자는 어느 문서에도 없다(EQ-07). 그래서 DB에는 길이 CHECK를 두지 않는다. 비교는 대소문자를 구분한다 [가정: BR-44 "정확 일치"를 문자 그대로 해석].

### 3.2 categories

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| id | uuid | N | gen_random_uuid() | PK, UNIQUE (id, owner_id) | N-05, 복합 FK 대상 |
| owner_id | uuid | N | - | FK → users.id ON DELETE RESTRICT | BR-02 |
| name | text | N | - | CHECK `char_length BETWEEN 1 AND 20`, UNIQUE (owner_id, name) | BR-04 |
| is_default | boolean | N | false | 부분 UNIQUE (owner_id) WHERE is_default, CHECK `NOT is_default OR name = '기본'` | BR-03, BR-05 |
| created_at | timestamptz | N | now() | - | - |
| updated_at | timestamptz | N | now() | - | - |

- UNIQUE (id, owner_id)는 `schedules`와 `share_request_categories`가 "같은 소유자의 카테고리"만 참조하도록 복합 FK를 걸기 위한 것이다. `id`가 이미 PK이므로 이 고유 제약은 데이터를 추가로 제한하지 않는다.

### 3.3 schedules

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| id | uuid | N | gen_random_uuid() | PK | N-05 |
| owner_id | uuid | N | - | FK → users.id ON DELETE RESTRICT | BR-08a, L-05 |
| category_id | uuid | N | - | FK (category_id, owner_id) → categories(id, owner_id) ON DELETE RESTRICT | BR-05, BR-06, BR-35 |
| title | text | N | - | CHECK `char_length BETWEEN 1 AND 100` | BR-38, FR-10 ① |
| memo | text | Y | - | - (길이 미정, EQ-07) | FR-10 ①, BR-43 |
| start_at | timestamptz | N | - | - | BR-07a, BR-37 |
| end_at | timestamptz | N | - | CHECK `end_at >= start_at` | BR-07b, S-09 |
| is_all_day | boolean | N | false | - | BR-36, FR-10 ③ |
| time_zone | text | N | - | - (IANA 이름 유효성은 서버, S-13) | PQ-01, EQ-01 |
| recurrence_frequency | text | Y | - | CHECK `IN ('YEARLY','MONTHLY','WEEKLY','DAILY')` | BR-11, FR-11 |
| recurrence_until | date | Y | - | CHECK `recurrence_frequency IS NOT NULL OR recurrence_until IS NULL` | BR-39 |
| is_completed | boolean | N | false | - | BR-08b, BR-29, BR-33 |
| created_at | timestamptz | N | now() | - | - |
| updated_at | timestamptz | N | now() | - | - |

- 반복 규칙: `recurrence_frequency IS NULL`이면 단일 일정이다. 반복 일정에서 `recurrence_until IS NULL`은 '무기한', 값이 있으면 '종료일 지정'이다(BR-39). 횟수 종료 조건은 범위 밖이라 컬럼을 두지 않는다.
- `recurrence_until`은 `time_zone` 기준의 로컬 날짜이며 그날 시작하는 회차까지 포함한다 [가정: BR-34 "종료=반복 종료일"을 그날 끝까지로 해석. 정확한 판정식은 `domain/progress-status.ts`·`recurrence.ts`의 책임].
- 종일 일정(BR-36)은 `start_at` = 시작일 00:00, `end_at` = 종료일 다음 날 00:00으로 저장한다. 둘 다 `time_zone` 기준으로 계산한 절대 시각이다. 따라서 종일 일정은 항상 `end_at > start_at`이다.
- `recurrence_until >= 시작일` 검사는 `time_zone` 변환이 필요해 서버(`domain/period.ts`)가 맡는다.
- 진행 상태 컬럼은 없다(P-06, 도메인 정의서 6.2).

### 3.4 share_requests

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| id | uuid | N | gen_random_uuid() | PK, UNIQUE (id, sharer_id) | N-05, 복합 FK 대상 |
| subscriber_id | uuid | N | - | FK → users.id ON DELETE RESTRICT | BR-17 |
| sharer_id | uuid | N | - | FK → users.id ON DELETE RESTRICT, CHECK `sharer_id <> subscriber_id` | BR-16, S-09 |
| message | text | N | - | CHECK `char_length BETWEEN 1 AND 200 AND message ~ '[^[:space:]]'` | BR-15a, BR-15b |
| status | text | N | 'REQUESTED' | CHECK `IN ('REQUESTED','APPROVED','REJECTED','CANCELED','STOPPED','UNSUBSCRIBED')` | 도메인 정의서 6.1, N-03 |
| requested_at | timestamptz | N | now() | - | 도메인 모델 requestedAt |
| decided_at | timestamptz | Y | - | CHECK `(status = 'REQUESTED') = (decided_at IS NULL)` | 도메인 모델 decidedAt, EQ-08 |
| updated_at | timestamptz | N | now() | - | 공유 중지·구독 해지 시각, EQ-08 |

- 부분 UNIQUE 인덱스 `share_requests_active_pair_uq` (subscriber_id, sharer_id) WHERE status IN ('REQUESTED','APPROVED')를 둔다(BR-17, S-09). 종료 상태 요청은 여러 건 쌓일 수 있어 재요청이 가능하다(BR-41).
- 행은 삭제하지 않는다. 종료 상태도 그대로 남긴다(6.1 "되돌리지 않음").

### 3.5 share_request_categories

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| share_request_id | uuid | N | - | PK(share_request_id, category_id), FK (share_request_id, sharer_id) → share_requests(id, sharer_id) ON DELETE CASCADE | BR-18a, N-03 |
| category_id | uuid | N | - | FK (category_id, sharer_id) → categories(id, owner_id) ON DELETE RESTRICT | BR-18a, BR-35 |
| sharer_id | uuid | N | - | 위 두 복합 FK의 공통 컬럼 | BR-18a, EQ-04 |

- `sharer_id`는 `share_requests.sharer_id`의 중복이다. 두 복합 FK가 같은 컬럼을 쓰게 해서 "공유자 본인 카테고리만 공유된다"(BR-18a)를 DB가 보장하게 하려고 두었다. 동기화가 필요 없는 이유: `share_requests.sharer_id`는 바뀌지 않고, 복합 FK가 불일치를 거부한다.
- 행은 승인(FR-41)과 공유 카테고리 변경(FR-45) 때만 생긴다. 그래서 승인 뒤 새로 만든 카테고리는 자동으로 공유되지 않는다(BR-23). 이 규칙은 별도 제약 없이 데이터 구조로 지켜진다.

### 3.6 refresh_tokens

| 컬럼 | 타입 | NULL | 기본값 | 제약 | 근거 |
|---|---|---|---|---|---|
| id | uuid | N | gen_random_uuid() | PK | N-05 |
| user_id | uuid | N | - | FK → users.id ON DELETE RESTRICT | NFR-14, NFR-16 |
| token_hash | bytea | N | - | UNIQUE, CHECK `octet_length(token_hash) = 32` | NFR-14, S-04 (SHA-256) |
| client_type | text | N | - | CHECK `IN ('WEB','MOBILE')` | NFR-14, NFR-15 |
| expires_at | timestamptz | N | - | CHECK `expires_at > created_at` | NFR-14, AQ-03, EQ-03 |
| revoked_at | timestamptz | Y | - | - | FR-01 ⑤, NFR-14, NFR-16 |
| created_at | timestamptz | N | now() | - | 발급 시각 |

- 재발급(rotation)은 한 트랜잭션에서 이전 행의 `revoked_at`을 기록하고 새 행을 넣는다(S-04, L-03).
- 재사용 감지(P1)는 컬럼을 추가하지 않고 처리한다. `token_hash`로 찾은 행의 `revoked_at`이 이미 있으면 그 `user_id`의 유효 토큰을 전부 폐기한다.
- 만료된 행은 쌓이기만 하므로 정리한다(EQ-06).

## 4. 주요 제약과 인덱스

### 4.1 고유 제약·CHECK 요약

| 이름(예) | 대상 | 내용 | 근거 |
|---|---|---|---|
| users_login_id_key | users | UNIQUE (login_id). 탈퇴 사용자 행도 남으므로 그 아이디는 재사용되지 않는다 | FR-01 ③, BR-44, EQ-02 |
| users_active_has_credentials | users | 활동 사용자는 password_hash·display_name 필수 | NFR-05, BR-48 |
| categories_owner_name_key | categories | UNIQUE (owner_id, name) | BR-04, S-09 |
| categories_one_default_uq | categories | 부분 UNIQUE (owner_id) WHERE is_default | BR-03, S-09 |
| categories_default_name_chk | categories | 기본 카테고리 이름은 '기본' | BR-03 |
| schedules_period_chk | schedules | end_at >= start_at | BR-07b, S-09 |
| schedules_recurrence_chk | schedules | 종료일은 반복 주기가 있을 때만 | BR-39 |
| share_requests_not_self_chk | share_requests | sharer_id <> subscriber_id | BR-16, S-09 |
| share_requests_active_pair_uq | share_requests | 부분 UNIQUE (subscriber_id, sharer_id) WHERE status IN ('REQUESTED','APPROVED') | BR-17, S-09 |
| share_requests_message_chk | share_requests | 1~200자, 공백 아닌 문자 1개 이상 | BR-15a, BR-15b |
| share_requests_decided_chk | share_requests | 요청됨 ⇔ decided_at NULL | 6.1, EQ-08 |
| refresh_tokens_token_hash_key | refresh_tokens | UNIQUE (token_hash) | NFR-14 |

### 4.2 FK와 ON DELETE 동작

| FK | ON DELETE | 이유 |
|---|---|---|
| categories.owner_id → users | RESTRICT | 사용자 행은 삭제하지 않는다(EQ-02). PQ-02 제안("CASCADE 없이")과 같다 |
| schedules.owner_id → users | RESTRICT | 위와 같음. 탈퇴 시 서비스가 일정을 명시적으로 삭제한다 |
| schedules (category_id, owner_id) → categories | RESTRICT | BR-35: 서비스가 일정을 '기본'으로 먼저 옮겨야 카테고리를 삭제할 수 있다. 옮기기를 빠뜨리면 삭제가 실패하므로 일정을 잃지 않는다 |
| share_requests.subscriber_id / sharer_id → users | RESTRICT | 공유 요청 행은 종료 상태로 남긴다 |
| share_request_categories (share_request_id, sharer_id) → share_requests | CASCADE | 애그리거트 내부 목록이다. 실제로는 공유 요청을 삭제하지 않으므로 동작할 일이 거의 없다 |
| share_request_categories (category_id, sharer_id) → categories | RESTRICT | BR-35: 서비스가 공유 카테고리 행을 지우고, 0개가 된 '승인됨' 공유를 '공유중지됨'으로 바꾼 뒤에야 카테고리를 삭제할 수 있다. 공유 정리를 빠뜨린 채 카테고리가 삭제되지 않는다 [가정, EQ-05] |
| refresh_tokens.user_id → users | RESTRICT | 탈퇴 시 서비스가 토큰을 폐기하거나 삭제한다(NFR-16) |

### 4.3 인덱스

PK·UNIQUE 제약이 만드는 인덱스 외에 아래만 추가한다. 1만 행 규모에서는 FK 컬럼 인덱스만으로도 NFR-03(p95 500ms)에 충분하다고 본다. 성능 근거는 실제 데이터에서 `EXPLAIN ANALYZE`로 확인한다(아직 하지 않음).

| 인덱스 | 대상 쿼리 | 근거 |
|---|---|---|
| schedules (owner_id, start_at) | 내 일정 조회(목록·캘린더·기간 조회)와 기본 정렬(시작 일시 오름차순), owner_id FK 검사 | FR-20, FR-23, FR-25, FR-30, BR-27 |
| schedules (category_id) | 공유 카테고리 일정 조회(Q1의 두 번째 조건), BR-35 일정 이동, 카테고리 삭제 시 FK 검사 | FR-42, BR-19, BR-35 |
| categories: UNIQUE (owner_id, name)가 만드는 인덱스 | 내 카테고리 목록, 기본 카테고리 조회 | FR-02, BR-05 |
| share_requests: 부분 UNIQUE (subscriber_id, sharer_id) | 구독자 기준 '승인됨' 공유 조회(Q1, Q2), '구독 중'·'보낸 요청' 목록 | BR-19, BR-46, FR-43 |
| share_requests (sharer_id) | 공유자 기준 '받은 요청'·'공유 중' 목록, sharer_id FK 검사 | FR-41, FR-43 |
| share_request_categories (category_id) | BR-35 카테고리 삭제 시 공유 정리, category FK 검사 | BR-35 |
| refresh_tokens (user_id) | 사용자 토큰 전부 폐기(재사용 감지 P1, 탈퇴), 만료 행 정리 | NFR-14, NFR-16, EQ-06 |

- 두지 않는 것: `start_at`·`end_at` 범위(GiST) 인덱스, 상태·완료 여부 인덱스. 사용자 한 명이 보는 일정은 수십 건이라 필터·정렬은 그 범위 안에서 처리된다. 진행 상태는 저장하지 않으므로 상태 필터는 서버 `domain/`이 계산한다(P-02).
- `share_requests`의 부분 UNIQUE 인덱스는 종료 상태 행을 포함하지 않는다. 종료 상태까지 보여 주는 목록은 행 수가 적어 문제가 없다.

### 4.4 주요 쿼리 예시

Q1. 열람 가능한 일정(L-06 단일 함수). `$1`=사용자 ID, `$2`=조회 시작, `$3`=조회 끝(절대 시각). 반복 일정은 시작 조건만 걸러서 가져오고, 회차 존재 여부(BR-47)와 전개(BR-13)는 `domain/recurrence.ts`가 판정한다.

```sql
SELECT s.*, (s.owner_id = $1) AS is_mine, u.display_name AS owner_display_name, c.name AS category_name
FROM schedules s
JOIN users u ON u.id = s.owner_id
JOIN categories c ON c.id = s.category_id
WHERE (
        s.owner_id = $1
     OR s.category_id IN (
          SELECT src.category_id
          FROM share_request_categories src
          JOIN share_requests sr ON sr.id = src.share_request_id
          WHERE sr.subscriber_id = $1 AND sr.status = 'APPROVED')
      )
  AND s.start_at < $3
  AND (s.recurrence_frequency IS NOT NULL OR s.end_at > $2);
```

Q2. 카테고리 필터 항목(BR-46): 내 카테고리 + '승인됨' 공유에서 공유받은 카테고리만.

```sql
SELECT c.id, c.name, c.owner_id, NULL::text AS sharer_display_name
FROM categories c WHERE c.owner_id = $1
UNION ALL
SELECT c.id, c.name, c.owner_id, u.display_name
FROM share_requests sr
JOIN share_request_categories src ON src.share_request_id = sr.id
JOIN categories c ON c.id = src.category_id
JOIN users u ON u.id = sr.sharer_id
WHERE sr.subscriber_id = $1 AND sr.status = 'APPROVED';
```

Q3. 카테고리 삭제(BR-35, 한 트랜잭션, L-09). `$1`=사용자 ID, `$2`=삭제할 카테고리 ID.

```sql
SELECT id FROM categories WHERE id = $2 AND owner_id = $1 AND NOT is_default FOR UPDATE;
-- 0행이면 여기서 중단: 남의 카테고리는 404, 기본 카테고리는 거부 (BR-03, N-07)
UPDATE schedules SET category_id = (SELECT id FROM categories WHERE owner_id = $1 AND is_default),
                     updated_at = now()
 WHERE owner_id = $1 AND category_id = $2;
DELETE FROM share_request_categories WHERE sharer_id = $1 AND category_id = $2;
UPDATE share_requests sr SET status = 'STOPPED', updated_at = now()
 WHERE sr.sharer_id = $1 AND sr.status = 'APPROVED'
   AND NOT EXISTS (SELECT 1 FROM share_request_categories src WHERE src.share_request_id = sr.id);
DELETE FROM categories WHERE id = $2 AND owner_id = $1 AND NOT is_default;
```

- 첫 SELECT로 소유·기본 여부를 먼저 확인한다. 이 확인 없이 진행하면 기본 카테고리 삭제 요청에서도 공유 정리(2~3번째 문장)가 먼저 실행된다.

## 5. 규칙별 보장 위치 (DB 제약 vs 서비스 코드)

| 규칙 | DB가 보장 | 서비스 코드가 보장 | 이유 |
|---|---|---|---|
| BR-03 사용자당 기본 카테고리 1개, 삭제·이름 변경 불가 | 최대 1개(부분 UNIQUE), 이름 '기본'(CHECK) | 가입 트랜잭션에서 생성(최소 1개), 삭제·이름 변경 거부 | "정확히 1개"와 "변경 금지"는 트리거가 필요하다. 트리거는 두지 않는다(P-01) |
| BR-04 이름 1~20자, 사용자 내 중복 불가 | CHECK, UNIQUE | 입력 검증 메시지(S-08) | - |
| BR-05 미지정 시 '기본' | - | 등록 시 기본 카테고리 ID를 채움 | `category_id`는 NOT NULL이다. 기본값은 사용자마다 달라서 DEFAULT로 줄 수 없다 |
| BR-06 본인 카테고리에만 속함 | 복합 FK (category_id, owner_id) | - | - |
| BR-07b 종료 ≥ 시작 | CHECK | 입력 검증 | - |
| BR-08a, BR-08b, BR-20a, BR-20b 소유자만 수정·삭제·완료, 공유 일정 읽기 전용 | - | 모든 변경 SQL에 `AND owner_id = $userId`(L-05). 열람만 가능한 일정이면 403(N-07) | 요청한 사람이 누구인지는 DB 세션이 모른다(RLS 미사용, P-01) |
| BR-11, BR-39 반복 주기·종료 조건 | CHECK 2개 | 종료일 ≥ 시작일(타임존 변환 필요) | - |
| BR-12 반복 일정 1행 | 테이블 구조(회차 테이블 없음) | - | - |
| BR-15a, BR-15b 메시지 1~200자, 공백만 불가 | CHECK | 입력 검증 | - |
| BR-16 자기 자신 요청 금지 | CHECK | 입력 검증 메시지 | - |
| BR-17 활성 요청 1건 | 부분 UNIQUE 인덱스 | 위반 시 오류 코드 변환 | 동시 요청 경쟁도 DB가 막는다 |
| BR-18a 공유자 본인 카테고리만 공유 | 복합 FK (category_id, sharer_id) | - | - |
| BR-18b, BR-42 승인 시·승인 후 공유 카테고리 1개 이상 | - | 승인·변경 트랜잭션에서 개수 검사 | 행 개수 제약은 지연 트리거가 필요하다 |
| BR-19, BR-22b 승인됨 공유의 공유 카테고리만 열람 | - | Q1 단일 쿼리(L-06), 요청 시점 판정(P-04) | 조회 조건이다 |
| BR-23 신규 카테고리 자동 공유 안 함 | 구조(명시적 행만 공유) | - | - |
| BR-35 카테고리 삭제 시 일정 이동·공유 정리·0개면 공유중지됨 | RESTRICT FK 2개(정리를 빠뜨리면 삭제 실패) | Q3 트랜잭션 | 상태 전이는 서비스 책임이다 |
| BR-44 존재·탈퇴 사용자에게 요청 불가 | - | `login_id` 조회 후 `withdrawn_at IS NULL` 확인 | - |
| BR-45 탈퇴 시 데이터 삭제·공유 종료 | - (사용자 행을 지우지 않으므로 FK로 강제되지 않음) | 탈퇴 트랜잭션(7장) | 사용자 행은 남긴다(EQ-02) |
| BR-46 카테고리 필터 범위 | - | Q2 | 조회 조건이다 |
| BR-48 표시 이름 1~20자 | CHECK | 입력 검증 | - |
| 6.1 공유 요청 상태 전이 | 상태 값 범위(CHECK), 요청됨 ⇔ decided_at NULL | `domain/share-status.ts` 전이 표, `UPDATE ... WHERE status = '현재 상태'`로 경쟁 방지 | 전이 순서는 트리거 없이 표현할 수 없다 |
| BR-29~BR-34 진행 상태 | - (저장 안 함) | `domain/progress-status.ts` | 파생값(P-06) |
| NFR-14 rotation | UNIQUE(token_hash) | 한 트랜잭션에서 폐기+발급, `UPDATE ... WHERE revoked_at IS NULL` 결과 1행 확인 | 동시 재발급 경쟁은 UPDATE 행 수로 판정한다 |

## 6. 도메인 모델과 ERD 대응표

| 도메인 모델 (4장) | 테이블.컬럼 | 비고 |
|---|---|---|
| User.userId | users.id | - |
| User.loginId | users.login_id | - |
| User.displayName | users.display_name | 탈퇴 시 NULL(EQ-02) |
| (모델 밖) 비밀번호 | users.password_hash | NFR-05 |
| (모델 밖) 탈퇴 표시 | users.withdrawn_at | EQ-02 |
| Category.categoryId / ownerId / name / isDefault | categories.id / owner_id / name / is_default | - |
| Schedule.scheduleId / ownerId / categoryId | schedules.id / owner_id / category_id | - |
| Schedule.title / memo | schedules.title / memo | - |
| Schedule.period (Period.start, end) | schedules.start_at, end_at | 값 객체를 컬럼으로 펼침 |
| (Period의 종일 여부) | schedules.is_all_day | N-03 매핑 |
| (Period 해석 기준 타임존) | schedules.time_zone | EQ-01 |
| Schedule.recurrence (RecurrenceRule.frequency, until) [0..1] | schedules.recurrence_frequency, recurrence_until | 값 객체를 NULL 허용 컬럼 2개로 펼침 |
| Schedule.completed | schedules.is_completed | - |
| Schedule.progressStatus() | (저장 안 함) | 파생, P-06 |
| Schedule.occurrencesIn(range) / Occurrence | (저장 안 함) | 파생, BR-12 |
| ShareRequest.shareRequestId | share_requests.id | - |
| ShareRequest.subscriberId / sharerId | share_requests.subscriber_id / sharer_id | - |
| ShareRequest.message (RequestMessage) | share_requests.message | - |
| ShareRequest.status (ShareStatus) | share_requests.status | 값은 N-03 영문 |
| ShareRequest.sharedCategoryIds | share_request_categories 행들 | 다대다 연결 테이블 |
| ShareRequest.requestedAt / decidedAt | share_requests.requested_at / decided_at | decided_at 의미는 EQ-08 |
| (모델 밖) 마지막 상태 변경 시각 | share_requests.updated_at | EQ-08 |
| (모델 밖) Refresh Token | refresh_tokens | NFR-14 |
| 관계 User 1 → 1..* Category | categories.owner_id | 탈퇴 후 0개가 된다(8장 불일치 D-03) |
| 관계 Category 1 → 0..* Schedule | schedules.category_id | - |
| 관계 ShareRequest → 0..* Category | share_request_categories | '승인됨'에서는 1개 이상(BR-18b, 서비스 보장) |

## 7. 회원 탈퇴 처리 순서 [가정, EQ-02] (FR-03, P2)

한 트랜잭션에서 아래 순서로 처리한다(L-09의 `account` 모듈).

1. 본인이 공유자인 `share_requests`: '요청됨'은 '거절됨', '승인됨'은 '공유중지됨'으로 바꾼다. 본인이 구독자인 것: '요청됨'은 '취소됨', '승인됨'은 '구독해지됨'으로 바꾼다.
2. 본인 카테고리를 참조하는 `share_request_categories` 행을 삭제한다.
3. 본인 `schedules`, `categories`를 삭제한다.
4. 본인 `refresh_tokens`를 삭제한다(NFR-16 폐기 + 정리).
5. `users`: `withdrawn_at = now()`, `password_hash = NULL`, `display_name = NULL`. `login_id`는 남긴다(BR-44 판정, 아이디 재사용 방지).

- 상대방의 요청 메시지(`share_requests.message`)는 종료 상태 행에 남는다. 지울지는 EQ-09.

## 8. 가정·미결 사항

### 8.1 이 문서의 가정과 미결 (EQ)

| ID | 내용 | 제안(반영 상태) | 영향 | 관련 |
|---|---|---|---|---|
| EQ-01 | [가정] 종일·반복 일정의 기준 타임존 | 일정 행에 등록 당시 `X-Timezone`(IANA 이름)을 `schedules.time_zone`(NOT NULL)으로 저장하고, 종일 경계·반복 전개·`recurrence_until` 해석의 기준으로 쓴다. 표시는 조회자 타임존(BR-37). 수정 시에는 수정 요청의 타임존으로 갱신한다 | `domain/period.ts`, `recurrence.ts` | PQ-01, AQ-04 |
| EQ-02 | [가정] 탈퇴 처리 | `users` 행을 남기고 `withdrawn_at`을 기록한다. `password_hash`·`display_name`은 NULL로 지우고 나머지 개인 데이터는 삭제한다(7장). `login_id`는 남아 같은 아이디로 재가입할 수 없다 | users CHECK, FK 전부 RESTRICT | PQ-02, BR-44, BR-45 |
| EQ-03 | [가정] Refresh Token 만료 | 재발급 때도 `expires_at = 발급 시점 + 14일`로 한다(사용하면 연장됨). 값은 서버가 넣고 DB 기본값은 두지 않는다 | 장기 미사용 시에만 재로그인 | AQ-03, NFR-14 |
| EQ-04 | [가정] 연결 테이블 키 | `share_request_categories`는 `id` 없이 복합 PK (share_request_id, category_id)를 쓴다. 공유자 본인 카테고리를 복합 FK로 보장하려고 `sharer_id`를 중복 저장한다 | N-05 "PK는 id"의 예외 | N-05, BR-18a |
| EQ-05 | [가정] 카테고리 FK는 RESTRICT | 일정·공유 카테고리가 남아 있으면 카테고리 삭제를 DB가 거부한다. 서비스가 BR-35 정리를 명시적으로 한다(Q3) | 정리 누락이 오류로 드러난다 | BR-35, L-09 |
| EQ-06 | [가정] 만료 토큰 정리 | 로그인·재발급 때 그 사용자의 `expires_at < now()` 행을 삭제한다. 만료 뒤에는 재사용 감지가 필요 없으므로(만료 토큰은 어차피 거부) 안전하다. 15분마다 재발급하면 사용자당 하루 약 96행이 쌓이므로 정리가 필요하다 | 별도 배치 없음 | NFR-14 |
| EQ-07 | 미결: 입력 길이 미정 | `login_id`의 길이·허용 문자, `memo`의 최대 길이가 어느 문서에도 없다. 제안: login_id 4~20자 영소문자·숫자, memo 2,000자. 정해지면 CHECK를 추가한다 | users, schedules CHECK | FR-01, FR-10 |
| EQ-08 | [가정] 공유 요청 시각 컬럼 | `decided_at` = '요청됨'을 벗어난 시각(승인·거절·취소). 공유 중지·구독 해지 시각은 별도 컬럼 없이 `updated_at`으로 본다(그 뒤 변경이 없으므로 같다) | 컬럼 1개 절약 | 도메인 모델 decidedAt |
| EQ-09 | 미결: 탈퇴 사용자가 관련된 종료 상태 공유 요청 | 종료 상태 행과 메시지를 남길지 삭제할지. 제안: 남긴다(상대방의 공유 이력, 행 삭제 시 FK 정리 범위가 커짐) | 개인정보 보관 범위 | BR-45, SC-03 |
| EQ-10 | [가정] 열거값 대소문자 | NFR-14의 클라이언트 종류 'web/mobile'을 N-04에 따라 `'WEB'`, `'MOBILE'`로 저장한다 | API 값과 일치 필요 | NFR-14, N-04 |

### 8.2 다른 문서와 어긋나는 점

| ID | 내용 | 이 문서의 처리 | 맞출 문서 |
|---|---|---|---|
| D-01 | N-05 "PK는 `id`(uuid)"인데 연결 테이블은 복합 PK다 | EQ-04로 예외 처리 | 원칙 문서 N-05에 "연결 테이블은 복합 PK" 추가 여부 |
| D-02 | N-03 용어 매핑의 `refresh_tokens` 컬럼 목록에 `user_id`·`created_at`이 없다(NFR-14는 사용자 기록을 요구) | 두 컬럼을 추가했다 | 원칙 문서 N-03 보완(선택) |
| D-03 | 도메인 모델의 `User 1 → 1..* Category`는 탈퇴 사용자 행을 남기면(EQ-02) 성립하지 않는다(탈퇴 후 0개) | 활동 사용자에 한해 1개 이상으로 본다 | 도메인 정의서 4.2(EQ-02 확정 시) |
| D-04 | 도메인 모델 User에는 비밀번호·탈퇴 표시가, ShareRequest에는 종료 시각이 없다 | `password_hash`, `withdrawn_at`, `updated_at`을 모델 밖 컬럼으로 추가(6장) | 없음(저장 구조 세부라 도메인 모델에 넣을 필요 없음) |
| D-05 | PQ-02 제안은 "P2 착수 시 결정"인데 이 문서는 탈퇴 표시 방식을 [가정]으로 미리 반영했다 | users에 `withdrawn_at`과 NULL 허용 컬럼을 처음부터 둔다. 행 삭제로 결정되면 `withdrawn_at`을 빼고 FK를 CASCADE로 바꾸는 마이그레이션이 필요하다 | 원칙 문서 PQ-02 |
| D-06 | NFR-14는 만료 14일을 [확정]했지만 재발급 시 기준(AQ-03)은 미결이다 | EQ-03 | 아키텍처 문서 AQ-03 |

## 부록 A. DDL 초안 (`backend/migrations/001_init.sql` 후보)

아직 PostgreSQL 18에서 실행해 검증하지 않았다. 마이그레이션 파일로 옮길 때 실행해 확인한다(S-12).

```sql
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
```

- FK의 ON DELETE를 적지 않은 것은 기본값 `NO ACTION`이며, 즉시 검사에서는 4.2의 RESTRICT와 같게 동작한다.
- 운영 데이터가 없는 최초 마이그레이션이라 잠금·데이터 손실 위험은 없다.
