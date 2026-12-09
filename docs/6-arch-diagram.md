# MyCalendar 기술 아키텍처 다이어그램 (초안)

| 항목 | 내용 |
|------|------|
| 문서 버전 | v0.1 |
| 상태 | 초안 |
| 최종 수정일 | 2026-12-08 |

### 변경 이력

| 버전 | 일자 | 작성자 | 변경 내용 |
|------|------|--------|-----------|
| v0.1 | 2026-12-08 | | 최초 작성 (초안) |

> 표기: **[결정]** 도메인 정의서·PRD·구조 설계 원칙에 이미 정해진 내용 / **[가정]** 이 문서에서 새로 정한 내용(근거 한 줄 포함, 확인 필요).
> 이 문서는 구조와 흐름만 그린다. 규칙·요구사항 본문은 복사하지 않고 BR/FR/NFR/UC/원칙 ID로만 참조한다. 다이어그램은 구조 설계 원칙(`5-project-principle.md`)과 어긋나면 안 되며, 어긋나면 원칙 문서가 우선한다.

### 참조 문서
| 문서 | 위치 | 용도 |
|---|---|---|
| 도메인 정의서 | `docs/1-domain-definition.md` | 바운디드 컨텍스트(3장), BR-xx, 상태 모델(6장), UC-xx |
| PRD | `docs/2-prd.md` | FR/NFR(특히 NFR-06, NFR-13~16), 기술 제약·전제(7장) |
| 사용자 시나리오 | `docs/3-user-scenario.md` | SC-xx |
| 와이어프레임 | `docs/4-wireframes.md` | WF-xx |
| 구조 설계 원칙 | `docs/5-project-principle.md` | P/L/N/T/S 원칙, 디렉토리 구조(6장) |

## 1. 개요

| 항목 | 내용 |
|---|---|
| 목표 | 2일·1인 MVP를 가장 적은 구성요소로 운영하면서, 향후 모바일 앱이 같은 API를 쓸 수 있게 한다 (PRD 1.2, 7장) |
| 구성요소 | 웹 SPA, API 서버 1개, PostgreSQL 1개. 그 밖의 구성요소(캐시, 큐, 로드밸런서 등)는 두지 않는다 (P-01) |
| 핵심 결정 | 규칙 계산은 서버 `backend/src/domain/`에서만 한다(P-02). 권한은 요청 시점 DB 상태로 판정한다(P-04). 인증은 JWT Access 15분 + Refresh 14일 rotation이다(NFR-06, NFR-13, NFR-14) |

다이어그램 목록

| 번호 | 종류 | 제목 |
|---|---|---|
| D-1 | flowchart | 시스템 구성도 |
| D-2 | flowchart | 백엔드 레이어·모듈 구조도 |
| D-3 | sequenceDiagram | Access Token 만료 → 재발급(rotation) → 원요청 재시도 |
| D-4 | sequenceDiagram | 캘린더 기간 조회 (열람 가능 일정 → 회차 전개·진행 상태) |
| D-5 | sequenceDiagram | 공유 요청 → 승인(카테고리 선택) → 공유 일정 열람 |
| D-6 | sequenceDiagram | 드래그 앤 드롭 기간 변경 (소유자 확인, 공유 일정 403) |

## 2. 시스템 구성도 (D-1)

```mermaid
flowchart LR
    U["사용자 브라우저<br/>React 19 SPA"]
    M["모바일 앱 (향후)"]
    FE["프론트엔드 서버<br/>정적 파일 (Vite 빌드)"]
    API["API 서버<br/>Node.js 26 + Express"]
    DB[("PostgreSQL 18")]

    FE -->|"HTML·JS 전달"| U
    U -->|"HTTPS JSON<br/>Bearer Access Token<br/>Refresh Token은 HttpOnly 쿠키"| API
    M -.->|"HTTPS JSON<br/>Bearer Access Token<br/>Refresh Token은 본문"| API
    API -->|"SQL (pg, 파라미터 바인딩)"| DB

    classDef future stroke-dasharray: 5 5
    class M future
```

| 구성요소 | 책임 | 근거 |
|---|---|---|
| 프론트엔드 서버 | 빌드된 SPA 정적 파일만 제공. 비밀 없음(`VITE_API_BASE_URL`만) | PRD 7장 [결정], S-02 |
| 사용자 브라우저 (SPA) | 화면 표시·입력. Access Token은 메모리, Refresh Token은 HttpOnly 쿠키. 규칙 계산 없이 API 결과(`progressStatus`, `occurrences`)를 표시 | NFR-15, L-14, L-16 |
| 모바일 앱 (향후, 점선) | 같은 API 사용. 두 토큰을 응답 본문으로 받아 OS 보안 저장소에 보관 | PRD 7장 [결정], NFR-15 |
| API 서버 | 인증, 입력 검증, 권한 판정, 규칙 계산(`domain/`), DB 접근. 단일 인스턴스 | P-02, P-03, NFR-11 |
| PostgreSQL | 사용자·카테고리·일정(반복도 1행)·공유 요청·Refresh Token 해시 저장. 진행 상태·회차는 저장하지 않음 | P-06, NFR-14 |

- 배포: 단일 저비용 호스팅(서버 1대 + 관리형/자체 PostgreSQL 1개), 일 1회 백업 [가정] (PRD 7장, NFR-11 그대로). 프론트와 API는 서로 다른 서버 [결정].
- 웹 쿠키가 차단되지 않도록 같은 상위 도메인의 서브도메인(app.·api.)을 쓰거나 프론트 호스팅의 `/api` 프록시를 쓴다 [확정, PRD 7장]. 둘 중 무엇을 쓸지는 배포 시 선택(9장 AQ-02). 서브도메인 방식이면 CORS는 프론트 출처 하나 + credentials 허용(S-06).
- 운영은 HTTPS만 허용한다(NFR-06, S-07).

## 3. 백엔드 레이어·모듈 구조도 (D-2)

`5-project-principle.md` 2.1(L-01~L-10)과 6.2 디렉토리 구조를 한 장으로 합친 그림이다.

```mermaid
flowchart TB
    REQ["HTTP 요청"] --> MW["http/<br/>인증 미들웨어 (JWT 검증 → req.userId)<br/>에러 핸들러 (AppError → 상태 코드)"]
    MW --> R

    subgraph MOD["modules/ (identity · scheduling · sharing 각각 같은 계층)"]
        R["routes"] --> C["controller"] --> S["service<br/>유스케이스·권한·트랜잭션"] --> RP["repository<br/>SQL만"]
        C --> SC["schema<br/>입력 검증 (zod)"]
    end

    S --> D["domain/<br/>순수 함수 (now·timeZone 인자)"]
    RP --> DB[("PostgreSQL 18")]

    subgraph DEP["모듈 간 의존 방향 (service만 호출)"]
        SCH["scheduling"] --> SHR["sharing"] --> IDN["identity"]
    end
```

| 요소 | 책임 | 원칙 |
|---|---|---|
| `http/` | 인증 미들웨어(회원가입·로그인·재발급·로그아웃 제외 전 라우트), 에러 응답 형식, 요청 로그 | L-10, N-07, S-10, S-11 |
| routes → controller → service → repository | 한 방향 호출, 계층 건너뛰기 금지. `req`/`res`는 controller와 `http/`에서만 | L-01~L-04 |
| repository | 사용자 데이터 함수는 `userId` 필수 인자. 열람 가능 일정은 단일 함수로만 조회 | L-05, L-06 |
| `domain/` | `period.ts`, `recurrence.ts`, `progress-status.ts`, `schedule-filter.ts`, `share-status.ts`. I/O 없음, 다른 계층 import 금지 | P-02, L-07 |
| 모듈 | identity(FR-01) / scheduling(FR-02, FR-10~FR-36) / sharing(FR-40~FR-45) = 도메인 정의서 3장 바운디드 컨텍스트 | L-08, L-09 |

- `config.ts`(환경변수 단일 진입점, S-01), `db.ts`(pg Pool, `withTransaction`)는 모든 모듈이 쓰는 기반 파일이라 그림에서 생략했다.
- 프론트엔드 내부 구조(`pages → features → components / api / lib`)는 원칙 문서 2.2 그림을 그대로 쓴다. 이 문서에서 다시 그리지 않는다.

## 4. 주요 흐름 (시퀀스)

공통 사항
- 아래 시퀀스의 서비스·리포지토리 함수명은 `5-project-principle.md`에 나온 이름(`findVisibleSchedules`, `expandOccurrences`)을 빼면 설명용 예시다.
- 모든 보호 API 요청에는 `Authorization: Bearer <Access Token>`과 `X-Timezone`(IANA 이름) 헤더가 붙는다(L-13, S-13). 인증 미들웨어 실패는 401이며, 그 처리는 D-3 한 곳에만 그린다.

### 4.1 Access Token 만료 → 재발급(rotation) → 원요청 재시도 (D-3)

```mermaid
sequenceDiagram
    autonumber
    participant W as 웹 SPA<br/>api/client.ts
    participant API as API 서버<br/>http 미들웨어 + identity 모듈
    participant DB as PostgreSQL

    W->>API: GET /api/v1/schedules<br/>Bearer 만료된 Access Token
    API-->>W: 401 (JWT 만료, DB 조회 없음)
    Note over W: 진행 중인 재발급이 있으면 새로 보내지 않고 그 결과를 기다린다 [가정]
    W->>API: POST /api/v1/auth/refresh<br/>Cookie refreshToken (Path=/api/v1/auth, credentials include)
    API->>DB: BEGIN
    API->>DB: SELECT refresh_tokens<br/>WHERE token_hash = SHA-256(값) AND revoked_at IS NULL AND 만료 전
    alt 유효한 Refresh Token
        API->>DB: UPDATE 이전 토큰 revoked_at = now
        API->>DB: INSERT 새 토큰 해시 (user_id, client_type, expires_at)
        API->>DB: COMMIT
        API-->>W: 200 본문 accessToken (sub, exp 15분)<br/>+ Set-Cookie 새 Refresh Token (14일)
        Note over W: 새 Access Token을 메모리(AuthProvider)에 교체
        W->>API: GET /api/v1/schedules 재시도 (새 Bearer, 1회만)
        API-->>W: 200 원래 응답
    else 없음, 만료, 이미 폐기됨
        API->>DB: ROLLBACK
        API-->>W: 401
        Note over W: 메모리 토큰을 지우고 로그인 화면(WF-01)으로 이동
    end
    Note over W,API: 모바일(향후)은 refreshToken을 요청 본문으로 보내고 응답 본문으로 받는다. 서버는 쿠키와 본문 둘 다 받는다 (S-04)
```

추적: FR-01 ④⑤ / NFR-06, NFR-13, NFR-14, NFR-15, NFR-16 / UC-01 / L-13, L-16, S-03, S-04, T-04, R-09

- 새로고침하면 메모리의 Access Token이 사라지므로, 앱 시작 시 같은 `POST /api/v1/auth/refresh`를 한 번 호출해 로그인 상태를 복원한다 [가정: FR-01 ④ "다시 로그인하지 않는다"와 L-16 메모리 보관을 함께 만족하는 가장 단순한 방법].
- 로그아웃(`POST /api/v1/auth/logout`)은 같은 쿠키 경로로 토큰을 받아 `revoked_at`을 기록하고 쿠키를 지운다(FR-01 ⑤, NFR-16).
- 재사용 감지(폐기된 토큰 재사용 시 그 사용자 토큰 전부 폐기)는 P1이며 위 `else` 분기에 추가된다(NFR-14).

### 4.2 캘린더 기간 조회 (D-4)

```mermaid
sequenceDiagram
    autonumber
    participant W as 웹 SPA<br/>features/calendar
    participant CT as schedule.controller
    participant SV as schedule.service
    participant RP as schedule.repository
    participant D as domain/
    participant DB as PostgreSQL

    W->>CT: GET /api/v1/occurrences?from=...&to=...<br/>Bearer + X-Timezone (+ P1 필터 파라미터)
    Note over W,CT: http 인증 미들웨어가 JWT 검증 후 req.userId 설정
    CT->>CT: schema 검증 (날짜 형식, 범위 최대 42일, X-Timezone 유효성, 필터 화이트리스트)
    alt 검증 실패
        CT-->>W: 400 에러 코드
    end
    CT->>SV: listOccurrences(userId, from, to, timeZone, filters)
    SV->>RP: findVisibleSchedules(userId, from, to)
    RP->>DB: 단일 SQL<br/>owner_id = userId 인 일정<br/>UNION 승인됨 공유의 공유 카테고리 일정 (subscriber_id = userId)<br/>+ 기간 후보 조건 (반복은 첫 회차·종료일로 거름)
    DB-->>RP: 일정 행 (반복 일정은 1행)
    RP-->>SV: 일정 목록 (소유 여부, 공유자 표시 이름 포함)
    SV->>D: expandOccurrences(일정, from, to, timeZone) - recurrence.ts
    D-->>SV: 범위 안 회차만 (없는 날짜는 건너뜀, 종료일 이후 없음)
    SV->>D: 진행 상태 판정(일정, now, timeZone) - progress-status.ts
    D-->>SV: progressStatus (반복은 시리즈 전체 1개 상태)
    SV->>D: 필터 조합 적용 - schedule-filter.ts
    D-->>SV: 최종 회차 목록
    SV-->>CT: occurrences
    CT-->>W: 200 occurrences (회차 기간, progressStatus, 내 일정 여부, 공유자)
    Note over W: 계산 없이 표시만. 공유자별 색은 lib/sharerColor.ts, 내 일정은 카테고리 첫 글자 아이콘
```

추적: FR-30, FR-32, FR-33, FR-34(P1), FR-42 / BR-10, BR-13, BR-19, BR-21, BR-24, BR-28, BR-34, BR-36, BR-37, BR-40 / UC-08 / NFR-03, NFR-04, NFR-07 / P-02, L-06, L-07, L-14, S-08

- 목록 조회(`GET /api/v1/schedules`, UC-07)도 같은 `findVisibleSchedules`와 같은 `domain/`을 쓰며, 회차 전개 대신 반복 일정 1행 + 기간 겹침 판정(BR-12, BR-47)만 다르다. 별도 다이어그램은 두지 않는다.
- 응답 회차에 "내 일정 여부"와 "공유자 ID·표시 이름"을 담는다 [가정: FR-33(색·공유자 이름)과 FR-42 ②(공유 일정에 수정 버튼 없음)를 프론트가 계산 없이 표시하기 위한 최소 필드]. 정확한 필드명은 `api/types.ts` 작성 시 정한다.
- 일정 시각 계산의 기준 타임존(공유자·구독자 타임존이 다를 때)은 원칙 문서 PQ-01 미결을 따른다.

### 4.3 공유 요청 → 승인(카테고리 선택) → 공유 일정 열람 (D-5)

```mermaid
sequenceDiagram
    autonumber
    participant A as 구독자 A<br/>웹 SPA
    participant B as 공유자 B<br/>웹 SPA
    participant API as API 서버<br/>sharing 모듈
    participant D as domain/<br/>share-status.ts
    participant DB as PostgreSQL

    A->>API: POST /api/v1/share-requests<br/>본문 loginId, message
    API->>API: schema 검증 (message 1~200자, 공백만 불가)
    API->>API: identity service로 loginId 정확 일치 사용자 조회
    alt 없는 아이디 또는 본인
        API-->>A: 4xx 거부
    end
    API->>DB: INSERT share_requests (status REQUESTED)
    alt 같은 쌍에 요청됨·승인됨이 이미 있음 (부분 유니크 인덱스 위반)
        API-->>A: 4xx 거부
    end
    API-->>A: 201 공유 요청

    B->>API: GET /api/v1/share-requests (받은 요청)
    API-->>B: 200 REQUESTED 목록과 요청 메시지
    B->>API: POST /api/v1/share-requests/:id/approve<br/>본문 sharedCategoryIds (1개 이상)
    API->>DB: BEGIN
    API->>DB: SELECT 요청 WHERE id = :id AND sharer_id = B
    alt 없음 (타인의 요청 포함)
        API-->>B: 404 SHARE_REQUEST_NOT_FOUND
    end
    API->>D: 전이 가능 여부 (REQUESTED → APPROVED)
    D-->>API: 가능 / 불가 (불가면 4xx 거부)
    API->>DB: SELECT categories WHERE id IN (...) AND owner_id = B
    alt 내 카테고리가 아닌 ID 포함
        API-->>B: 4xx 거부 (ROLLBACK)
    end
    API->>DB: UPDATE status APPROVED, decided_at<br/>INSERT share_request_categories
    API->>DB: COMMIT
    API-->>B: 200 승인됨

    A->>API: GET /api/v1/occurrences (다음 조회)
    Note over A,API: D-4와 같은 흐름. 승인됨 + 공유 카테고리 조건으로 B의 일정이 읽기 전용으로 포함된다
    Note over A,DB: 공유 중지(stop)·구독 해지(unsubscribe)는 status만 바꾼다. 권한은 매 요청 DB로 판정하므로 같은 Access Token으로도 다음 조회부터 사라진다
```

추적: FR-40, FR-41, FR-42, FR-43 / BR-15a, BR-15b, BR-16, BR-17, BR-18a, BR-18b, BR-19, BR-22b, BR-23, BR-41, BR-44 / UC-09, UC-10, UC-11, UC-12 / NFR-07, NFR-16 / L-08, L-09, N-07, S-09, T-03

- 거절(reject)·취소(cancel, P1)·중지·해지도 같은 모양(본인 역할 확인 → `share-status.ts` 전이 확인 → UPDATE)이라 따로 그리지 않는다.
- 카테고리 소유 확인은 sharing이 자기 repository의 읽기 SQL로 한다(L-09, scheduling 코드 import 금지).

### 4.4 드래그 앤 드롭 기간 변경 (D-6, P1)

```mermaid
sequenceDiagram
    autonumber
    participant W as 웹 SPA<br/>CalendarView
    participant CT as schedule.controller
    participant SV as schedule.service
    participant RP as schedule.repository
    participant D as domain/
    participant DB as PostgreSQL

    Note over W: 공유 일정·반복 일정은 드래그 불가로 표시 (UX일 뿐, 서버가 최종 판정)
    W->>W: 이동량 계산, 길이 유지한 새 기간 생성
    W->>CT: PATCH /api/v1/schedules/:id<br/>본문 새 기간 + X-Timezone
    CT->>CT: schema 검증
    CT->>SV: updateSchedule(userId, id, 변경값, timeZone)
    SV->>RP: findOwnedSchedule(id, userId)
    RP->>DB: SELECT WHERE id = $1 AND owner_id = $2
    DB-->>RP: 행 또는 없음
    alt 소유한 일정
        SV->>D: 기간 변환·검증 - period.ts (종료가 시작보다 앞서면 실패)
        alt 검증 실패
            CT-->>W: 400 에러 코드
        else 정상
            SV->>RP: updateSchedule(id, userId, 새 기간)
            RP->>DB: UPDATE WHERE id = $1 AND owner_id = $2
            SV->>D: 진행 상태 재판정 - progress-status.ts
            CT-->>W: 200 일정 (새 progressStatus)
        end
    else 소유하지 않음
        SV->>RP: findVisibleSchedules 조건으로 이 id 열람 가능 여부 확인
        alt 열람 가능 (승인된 공유 일정)
            CT-->>W: 403 SCHEDULE_READ_ONLY
        else 열람 불가 (타인 일정 또는 없음)
            CT-->>W: 404 SCHEDULE_NOT_FOUND
        end
        Note over W: 실패 시 원래 위치로 되돌리고 오류 토스트 표시 [가정]
    end
```

추적: FR-35, FR-12 / BR-07b, BR-08a, BR-09a, BR-09b, BR-20a, BR-30~BR-32 / UC-05 / NFR-07 / L-05, L-06, L-14, N-07, T-03

- 드래그는 수정 폼과 같은 `PATCH /api/v1/schedules/:id`를 쓴다 [가정: 원칙 문서 N-06에 별도 이동 API가 없고, 서버 입장에서는 기간 변경과 같다]. 따라서 서버는 BR-07b 등 기간 규칙만 재검증하고, 길이 유지(BR-09b)는 클라이언트 이동량 계산의 책임이다(L-14 예외).
- 반복 일정 드래그(FR-36, P2)는 P1에서 프론트가 막는다. 서버는 반복 일정 PATCH를 항상 전체에 적용하므로(BR-14a) 별도 차단 로직이 없다.

## 5. 데이터 흐름과 저장 전략

| 데이터 | 저장 위치 | 흐름 | 근거 |
|---|---|---|---|
| 일정 기간 | `schedules.start_at`·`end_at`(timestamptz, UTC) | 입력(로컬 날짜·시간 + `X-Timezone`) → `domain/period.ts`에서 UTC 변환 → 저장. 응답은 ISO 8601 UTC, 표시 포맷만 프론트(Intl) | P-07, BR-36, BR-37, N-06 |
| 반복 일정 | `schedules` 1행 (`recurrence_frequency`, `recurrence_until`) | 조회 범위 안에서만 회차 전개, 회차 비저장 | P-06, BR-12, BR-13, NFR-04 |
| 진행 상태 | 저장 안 함 (`is_completed`만 저장) | 요청마다 `now`·`timeZone`으로 계산 | P-06, BR-29~BR-34 |
| 공유 관계 | `share_requests`, `share_request_categories` | 열람 권한은 요청 시점 SQL 조건으로 판정, 토큰에 넣지 않음 | P-04, NFR-16 |
| Refresh Token | `refresh_tokens` (SHA-256 해시, `client_type`, `expires_at`, `revoked_at`) | 재발급마다 한 트랜잭션에서 폐기 + 발급 | NFR-14, S-04 |
| Access Token | 저장 안 함 (웹은 메모리, 서버는 서명 검증만) | `sub`·`exp`만 | NFR-13, S-03 |

## 6. 비기능 요구사항 대응

| NFR | 목표 | 대응 위치 |
|---|---|---|
| NFR-03 | 목록·캘린더 API p95 500ms (동시 50명) | D-4: 단일 SQL 1회 + 범위 제한 전개. 범위 최대 42일(S-08) |
| NFR-04 | 전개 계산량 일정 | D-4: `recurrence.ts`가 조회 범위 안만 전개 |
| NFR-06, NFR-13~16 | JWT, rotation, 클라이언트별 보관, 즉시 권한 반영 | D-1 연결선 라벨, D-3, D-5 마지막 Note |
| NFR-07 | 본인 데이터 접근 통제 | D-2 repository `userId` 필수(L-05), D-5·D-6의 404/403 분기 |
| NFR-08 | 서버 재검증, 파라미터 바인딩 | D-2 schema(controller), repository만 SQL |
| NFR-09 | 사용자 타임존 판정 | 모든 요청의 `X-Timezone` → `domain/` 인자 |
| NFR-11 | 단일 서버 + 단일 DB, 일 1회 백업 [가정] | D-1 (구성요소 추가 없음) |

## 7. 기술 스택

원칙 문서 6장과 PRD 7장을 그대로 따른다. 이 문서에서 새로 정한 스택은 없다.

| 영역 | 스택 | 구분 |
|---|---|---|
| 프론트엔드 | React 19 SPA, Vite, react-router | React 19 [결정], 나머지 원칙 문서 [가정] |
| 백엔드 | Node.js 26 + Express, pg, zod, jsonwebtoken, bcrypt, cookie-parser, cors | Node·Express [결정], 라이브러리 원칙 문서 [가정] (PQ-03) |
| 데이터베이스 | PostgreSQL 18 | [결정] |
| 호스팅 | 단일 저비용 호스팅 | [가정] (PRD 7장, NFR-11) |

## 8. 이 문서에서 새로 만든 [가정]

| ID | 내용 | 근거 |
|---|---|---|
| AA-01 | 여러 요청이 동시에 401을 받으면 `api/client.ts`가 재발급 요청을 하나로 합친다 | rotation 때문에 두 번째 재발급은 이미 폐기된 토큰을 쓰게 되어 실패한다. P1 재사용 감지가 켜지면 정상 사용자의 토큰이 전부 폐기될 수 있다 |
| AA-02 | 앱 시작(새로고침) 시 `POST /api/v1/auth/refresh`로 로그인 상태를 복원한다 | FR-01 ④와 L-16(메모리 보관)을 함께 만족하는 최소 방법 |
| AA-03 | 캘린더·목록 응답 항목에 "내 일정 여부"와 공유자 ID·표시 이름을 담는다 | FR-33, FR-42 ②를 프론트가 계산 없이 표시 |
| AA-04 | 드래그 기간 변경은 수정 폼과 같은 `PATCH /api/v1/schedules/:id`를 쓴다 | N-06에 별도 API 없음 |
| AA-05 | 드래그 실패(403/404/400) 시 원래 위치로 되돌리고 토스트를 보인다 | 서버가 진실의 원천(P-03) |
| AA-06 | PRD 7장의 "서버 1대"는 API 서버를 뜻하고, 프론트는 별도 정적 호스팅에 둔다 | 프론트·백엔드 분리 배포 [결정]과 함께 읽은 해석 |

## 9. 위험과 미결 사항

| ID | 질문 | 제안 | 영향 |
|---|---|---|---|
| AQ-01 | Refresh Token 쿠키 경로가 문서마다 다르다. PRD NFR-15는 "토큰 재발급 API로 한정", 원칙 문서 S-04는 `Path=/api/v1/auth`(로그아웃에도 쿠키 필요) | 이 문서는 S-04를 따랐다. PRD NFR-15 문구를 S-04에 맞출지 결정 필요 | D-3, PRD NFR-15 |
| AQ-02 | 쿠키 전달 방식: 서브도메인(app.·api.) 방식과 프론트 호스팅 `/api` 프록시 중 무엇을 쓰는가 (PRD 7장은 둘 다 허용) | 호스팅 확정 시 결정. 프록시 방식이면 CORS 설정이 필요 없다 | D-1, S-06 |
| AQ-03 | 재발급으로 받은 새 Refresh Token의 만료를 발급 시점 + 14일(사용할수록 연장)로 할지, 최초 로그인 + 14일(고정)로 할지 | 구현이 단순한 발급 시점 + 14일 | NFR-14, D-3 |
| AQ-04 | 원칙 문서 PQ-01(종일·반복 기준 타임존) | 원칙 문서 결정을 따른다 | D-4 |
| AQ-05 | AA-01~AA-06 승인 | 승인 시 [확정]으로 전환 | 8장 |
