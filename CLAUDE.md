# MyCalendar

카테고리 기반 개인 일정 관리와 "요청 → 승인" 방식의 카테고리 단위 일정 공유 웹 앱.

## 문서 목록

번호는 작성 순서이자 의존 순서다. 뒤 문서는 앞 문서의 ID(BR/FR/NFR/UC/SC/WF/P·L·N·T·S 등)를 참조한다. 각 문서의 버전과 변경 이력은 문서 상단에 있다.

| 문서 | 위치 | 내용 |
|---|---|---|
| 도메인 정의서 | `docs/1-domain-definition.md` | 용어집, 바운디드 컨텍스트, 비즈니스 규칙(BR), 유스케이스(UC), 공유 상태 모델 |
| PRD | `docs/2-prd.md` | 기능 요구사항(FR)·비기능 요구사항(NFR), 우선순위(P0/P1/P2), 기술 제약, 출시 판정, 리스크(R) |
| 사용자 시나리오 | `docs/3-user-scenario.md` | SC-01~22, 수동 점검 체크리스트의 근거 |
| 와이어프레임 | `docs/4-wireframes.md` | 화면 WF-00~13 (그림: `docs/images/`) |
| 구조 설계 원칙 | `docs/5-project-principle.md` | 레이어(L), 네이밍(N), 테스트(T), 설정·보안(S), 디렉토리 구조 |
| 아키텍처 다이어그램 | `docs/6-arch-diagram.md` | 시스템 구성, 시퀀스 D-3~D-6, 가정 AA |
| ERD | `docs/7-erd.md` | 테이블·제약·인덱스, 쿼리 Q1~Q3, 미결 EQ |
| DB 스키마 | `docs/7-schema.sql` | PostgreSQL 18 DDL (7-erd.md 부록 A 기준) |
| 구현 실행 계획 | `docs/8-plan.md` | WBS: DB-01~03 → BE-01~15 → FE-01~17 순차 실행, 의존 관계, FR 추적표, 가정(PA)·위험(K) |
| 스타일 가이드 | `docs/9.style.md` | 스크린샷 기반 색·타이포·간격 토큰(C/T/SP/R), 일정 막대·버튼·배지 규칙(ST), 반응형(RS). 프론트 CSS 작성 시 따른다 |
| API 명세 | `backend/swagger.yaml` | OpenAPI 3.1. docs 기반 엔드포인트·스키마·에러 코드, 미결 AQ-API |

원 요구사항·문서 생성 프롬프트는 `prompt/`에 있다.
