# MyCalendar 프로젝트 구조 설계 원칙 (초안)

| 항목 | 내용 |
|------|------|
| 문서 버전 | v0.3 |
| 상태 | 초안 |
| 최종 수정일 | 2026-12-10 |

### 변경 이력

| 버전 | 일자 | 작성자 | 변경 내용 |
|------|------|--------|-----------|
| v0.1 | 2026-12-08 | | 최초 작성 (초안) |
| v0.2 | 2026-12-10 | | N-05 PK 기본값을 `uuidv7()`에서 `gen_random_uuid()`로 변경 |
| v0.3 | 2026-12-10 | | S-04 Refresh 쿠키 SameSite=Lax → None·Partitioned (프론트·백엔드 분리 배포에서 새로고침 시 로그아웃 해결) |

> 표기: **[결정]** 도메인 정의서·PRD에 이미 정해진 내용 / **[가정]** 이 문서에서 제안한 내용(근거 한 줄 포함, 확인 필요).
> 원칙 ID: P(공통) / L(의존성·레이어) / N(네이밍) / T(테스트·품질) / S(설정·보안·운영). 규칙·요구사항 본문은 복사하지 않고 BR/FR/NFR/R/UC ID로만 참조한다.

### 참조 문서
| 문서 | 위치 | 용도 |
|---|---|---|
| 도메인 정의서 | `docs/1-domain-definition.md` | 용어집(2장), 바운디드 컨텍스트(3장), BR-xx, UC-xx |
| PRD | `docs/2-prd.md` | FR/NFR, 우선순위, 기술 제약(7장), 출시 판정(8장), 리스크 R-xx(9장) |
| 사용자 시나리오 | `docs/3-user-scenario.md` | SC-xx (수동 테스트 체크리스트 원천) |
| 와이어프레임 | `docs/4-wireframes.md` | WF-xx (프론트 페이지 단위) |

## 1. 공통 최상위 원칙

| ID | 원칙 | 근거 |
|---|---|---|
| P-01 | **단순함 우선(YAGNI).** P0 범위에 필요한 코드만 만든다. 추상화·설정 옵션·"나중을 위한" 계층은 두 번째 사용처가 생길 때 만든다. 새 라이브러리는 이미 있는 것·표준 API로 안 될 때만 추가한다. | PRD 7장 1인·2일·예산, R-01 |
| P-02 | **도메인 규칙의 단일 출처는 백엔드 `src/domain/`이다.** 반복 전개, 진행 상태 판정, 기간(종일) 변환, 목록 필터·정렬은 이곳에서만 계산하고, 프론트(및 향후 모바일)는 API가 준 값(`progressStatus`, `occurrences`)을 그대로 표시한다. (아래 결정 표 참조) | PRD 7장 전제, BR-13, BR-24, BR-27, BR-29~BR-34, BR-36, BR-40 |
| P-03 | **서버가 진실의 원천이다.** 권한·입력 검증·상태 전이는 서버가 판정한다. 프론트의 버튼 숨김·입력 힌트는 UX일 뿐 보안 수단이 아니다. | NFR-07, NFR-08, FR-42 ② |
| P-04 | **권한은 요청 시점 DB 상태로 판정한다.** 토큰에는 사용자 ID만 넣고 권한·공유 정보를 넣거나 캐시하지 않는다. | NFR-13, NFR-16, BR-22b |
| P-05 | **API는 클라이언트 중립이다.** 웹 전용 전제(쿠키 전용 인증, 화면 단위 응답, HTML 반환)를 두지 않는다. 응답은 리소스 단위 JSON이다. | PRD 7장 확장 전제, NFR-15 |
| P-06 | **파생값은 저장하지 않는다.** 진행 상태·일정 발생은 계산하고, 반복 일정은 1행으로 저장한다. | BR-12, 도메인 정의서 6.2 |
| P-07 | **시각은 절대 시각으로 저장하고, 변환은 경계에서 한 번만 한다.** 입력(로컬 날짜·시간 + 타임존)→UTC 변환과 사용자 타임존 기준 판정은 서버 `domain/`에서, 표시 포맷만 프론트에서 한다. | BR-36, BR-37, NFR-09 |
| P-08 | **코드 이름은 도메인 용어집을 따른다.** 같은 개념에 다른 단어를 쓰지 않는다(매핑은 N-03). | 도메인 정의서 2장 |
| P-09 | **문서 ID로 추적한다.** 규칙을 구현한 함수·테스트·커밋에 해당 BR/FR/NFR ID를 남긴다(N-08, N-09). | PRD 10장 추적표 |

**P-02 결정: 규칙 계산 위치**

| 대안 | 장점 | 비용 |
|---|---|---|
| **A. 서버에서만 계산 (채택)** | 단일 구현, 모바일 앱 재구현 불필요, 필터·정렬(BR-24, BR-27)과 권한 조회가 같은 곳 | 캘린더 이동마다 API 왕복(NFR-03 p95 500ms 안에서 수용), 오프라인 표시 불가(범위 밖) |
| B. 클라이언트에서만 계산 | 왕복 감소 | 모바일 앱이 같은 규칙을 다시 구현 → 판정 불일치(PRD 7장이 막으려는 문제) |
| C. 공유 패키지로 양쪽 실행 | 즉시 반응 | 모노레포 워크스페이스·빌드 설정 비용, 2일 제약에 과함 |

## 2. 의존성 / 레이어 원칙

### 2.1 백엔드

```mermaid
flowchart LR
    R[routes] --> C[controller] --> S[service] --> RP[repository] --> DB[(PostgreSQL)]
    S --> D[domain<br/>순수 함수]
    C --> SC[schema<br/>입력 검증]
```

| ID | 원칙 | 근거 |
|---|---|---|
| L-01 | 호출 방향은 `routes → controller → service → repository → DB` 한 방향이다. 역방향·계층 건너뛰기(controller→repository) 금지. | - |
| L-02 | `routes`는 경로·미들웨어 연결만, `controller`는 입력 검증(schema)·service 호출·응답 변환만 한다. **`req`/`res`/`express`는 controller와 `http/`에서만 import한다.** | - |
| L-03 | `service`는 유스케이스·권한 판정·트랜잭션 경계를 맡는다. HTTP 상태 코드를 모르고, 실패는 `AppError(code)`로 던진다(상태 매핑은 에러 미들웨어). | BR-35·BR-03·NFR-14 rotation은 한 트랜잭션 |
| L-04 | `repository`만 SQL과 `pg`를 안다. 비즈니스 판단을 하지 않고, SQL은 파라미터 바인딩만 쓴다. | NFR-08 |
| L-05 | **사용자 데이터를 다루는 repository 함수는 `userId`를 필수 인자로 받아 WHERE 조건에 넣는다**(예: `WHERE id = $1 AND owner_id = $2`). ID만으로 조회·변경하는 함수를 만들지 않는다. | NFR-07, R-05 |
| L-06 | 열람 가능한 일정(내 일정 + '승인됨' 공유의 공유 카테고리 일정)은 **단일 repository 함수 하나**로만 조회하고, 목록·캘린더·상세가 모두 이것을 쓴다. | BR-19, R-04, FR-42 |
| L-07 | `domain/`은 순수 함수다. express·pg·`process.env`·`Date.now()`를 쓰지 않고 `now`·`timeZone`을 인자로 받는다. domain은 다른 어떤 계층도 import하지 않는다. | BR-10, T-02 |
| L-08 | 모듈 간 의존은 `scheduling → sharing → identity` 한 방향이며, 다른 모듈의 **service만** 호출한다(repository 직접 import 금지). 순환이 생기면 설계를 고친다. | 도메인 정의서 3장 |
| L-09 | 위 방향에 따라 BR-35(카테고리 삭제 시 공유 정리)는 scheduling service가 sharing service를 같은 트랜잭션으로 호출한다. sharing은 scheduling 코드를 import하지 않고, 카테고리 소유 확인은 자기 repository의 읽기 SQL로 한다. 여러 컨텍스트를 묶는 회원 탈퇴(BR-45, P2)는 그때 최상위 `account` 모듈로 둔다. | BR-35, BR-45, FR-03 |
| L-10 | 인증 미들웨어는 회원가입·로그인·토큰 재발급·로그아웃을 제외한 모든 라우트에 적용하고, `req.userId`만 설정한다. | BR-01, FR-01 ② |

### 2.2 프론트엔드

```mermaid
flowchart LR
    P[pages] --> F[features] --> CM[components]
    F --> A[api] 
    F --> LB[lib]
    P --> CM
```

| ID | 원칙 | 근거 |
|---|---|---|
| L-11 | 방향은 `pages → features → components / api / lib`이다. `components`는 도메인·API를 모르는 표시 전용이며 features·api를 import하지 않는다. | - |
| L-12 | `pages`는 WF 화면 단위 조립만 한다. 다른 feature의 코드는 그 feature 폴더의 `index.ts`가 내보낸 것만 import하고, feature 간 순환은 금지한다. | WF-xx |
| L-13 | **`fetch`는 `api/client.ts` 한 곳에서만 호출한다.** 여기서 Bearer 헤더, `X-Timezone` 헤더, `credentials: 'include'`, 401 시 재발급 1회 후 원요청 재시도를 처리한다. | R-09, NFR-09, NFR-15 |
| L-14 | 프론트는 BR 계산(진행 상태, 반복 전개, 필터·정렬 결과)을 재구현하지 않는다. 허용 예외: 표시 포맷(Intl), 공유자 색 할당(BR-28, `lib/sharerColor.ts` 한 곳), 드래그 이동량 계산(FR-35, 서버가 재검증), 입력 길이 힌트(서버가 최종 판정). | P-02, P-03 |
| L-15 | 캘린더 UI 라이브러리는 `features/calendar/CalendarView.tsx` **한 파일에서만** import한다. 라이브러리를 바꾸거나 월뷰 직접 구현으로 축소(R-06)해도 이 파일만 바뀐다. | PRD 7장, R-06 |
| L-16 | Access Token은 `features/auth`의 메모리 상태에만 둔다(localStorage·sessionStorage 금지). 전역 상태 라이브러리는 쓰지 않고 인증만 React Context로 둔다. | NFR-15, P-01 |

## 3. 코드 / 네이밍 원칙

| ID | 원칙 |
|---|---|
| N-01 | **파일·디렉토리:** 디렉토리는 소문자 kebab-case. 백엔드 파일은 `<엔티티>.<계층>.ts`(예: `schedule.service.ts`, `share-request.repository.ts`). 프론트 컴포넌트는 `PascalCase.tsx`, 훅은 `useXxx.ts`, 그 밖은 `camelCase.ts`. 테스트는 `<대상>.test.ts`. |
| N-02 | **코드:** 변수·함수 camelCase, 타입·컴포넌트 PascalCase, 상수 UPPER_SNAKE_CASE. 함수는 동사로 시작(`findVisibleSchedules`, `expandOccurrences`), boolean은 `is/has` 접두. |
| N-03 | **용어 매핑:** 아래 표 외의 동의어(event, task, todo, follower, viewer 등)를 쓰지 않는다. `owner`는 소유자 의미로만 쓴다(공유자에 쓰지 않음). |
| N-04 | **열거값:** 저장·API 값은 영문 UPPER_SNAKE_CASE, 한국어 라벨은 프론트 `lib/labels.ts`에서만 붙인다. |
| N-05 | **DB:** 테이블은 snake_case 복수형, 컬럼은 snake_case. PK는 `id`(uuid, 기본값 `gen_random_uuid()`) [가정: PostgreSQL 13+ 내장 UUID v4, 순번 노출 없음], FK는 `<엔티티>_id`, 절대 시각은 `<이름>_at`(timestamptz), boolean은 `is_<이름>`. 상태값은 text + CHECK 제약. |
| N-06 | **API:** `/api/v1/<kebab-case 복수 리소스>`. 상태 전이는 `POST /<리소스>/:id/<동사>`. JSON 필드·쿼리 파라미터는 camelCase, 복수 값은 파라미터 반복(`status=OVERDUE&status=IN_PROGRESS`). 시각은 ISO 8601 UTC(`...Z`), 날짜는 `YYYY-MM-DD`. |
| N-07 | **에러 코드:** `UPPER_SNAKE_CASE`의 `<대상>_<사유>`. 응답 형식은 `{ "error": { "code": "...", "message": "..." } }`로 통일. 타인 소유·열람 불가 리소스는 존재 여부를 숨기려 **404 `*_NOT_FOUND`**, 열람은 되지만 변경 불가인 공유 일정은 **403 `SCHEDULE_READ_ONLY`**. |
| N-08 | 규칙을 구현한 함수에는 `// BR-40` 형태로 ID 한 줄 주석, 테스트 이름은 ID로 시작(`'BR-40 매월 31일 반복은 30일까지인 달을 건너뛴다'`). |
| N-09 | 커밋 메시지는 `<유형>(<ID>): <요약>` (예: `feat(FR-40): 공유 요청 API`). |

**N-03 용어 매핑 (도메인 정의서 2장)**

| 용어 | 코드 (TS) | DB / API |
|---|---|---|
| 사용자 / 로그인 아이디 / 표시 이름 | `user` / `loginId` / `displayName` | `users` / `login_id` / `display_name` |
| 소유자 | `ownerId` | `owner_id` |
| 카테고리 / 기본 카테고리 | `category` / `isDefault` | `categories` / `is_default` |
| 일정 / 제목 / 메모 | `schedule` / `title` / `memo` | `schedules`, `/schedules` |
| 기간 (시작·종료 일시, 종일) | `period.start` / `period.end` / `isAllDay` | `start_at` / `end_at` / `is_all_day` |
| 반복 규칙 (주기, 종료일) | `recurrence.frequency` / `recurrence.until` | `recurrence_frequency` / `recurrence_until`(date) |
| 일정 발생 | `occurrence` | (저장 안 함) `/occurrences` |
| 완료 표시 | `isCompleted` | `is_completed` |
| 진행 상태 | `progressStatus`: `NOT_STARTED`(시작 전) / `IN_PROGRESS`(진행 중) / `COMPLETED`(완료) / `OVERDUE`(지연) | (저장 안 함) |
| 공유자 / 구독자 | `sharer` / `subscriber` | `sharer_id` / `subscriber_id` |
| 공유 요청 / 요청 메시지 | `shareRequest` / `message` | `share_requests`, `/share-requests` / `message` |
| 공유 카테고리 | `sharedCategoryIds` | `share_request_categories` |
| 공유 요청 상태 | `REQUESTED`(요청됨) / `APPROVED`(승인됨) / `REJECTED`(거절됨) / `CANCELED`(취소됨) / `STOPPED`(공유중지됨) / `UNSUBSCRIBED`(구독해지됨) | `status` |
| 승인 / 거절 / 요청 취소 / 공유 중지 / 구독 해지 | `approve` / `reject` / `cancel` / `stop` / `unsubscribe` | `POST /share-requests/:id/approve` 등 |
| 반복 주기 | `YEARLY` / `MONTHLY` / `WEEKLY` / `DAILY` | 동일 |
| Refresh Token | `refreshToken` | `refresh_tokens` (`token_hash`, `client_type`, `expires_at`, `revoked_at`) |

**N-06 API 경로 예 (P0 중심)**

| 경로 | 용도 |
|---|---|
| `POST /api/v1/auth/signup` · `login` · `refresh` · `logout` | FR-01 (Refresh Token 쿠키 Path=`/api/v1/auth`, S-04) |
| `GET/POST /api/v1/categories`, `PATCH/DELETE /api/v1/categories/:id` | FR-02 |
| `GET/POST /api/v1/schedules`, `GET/PATCH/DELETE /api/v1/schedules/:id` | FR-10~FR-13, FR-20~FR-25 (완료 토글은 `PATCH {isCompleted}`) |
| `GET /api/v1/occurrences?from=&to=` | FR-30~FR-32, FR-34 (목록과 같은 필터 파라미터) |
| `GET/POST /api/v1/share-requests`, `POST /api/v1/share-requests/:id/{approve,reject,cancel,stop,unsubscribe}` | FR-40~FR-44 |

## 4. 테스트 / 품질 원칙

| ID | 원칙 | 근거 |
|---|---|---|
| T-01 | **자동 테스트는 세 군데만 필수다:** ① domain 단위 테스트 ② 권한 API 테스트 ③ 인증 흐름 API 테스트. 그 외(단순 CRUD, 프론트 컴포넌트)는 P0에서 자동 테스트하지 않는다. | PRD 1.2 2일 제약 |
| T-02 | domain 단위 테스트는 표 기반(입력·`now`·`timeZone`·기대값)으로 쓴다. 최소 범위: 반복 주기 4종 × 월말(31일)·윤년(2월 29일) 건너뛰기, 종료일 이후 회차 없음, 조회 범위 밖 미전개, 진행 상태 4종과 경계(시작 시각 = now, 종료 시각 = now), 종일 일정 경계, 반복 일정 판정. | R-02, BR-13, BR-29~BR-34, BR-36, BR-39, BR-40, NFR-04 |
| T-03 | **권한 API 테스트(출시 판정 필수):** 사용자 B의 일정·카테고리·공유 요청 ID로 A가 조회·수정·삭제·완료 호출 → 404, 공유 일정 수정·삭제·완료·기간 변경 → 403, 공유 중지·구독 해지 직후 같은 Access Token으로 조회 → 404, 타인 카테고리 ID로 일정 등록 → 거부, 토큰 없이 보호 API → 401. | PRD 8장 출시 판정, NFR-07, NFR-16, R-05, SC-04 E2 등 |
| T-04 | 인증 흐름 테스트: 재발급 시 새 Refresh Token 발급·이전 토큰 사용 불가(rotation), 로그아웃 후 재발급 불가. | FR-01 ④⑤, NFR-14 |
| T-05 | API 테스트는 별도 테스트 DB(`DATABASE_URL`)에 마이그레이션을 적용해 실행하고, 각 테스트가 자기 사용자를 새로 만든다(공유 픽스처 없음). `app.ts`를 임의 포트로 띄워 내장 `fetch`로 호출한다. | - |
| T-06 | 프론트와 나머지 P0 인수 조건은 사용자 시나리오(SC-xx) 기반 수동 체크리스트로 확인하고, 폭 360 / 768 / 1024px에서 각각 점검한다. | PRD 8장 Day 2, NFR-01, NFR-02 |
| T-07 | `npm run check`(lint + format 검사 + 타입 검사 + 테스트)가 통과해야 배포한다. 도구: ESLint + Prettier, `tsc --noEmit` [가정: 표준 조합, 설정 최소]. | - |
| T-08 | domain·권한 관련 버그를 고치면 재현 테스트를 먼저 추가한다. | R-02, R-05 |

- 테스트 러너: Node 내장 `node:test` [가정: 의존성 0, Node 26 기본 제공].

## 5. 설정 / 보안 / 운영 원칙

| ID | 원칙 | 근거 |
|---|---|---|
| S-01 | `process.env`는 `src/config.ts` 한 곳에서만 읽고, 시작 시 필수 값 누락·형식 오류면 즉시 종료한다. 로컬은 Node 내장 `--env-file=.env`를 쓴다(dotenv 불필요). | P-01 |
| S-02 | 비밀(`.env`)은 커밋하지 않고, 키 이름만 담은 `.env.example`을 커밋한다. 운영 값은 호스팅의 환경변수 설정에 둔다. 백엔드 필수 키: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `CORS_ORIGIN`, `PORT`, `NODE_ENV`. 선택 키(기본값 있음): `ACCESS_TOKEN_TTL_SECONDS`(900), `REFRESH_TOKEN_TTL_DAYS`(14). 프론트는 `VITE_API_BASE_URL`만 두며 비밀을 넣지 않는다(번들에 노출됨). | NFR-13 |
| S-03 | Access Token: HS256, 서명 키는 32바이트 이상 무작위 값, 검증 시 알고리즘 고정, 페이로드는 `sub`(사용자 ID)·`exp`만. 서명 키 교체 = 전체 재로그인으로 감수한다. | NFR-06, NFR-13 |
| S-04 | Refresh Token: `crypto.randomBytes(32)` 무작위 값, DB에는 SHA-256 해시만 저장(고엔트로피라 bcrypt 불필요), 재발급은 한 트랜잭션에서 폐기+발급. 웹 쿠키는 HttpOnly·Secure·SameSite=None·Partitioned(분리 배포로 교차 사이트 요청이므로), **Path=`/api/v1/auth`**(재발급과 로그아웃 모두 쿠키를 받아야 하므로). 서버는 쿠키와 본문 둘 다에서 받는다. 재사용 감지는 P1. | NFR-14, NFR-15, NFR-16, FR-01 ⑤ |
| S-05 | 비밀번호는 bcrypt(cost 12)로만 저장한다 [가정: NFR-05 허용 방식 중 설정이 가장 단순]. | NFR-05 |
| S-06 | CORS는 `CORS_ORIGIN` 하나만 허용하고 `credentials: true`. 와일드카드 금지. | PRD 7장 |
| S-07 | 운영은 HTTPS만 허용한다. 프록시 뒤에서는 `trust proxy`를 설정해 Secure 쿠키가 동작하게 한다. | NFR-06 |
| S-08 | 모든 body·query·params는 controller에서 schema로 검증한다(BR 길이·필수 규칙 포함, 알 수 없는 필드 제거). 정렬 컬럼 등 SQL에 들어가는 식별자는 화이트리스트로만 매핑한다. 캘린더 전개 범위는 최대 42일로 제한한다. | NFR-04, NFR-08, BR-27 |
| S-09 | 핵심 불변식은 DB 제약으로도 막는다: 카테고리 이름 사용자 내 유일(BR-04), 사용자당 기본 카테고리 1개(BR-03), 같은 구독자→공유자 활성 요청 1건 부분 유니크 인덱스(BR-17), `end_at >= start_at` CHECK(BR-07b), 자기 자신 요청 금지 CHECK(BR-16). | NFR-08 |
| S-10 | 500 응답에는 스택·SQL을 넣지 않고 `INTERNAL_ERROR`만 준다. 상세는 서버 로그에만 남긴다. | - |
| S-11 | 로그는 stdout JSON 한 줄(requestId, userId, method, path, status, 소요 ms)로 남긴다. **비밀번호, 토큰, `Authorization`·`Cookie` 헤더, 인증 API 요청 본문, 일정 제목·메모·요청 메시지는 로그에 남기지 않는다.** | NFR-05 |
| S-12 | 스키마 변경은 `backend/migrations/NNN_<설명>.sql` 전진 전용 파일로만 하고, 배포 시 앱 시작 전에 적용한다. 운영 DB 수동 변경 금지. 적용 기록은 `schema_migrations` 테이블에 남기는 작은 스크립트로 처리한다 [가정: 라이브러리 없이 수십 줄]. | - |
| S-13 | DB 세션 타임존은 UTC, 시각 컬럼은 timestamptz만 쓴다. 사용자 타임존은 모든 요청의 `X-Timezone`(IANA 이름) 헤더로 받고 서버가 유효성을 검증한다. | BR-37, NFR-09 |
| S-14 | 로그인 실패 제한(P1)은 단일 서버 전제이므로 메모리 카운터로 구현한다(`shortcut: 다중 인스턴스가 되면 DB/공유 저장소로 이동`). | NFR-08, NFR-11 |
| S-15 | 백업·가용성은 NFR-11 [가정]을 그대로 따른다(이 문서에서 추가 결정 없음). | NFR-11, R-08 |
| S-16 | `package-lock.json`을 커밋하고 배포는 `npm ci`로 한다. | - |

## 6. 디렉토리 구조

### 6.1 저장소 최상위: 단일 저장소, 독립 패키지 2개 [가정]

```
mycalendar/
├─ docs/            # 기획·설계 문서 (1~5)
├─ prompt/          # 원 요구사항·지시서
├─ backend/         # Express API 서버 (독립 package.json, 별도 서버 배포)
├─ frontend/        # React 웹 앱 (독립 package.json, 별도 서버 배포)
├─ .gitignore       # node_modules, .env, dist
└─ README.md        # 로컬 실행 방법
```

| 대안 | 판단 |
|---|---|
| **단일 저장소 + 독립 폴더 2개, 워크스페이스 없음 (채택)** | 규칙 코드가 서버에만 있어(P-02) 공유 패키지가 필요 없다. 문서·코드가 한 곳에 있어 ID 추적이 쉽다. 비용: API 타입을 `frontend/src/api/types.ts`에 손으로 맞춘다 |
| npm 워크스페이스 + `shared/` 패키지 | 타입 공유 가능하나 빌드·경로 설정이 늘어난다. 프론트가 규칙을 실행해야 할 때(대안 C)만 의미 있음 |
| 저장소 2개 | 1인 개발에서 문서·변경 추적이 흩어진다 |

공통 언어·실행 [가정]: TypeScript. 백엔드는 Node 26 내장 타입 제거로 `.ts`를 빌드 없이 실행한다(→ `enum`·파라미터 프로퍼티 등 비삭제 문법 금지, `tsconfig`의 `erasableSyntaxOnly`·`allowImportingTsExtensions`, import에 `.ts` 확장자 명시). 프론트는 Vite로 빌드한다.

### 6.2 백엔드

```
backend/
├─ package.json
├─ tsconfig.json
├─ .env.example
├─ migrations/                  # 001_init.sql 처럼 번호순 SQL (S-12)
├─ scripts/
│  └─ migrate.ts                # migrations 적용 스크립트
├─ src/
│  ├─ server.ts                 # 진입점: config 로드 후 listen
│  ├─ app.ts                    # express 앱 조립(cors, json, 라우터, 에러 핸들러). 테스트가 재사용
│  ├─ config.ts                 # 환경변수 단일 진입점 (S-01)
│  ├─ db.ts                     # pg Pool, withTransaction(fn)
│  ├─ http/                     # 공통 HTTP: auth 미들웨어(L-10), 에러 핸들러·AppError(N-07), 요청 로그(S-11)
│  ├─ domain/                   # ★ 규칙 단일 출처(P-02). 순수 함수, I/O 없음 (L-07)
│  │  ├─ period.ts              # 로컬 날짜·시간+타임존 → 절대 시각, 종일 (BR-07b, BR-36, BR-37)
│  │  ├─ recurrence.ts          # 회차 전개·범위 내 존재 여부 (BR-11, BR-13, BR-39, BR-40, BR-47, NFR-04)
│  │  ├─ progress-status.ts     # 진행 상태 판정 (BR-10, BR-29~BR-34)
│  │  ├─ schedule-filter.ts     # 필터 조합·정렬 (BR-24, BR-26, BR-27)
│  │  └─ share-status.ts        # 공유 요청 상태 전이 표 (도메인 정의서 6.1, BR-41)
│  └─ modules/                  # 바운디드 컨텍스트 = 모듈 (L-08: scheduling → sharing → identity)
│     ├─ identity/              # 회원가입·로그인·토큰 (FR-01)
│     │  ├─ auth.routes.ts / auth.controller.ts / auth.service.ts / auth.schema.ts
│     │  ├─ user.repository.ts
│     │  └─ refresh-token.repository.ts
│     ├─ scheduling/            # 카테고리·일정·발생 (FR-02, FR-10~FR-13, FR-20~FR-36)
│     │  ├─ category.{routes,controller,service,repository,schema}.ts
│     │  └─ schedule.{routes,controller,service,repository,schema}.ts   # 열람 가능 일정 조회 함수 포함 (L-06)
│     └─ sharing/               # 공유 요청 수명주기 (FR-40~FR-45)
│        └─ share-request.{routes,controller,service,repository,schema}.ts
└─ test/
   ├─ domain/                   # T-02: recurrence.test.ts, progress-status.test.ts, period.test.ts
   └─ api/                      # T-03·T-04: authorization.test.ts, auth.test.ts
```

라이브러리 [가정, 최소]: `express`, `pg`(node-postgres, ORM 없이 SQL 직접 — L-04·NFR-08을 그대로 드러냄), `zod`(schema 검증), `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`. 날짜·타임존 계산은 Node 26 표준 `Temporal` [가정: 기본 활성. 아니면 `luxon` 하나로 대체하고 `domain/` 안에서만 import].

### 6.3 프론트엔드

```
frontend/
├─ package.json
├─ vite.config.ts
├─ index.html
├─ .env.example                 # VITE_API_BASE_URL
└─ src/
   ├─ main.tsx                  # 진입점
   ├─ App.tsx                   # 라우터, 보호 라우트(비로그인 → WF-01)
   ├─ pages/                    # WF 화면 조립만 (L-12)
   │  ├─ LoginPage.tsx (WF-01), SignupPage.tsx (WF-02)
   │  ├─ ScheduleListPage.tsx (WF-03), CalendarPage.tsx (WF-04·05)
   │  ├─ ScheduleFormPage.tsx (WF-06), ScheduleDetailPage.tsx (WF-07)
   │  ├─ CategoryPage.tsx (WF-08), SharingPage.tsx (WF-09~11), AccountPage.tsx (WF-12)
   ├─ features/                 # 도메인별 훅 + 도메인 컴포넌트, 외부 공개는 index.ts
   │  ├─ auth/                  # AuthProvider(메모리 토큰, L-16), useAuth
   │  ├─ schedules/             # useSchedules, ScheduleForm, ScheduleFilterPanel, ProgressBadge
   │  ├─ calendar/              # CalendarView(캘린더 라이브러리 유일 import 지점, L-15), useOccurrences
   │  ├─ categories/            # useCategories, CategoryEditor
   │  └─ sharing/               # useShareRequests, ShareRequestForm, ApproveDialog
   ├─ components/               # 도메인 모르는 공용 UI: Layout(WF-00), ConfirmDialog, Toast, ErrorState(WF-13)
   ├─ api/
   │  ├─ client.ts              # 유일한 fetch 지점 (L-13)
   │  ├─ types.ts               # API 요청·응답 타입 (백엔드 schema와 수동 일치)
   │  └─ auth.ts, categories.ts, schedules.ts, occurrences.ts, shareRequests.ts
   ├─ lib/                      # 순수 표시 유틸: datetime.ts(Intl 포맷·브라우저 타임존), labels.ts(N-04), sharerColor.ts(BR-28)
   └─ styles/                   # 전역 CSS, 브레이크포인트 768/1024 (NFR-01)
```

라이브러리 [가정, 최소]: Vite(React 19 표준 빌드), `react-router`(화면 라우팅). 스타일은 Vite 내장 CSS Modules로 별도 라이브러리 없이. 서버 상태 캐시·전역 상태 라이브러리는 쓰지 않는다(P-01). 캘린더 UI 라이브러리는 Day 1 호환성 확인(R-06) 결과로 정한다.

## 7. 미결 사항

| ID | 질문 | 제안 | 영향 |
|---|---|---|---|
| PQ-01 | 종일 일정·반복 전개의 기준 타임존: 공유자와 구독자의 타임존이 다르면 종일 일정의 날짜와 "매월 31일" 회차가 어느 타임존 기준인가? (BR-36·BR-37은 조회자 기준만 규정) | 등록 시 `X-Timezone`을 일정에 함께 저장(`schedules.time_zone`)해 종일·반복의 기준으로 쓰고, 표시만 조회자 타임존으로 변환 | `domain/period.ts`, `recurrence.ts`, 스키마 |
| PQ-02 | 회원 탈퇴(BR-45) 시 `users` 행을 지우는가, 탈퇴 표시만 하는가? (BR-44가 "탈퇴한 사용자"를 언급) | P2(FR-03) 착수 시 결정. 그 전까지 FK는 `ON DELETE CASCADE` 없이 둔다 | `account` 모듈, 스키마 |
| PQ-03 | 이 문서의 [가정] 라이브러리(TypeScript, pg, zod, jsonwebtoken, bcrypt, Vite, react-router, Temporal) 승인 | 승인 시 [확정]으로 전환 | 6장 |
