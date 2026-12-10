#!/usr/bin/env bash
# 사용자 시나리오(docs/3-user-scenario.md) 기반 API 자동 점검. curl 로 실행 중인 서버를 호출한다.
#
# 사용법:  npm run test:e2e            (서버가 떠 있어야 한다: npm run dev)
#          BASE_URL=http://host:3000/api/v1 bash test/e2e/api-scenarios.sh
#
# - 실행마다 고유한 아이디(ua/ub/uc + 난수)를 만들고, 끝에 계정을 탈퇴시켜 데이터를 남기지 않는다.
# - 날짜는 오늘(Asia/Seoul) 기준 상대값이라 언제 실행해도 진행 상태 관계가 유지된다.
# - 범위 밖: 화면 시나리오(SC-12·21·22), 시간 경계(SC-09 A1), 로그인 실패 제한(계정 잠금 방지).
# - JSON 파싱은 jq 없이 node 로 한다.

BASE=${BASE_URL:-http://localhost:3000/api/v1}
TZH=Asia/Seoul
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cd "$TMP" || exit 2 # curl 의 @파일 인자가 MSYS 경로 변환에 걸리지 않게 상대 경로만 쓴다.

PASS=0
FAIL=0
STATUS=
BODY=

# ---------------------------------------------------------------- 도구
# call METHOD PATH [TOKEN] [JSON본문]  → STATUS, BODY 설정
call() {
  local args=(-s -o body -D headers -w '%{http_code}' -X "$1" -H "X-Timezone: $TZH")
  [ -n "${3:-}" ] && args+=(-H "Authorization: Bearer $3")
  if [ -n "${4:-}" ]; then
    printf '%s' "$4" >req # 한글이 인자 인코딩에 깨지지 않도록 파일로 보낸다.
    args+=(-H 'Content-Type: application/json' --data-binary @req)
  fi
  STATUS=$(curl "${args[@]}" "$BASE$2")
  BODY=$(cat body)
}

# j 'JS식'  → BODY(JSON)를 d 로 두고 식을 평가해 출력
j() {
  printf '%s' "$BODY" | node -e "
    const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
    const v = ($1);
    console.log(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);"
}

day() { node -e "console.log(new Intl.DateTimeFormat('sv-SE',{timeZone:'$TZH'}).format(new Date(Date.now()+($1)*864e5)))"; }

pass() { PASS=$((PASS + 1)); echo "  ✓ $1"; }
fail() { FAIL=$((FAIL + 1)); echo "  ✗ $1 — $2"; }

eq() { # 설명 기대값 실제값
  if [ "$2" = "$3" ]; then pass "$1"; else fail "$1" "기대 [$2] 실제 [$3]"; fi
}
status() { eq "$1 → HTTP $2" "$2" "$STATUS"; } # 설명 기대코드
err() { # 설명 기대코드 기대에러코드
  eq "$1 → $2 $3" "$2 $3" "$STATUS $(j 'd.error && d.error.code')"
}
is() { eq "$1" true "$(j "$2")"; } # 설명 JS조건식

sc() { echo; echo "== $* =="; }

signup() { # 아이디 이름 [clientType]
  call POST /auth/signup "" "{\"loginId\":\"$1\",\"password\":\"password1234\",\"displayName\":\"$2\",\"clientType\":\"${3:-MOBILE}\"}"
}
title_status() { j "(d.schedules.find(s => s.title === '$1') || {}).progressStatus"; }
has_title() { j "d.schedules.some(s => s.title === '$1')"; }
cat_id() { j "d.categories.find(c => c.name === '$1' && c.isMine).id"; }
req_of() { # 상대 loginId → 내 공유 요청 id (REQUESTED/APPROVED 우선)
  j "(d.shareRequests.find(r => r.counterpart.loginId === '$1' && ['REQUESTED','APPROVED'].includes(r.status)) || {}).id"
}

RUN=$RANDOM$RANDOM
A=ua$RUN
B=ub$RUN
C=uc$RUN
D0=$(day 0)
mk_schedule() { # 토큰 JSON → 생성 후 id 출력
  call POST /schedules "$1" "$2"
  j d.id
}

# ---------------------------------------------------------------- 0. 상태 확인
sc "사전 점검: health"
call GET /health
status "GET /health" 200
eq "DB 연결 상태" up "$(j d.checks.database.status)"

# ---------------------------------------------------------------- SC-01
sc "SC-01 회원가입과 기본 카테고리 자동 생성"
signup "$A" 에이 WEB
status "A 가입(WEB)" 201
TA=$(j d.accessToken)
A_ID=$(j d.user.id)
is "R5 가입 응답에 accessToken, WEB 이라 refreshToken 본문 없음" "!!d.accessToken && !d.refreshToken"
COOKIE=$(grep -i '^set-cookie: refreshToken=' headers)
for attr in HttpOnly Secure SameSite=None Partitioned Path=/api/v1/auth; do
  case "$COOKIE" in *"$attr"*) pass "Refresh 쿠키 속성 $attr" ;; *) fail "Refresh 쿠키 속성 $attr" "$COOKIE" ;; esac
done
call GET /categories "$TA"
status "R5 가입 직후 보호 API" 200
is "R1 카테고리는 '기본' 1개뿐" "d.categories.length === 1 && d.categories[0].name === '기본' && d.categories[0].isDefault"
signup "$A" 중복
err "E1 중복 아이디" 409 USER_LOGIN_ID_TAKEN
for bad in "abc:password1234:에이" "user_a:password1234:에이" "validid1:short77:에이" "validid2:password1234:" "validid3:password1234:123456789012345678901"; do
  IFS=: read -r l p n <<<"$bad"
  call POST /auth/signup "" "{\"loginId\":\"$l\",\"password\":\"$p\",\"displayName\":\"$n\"}"
  err "E2 잘못된 입력 ($l/$p/${#n}자)" 400 VALIDATION_ERROR
done
call POST /auth/login "" "{\"loginId\":\"validid1\",\"password\":\"password1234\"}"
err "R3 E2 에서 사용자가 생성되지 않음" 401 AUTH_INVALID_CREDENTIALS
call GET /schedules
err "E3 토큰 없이 보호 API" 401 AUTH_REQUIRED
curl -s -o body -w '%{http_code}' -H "Authorization: Bearer $TA" "$BASE/schedules" >status_only
BODY=$(cat body) STATUS=$(cat status_only)
err "X-Timezone 없음" 400 TIMEZONE_INVALID

signup "$B" 비 MOBILE
TB=$(j d.accessToken)
B_ID=$(j d.user.id)
signup "$C" 씨 MOBILE
TC=$(j d.accessToken)
C_ID=$(j d.user.id)

# ---------------------------------------------------------------- SC-02
sc "SC-02 로그인, 토큰 재발급, 로그아웃"
call POST /auth/login "" "{\"loginId\":\"$A\",\"password\":\"password1234\",\"clientType\":\"MOBILE\"}"
status "로그인(MOBILE)" 200
R1=$(j d.refreshToken)
TA=$(j d.accessToken)
is "Access Token 클레임은 sub·exp 뿐" "(() => { const p = JSON.parse(Buffer.from('$TA'.split('.')[1], 'base64url')); return Object.keys(p).filter(k => k !== 'iat').sort().join() === 'exp,sub'; })()"
call POST /auth/login "" "{\"loginId\":\"$A\",\"password\":\"틀린비밀번호1\"}"
E_WRONG="$STATUS $(j d.error.code) $(j d.error.message)"
call POST /auth/login "" "{\"loginId\":\"nouser$RUN\",\"password\":\"password1234\"}"
eq "E1 틀린 비밀번호와 없는 아이디가 같은 응답" "$E_WRONG" "$STATUS $(j d.error.code) $(j d.error.message)"
call POST /auth/refresh "" "{\"refreshToken\":\"$R1\"}"
status "A1 재발급" 200
R2=$(j d.refreshToken)
TA=$(j d.accessToken)
[ -n "$R2" ] && [ "$R1" != "$R2" ] && pass "R2 새 Refresh Token 이 이전 값과 다름" || fail "R2 rotation" "$R1 / $R2"
call POST /auth/refresh "" "{\"refreshToken\":\"$R1\"}"
err "R3 교체 전 토큰 재사용" 401 AUTH_REFRESH_INVALID
# 재사용 감지(BE-13): 위 재사용으로 R2 도 폐기되어야 한다.
call POST /auth/refresh "" "{\"refreshToken\":\"$R2\"}"
err "A3 재사용 감지 시 같은 사용자의 토큰이 모두 폐기" 401 AUTH_REFRESH_INVALID
call POST /auth/login "" "{\"loginId\":\"$A\",\"password\":\"password1234\",\"clientType\":\"MOBILE\"}"
R3=$(j d.refreshToken)
TA=$(j d.accessToken)
call POST /auth/logout "" "{\"refreshToken\":\"$R3\"}"
status "로그아웃" 204
call POST /auth/refresh "" "{\"refreshToken\":\"$R3\"}"
err "R4 로그아웃한 토큰으로 재발급" 401 AUTH_REFRESH_INVALID
call GET /schedules "$TA"
status "로그아웃해도 Access Token 은 만료 전까지 유효(서버 무상태)" 200

# ---------------------------------------------------------------- SC-04
sc "SC-04 카테고리 추가·이름 변경·삭제 (B)"
for n in 가족 업무 운동; do call POST /categories "$TB" "{\"name\":\"$n\"}"; status "B '$n' 추가" 201; done
call GET /categories "$TB"
B_WORK=$(cat_id 업무)
B_FAM=$(cat_id 가족)
B_GYM=$(cat_id 운동)
B_DEF=$(j "d.categories.find(c => c.isDefault && c.isMine).id")
call PATCH "/categories/$B_GYM" "$TB" '{"name":"헬스"}'
status "'운동' → '헬스'" 200
call GET /categories "$TB"
is "R1 '헬스'가 있고 '운동'은 없음" "d.categories.some(c => c.name === '헬스') && !d.categories.some(c => c.name === '운동')"
call POST /categories "$TB" '{"name":""}'
err "E1 빈 이름" 400 VALIDATION_ERROR
call POST /categories "$TB" '{"name":"123456789012345678901"}'
err "E1 21자 이름" 400 VALIDATION_ERROR
call POST /categories "$TB" '{"name":"업무"}'
err "E2 중복 이름" 409 CATEGORY_NAME_TAKEN
call PATCH "/categories/$B_DEF" "$TB" '{"name":"바꿈"}'
err "E3 '기본' 이름 변경" 409 CATEGORY_DEFAULT_LOCKED
call DELETE "/categories/$B_DEF" "$TB"
err "E3 '기본' 삭제" 409 CATEGORY_DEFAULT_LOCKED
call GET "/categories" "$TA"
is "타인(A)에게 B 의 카테고리가 보이지 않음" "!d.categories.some(c => c.name === '가족')"
call PATCH "/categories/$B_FAM" "$TA" '{"name":"해킹"}'
err "A 가 B 의 카테고리 변경 시도" 404 CATEGORY_NOT_FOUND

# ---------------------------------------------------------------- SC-05
sc "SC-05 일정 등록 (A)"
call POST /categories "$TA" '{"name":"업무"}'
status "A '업무' 추가" 201
A_WORK=$(j d.id)
call GET /categories "$TA"
A_DEF=$(j "d.categories.find(c => c.isDefault && c.isMine).id")
D1=$(day 1)
call POST /schedules "$TA" "{\"title\":\"주간 회의\",\"startDate\":\"$D1\",\"endDate\":\"$D1\",\"startTime\":\"14:00\",\"endTime\":\"15:00\",\"categoryId\":\"$A_WORK\"}"
status "'주간 회의' 등록" 201
MEETING=$(j d.id)
eq "R1 카테고리 '업무'" 업무 "$(j d.category.name)"
eq "R1 진행 상태 시작 전" NOT_STARTED "$(j d.progressStatus)"
D5=$(day 5)
call POST /schedules "$TA" "{\"title\":\"연차\",\"startDate\":\"$D5\",\"endDate\":\"$D5\"}"
status "'연차' 등록(시간·카테고리 비움)" 201
eq "R2 '기본' 카테고리" 기본 "$(j d.category.name)"
is "R2 종일 일정" "d.isAllDay === true"
is "R2 구간 길이 24시간(00:00 이상 ~ 다음날 00:00 미만)" "new Date(d.endAt) - new Date(d.startAt) === 864e5"
call POST /schedules "$TA" "{\"title\":\"\",\"startDate\":\"$D5\",\"endDate\":\"$D5\"}"
err "E1 빈 제목" 400 VALIDATION_ERROR
LONG101=$(printf 'a%.0s' $(seq 101))
call POST /schedules "$TA" "{\"title\":\"$LONG101\",\"startDate\":\"$D5\",\"endDate\":\"$D5\"}"
err "E1 101자 제목" 400 VALIDATION_ERROR
call POST /schedules "$TA" "{\"title\":\"역전\",\"startDate\":\"$D1\",\"endDate\":\"$D1\",\"startTime\":\"14:00\",\"endTime\":\"13:00\"}"
err "E2 종료 < 시작" 400 VALIDATION_ERROR
call POST /schedules "$TA" "{\"title\":\"남의카테고리\",\"startDate\":\"$D1\",\"endDate\":\"$D1\",\"categoryId\":\"$B_FAM\"}"
err "E3 타인의 카테고리 ID" 404 CATEGORY_NOT_FOUND
call GET /schedules "$TA"
is "R3 E1~E3 일정이 생성되지 않음" "d.schedules.length === 2"

# ---------------------------------------------------------------- SC-06
sc "SC-06 반복 일정 등록과 회차 전개 (A)"
call POST /schedules "$TA" '{"title":"월말 정산","startDate":"2027-01-31","endDate":"2027-01-31","recurrence":{"frequency":"MONTHLY","until":"2027-06-30"}}'
status "'월말 정산' 등록" 201
SETTLE=$(j d.id)
DW=$(day -8)
call POST /schedules "$TA" "{\"title\":\"운동\",\"startDate\":\"$DW\",\"endDate\":\"$DW\",\"startTime\":\"07:00\",\"endTime\":\"08:00\",\"recurrence\":{\"frequency\":\"WEEKLY\",\"until\":null}}"
status "'운동' 등록(무기한)" 201
WORKOUT=$(j d.id)
call POST /schedules "$TA" '{"title":"역전반복","startDate":"2027-01-31","endDate":"2027-01-31","recurrence":{"frequency":"MONTHLY","until":"2027-01-01"}}'
err "E1 반복 종료일 < 시작일" 400 VALIDATION_ERROR
call GET /schedules "$TA"
is "R1 '월말 정산'·'운동' 각 1행" "d.schedules.filter(s => s.title === '월말 정산').length === 1 && d.schedules.filter(s => s.title === '운동').length === 1"
n_occ() { call GET "/occurrences?from=$1&to=$2" "$TA"; j "d.occurrences.filter(o => o.title === '$3').length"; }
eq "R2 1월(1/31)에 1건" 1 "$(n_occ 2027-01-01 2027-02-11 '월말 정산')"
eq "R2 2월에 없음" 0 "$(n_occ 2027-02-01 2027-03-14 '월말 정산')"
eq "R2 3/31 에 1건" 1 "$(n_occ 2027-03-15 2027-04-25 '월말 정산')"
eq "R2 4월(30일까지)에 없음" 0 "$(n_occ 2027-04-01 2027-04-30 '월말 정산')"
eq "R2 5/31 에 1건" 1 "$(n_occ 2027-04-26 2027-06-06 '월말 정산')"
eq "R2 7월 이후 없음" 0 "$(n_occ 2027-06-07 2027-07-18 '월말 정산')"
eq "R3 '운동' 28일에 4회" 4 "$(n_occ 2027-02-01 2027-03-01 '운동')"
call GET "/occurrences?from=2027-02-01&to=2027-03-01" "$TA" # n_occ 는 서브셸이라 BODY 가 남지 않는다.
is "R3 '운동' 매 회차 같은 시각(07:00 KST = 22:00Z)" "d.occurrences.filter(o => o.title === '운동').every(o => o.startAt.slice(11, 16) === '22:00')"
is "R4 무기한 '운동'은 '지연'이 되지 않음" "d.occurrences.filter(o => o.title === '운동').every(o => o.progressStatus !== 'OVERDUE')"
call GET "/occurrences?from=2027-01-01&to=2027-02-20" "$TA"
err "범위 43일 초과" 400 VALIDATION_ERROR

# ---------------------------------------------------------------- SC-07
sc "SC-07 일정 수정·삭제 (반복은 전체 적용)"
call PATCH "/schedules/$WORKOUT" "$TA" "{\"startDate\":\"$DW\",\"endDate\":\"$DW\",\"startTime\":\"07:30\",\"endTime\":\"08:30\"}"
status "'운동' 시간 07:30~08:30 으로 수정" 200
n_occ 2027-02-01 2027-03-01 '운동' >/dev/null
is "R1 모든 회차가 07:30 KST(22:30Z)" "d.occurrences.filter(o => o.title === '운동').length === 4 && d.occurrences.filter(o => o.title === '운동').every(o => o.startAt.slice(11, 16) === '22:30')"
call DELETE "/schedules/$MEETING" "$TA"
status "'주간 회의' 삭제" 204
call GET "/schedules/$MEETING" "$TA"
err "R2 삭제 후 조회" 404 SCHEDULE_NOT_FOUND

# B 의 일정(권한 점검용, SC-17 에서도 사용)
D11=$(day 11)
D12=$(day 12)
B_FAMEVT=$(mk_schedule "$TB" "{\"title\":\"가족 모임\",\"memo\":\"저녁 7시 식당\",\"startDate\":\"$D11\",\"endDate\":\"$D11\",\"categoryId\":\"$B_FAM\"}")
B_TRIP=$(mk_schedule "$TB" "{\"title\":\"출장\",\"startDate\":\"$D12\",\"endDate\":\"$D12\",\"categoryId\":\"$B_WORK\"}")
call PATCH "/schedules/$B_TRIP" "$TA" '{"title":"해킹"}'
err "E2 A 가 B 일정 수정" 404 SCHEDULE_NOT_FOUND
call DELETE "/schedules/$B_TRIP" "$TA"
err "E2 A 가 B 일정 삭제" 404 SCHEDULE_NOT_FOUND
call GET "/schedules/$B_TRIP" "$TB"
eq "R4 B 의 일정은 바뀌지 않음" 출장 "$(j d.title)"

# ---------------------------------------------------------------- SC-08
sc "SC-08 완료 표시·해제"
DM7=$(day -7)
DM3=$(day -3)
Z=$(mk_schedule "$TA" "{\"title\":\"보고서 제출\",\"startDate\":\"$DM7\",\"endDate\":\"$DM3\",\"categoryId\":\"$A_DEF\"}")
call GET "/schedules/$Z" "$TA"
eq "시작 상태 지연" OVERDUE "$(j d.progressStatus)"
call PATCH "/schedules/$Z" "$TA" '{"isCompleted":true}'
status "완료 표시" 200
eq "R1 완료" COMPLETED "$(j d.progressStatus)"
call PATCH "/schedules/$Z" "$TA" '{"isCompleted":false}'
eq "R2 완료 해제 → 지연" OVERDUE "$(j d.progressStatus)"
call PATCH "/schedules/$B_TRIP" "$TA" '{"isCompleted":true}'
err "E1 타인 일정 완료 시도" 404 SCHEDULE_NOT_FOUND

# ---------------------------------------------------------------- SC-15
sc "SC-15 공유 요청 (A → B)"
call POST /share-requests "$TA" "{\"loginId\":\"$B\",\"message\":\"가족 일정 같이 보고 싶어요\"}"
status "요청" 201
AB_REQ=$(j d.id)
eq "R1 상태 요청됨" REQUESTED "$(j d.status)"
call GET /share-requests "$TA"
is "R1 '보낸 요청'에 B 대상 요청 1건" "d.shareRequests.filter(r => r.counterpart.loginId === '$B' && r.status === 'REQUESTED' && r.role === 'SUBSCRIBER').length === 1"
call POST /share-requests "$TA" "{\"loginId\":\"$A\",\"message\":\"나\"}"
err "E1 본인" 400 SHARE_REQUEST_SELF
BU=$(echo "$B" | tr a-z A-Z)
call POST /share-requests "$TA" "{\"loginId\":\"$BU\",\"message\":\"대소문자\"}"
err "E2 대소문자 다른 아이디" 404 USER_NOT_FOUND
is "R3 거부 응답에 사용자 정보 없음" "!JSON.stringify(d).includes('$B_ID') && !JSON.stringify(d).includes('비')"
call POST /share-requests "$TA" "{\"loginId\":\"nouser$RUN\",\"message\":\"없는 사람\"}"
err "E2 없는 아이디" 404 USER_NOT_FOUND
call POST /share-requests "$TC" "{\"loginId\":\"$B\",\"message\":\"   \"}"
err "E3 공백만 메시지" 400 VALIDATION_ERROR
M201=$(printf 'a%.0s' $(seq 201))
call POST /share-requests "$TC" "{\"loginId\":\"$B\",\"message\":\"$M201\"}"
err "E3 201자 메시지" 400 VALIDATION_ERROR
call POST /share-requests "$TA" "{\"loginId\":\"$B\",\"message\":\"다시\"}"
err "E4 이미 '요청됨'인 상대에게 재요청" 409 SHARE_REQUEST_DUPLICATE
M200=$(printf 'a%.0s' $(seq 200))
call POST /share-requests "$TC" "{\"loginId\":\"$B\",\"message\":\"$M200\"}"
status "정확히 200자 메시지(C → B)는 허용" 201
CB_REQ=$(j d.id)
call GET /share-requests "$TA"
is "R2 거부된 요청으로 A 의 요청이 늘지 않음" "d.shareRequests.length === 1"

# ---------------------------------------------------------------- SC-16
sc "SC-16 받은 요청 승인·거절 (B)"
call GET /share-requests "$TB"
is "R1 B 의 받은 요청 2건(배지 2)" "d.shareRequests.filter(r => r.role === 'SHARER' && r.status === 'REQUESTED').length === 2"
call POST "/share-requests/$AB_REQ/approve" "$TB" '{"sharedCategoryIds":[]}'
status "E1 카테고리 없이 승인" 400
call GET /share-requests "$TB"
is "R4 E1 후 요청은 '요청됨' 그대로" "d.shareRequests.find(r => r.id === '$AB_REQ').status === 'REQUESTED'"
call POST "/share-requests/$AB_REQ/approve" "$TA" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
err "구독자(A)가 승인 시도" 404 SHARE_REQUEST_NOT_FOUND
call POST "/share-requests/$AB_REQ/approve" "$TB" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
status "'가족'만 승인" 200
eq "R2 승인됨" APPROVED "$(j d.status)"
is "R2 공유 카테고리 '가족'" "JSON.stringify(d.sharedCategories).includes('가족') && !JSON.stringify(d.sharedCategories).includes('업무')"
call POST "/share-requests/$CB_REQ/reject" "$TB"
status "C 요청 거절" 200
eq "R3 거절됨" REJECTED "$(j d.status)"
call GET /schedules "$TC"
is "R3 C 는 B 의 일정을 볼 수 없음" "!d.schedules.some(s => s.title === '가족 모임')"
call POST "/share-requests/$CB_REQ/approve" "$TB" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
err "종료된 요청 재승인" 409 SHARE_REQUEST_INVALID_STATE

# ---------------------------------------------------------------- SC-17
sc "SC-17 공유 일정 열람 (읽기 전용)"
call GET /schedules "$TA"
eq "R1 '가족 모임' 보임" true "$(has_title '가족 모임')"
eq "R1 '출장' 안 보임" false "$(has_title '출장')"
call GET "/schedules/$B_FAMEVT" "$TA"
status "R2 상세 조회" 200
is "R2 제목·메모·카테고리명·공유자 이름, 내 일정 아님" "d.title === '가족 모임' && d.memo === '저녁 7시 식당' && d.category.name === '가족' && d.owner.displayName === '비' && d.isMine === false"
call PATCH "/schedules/$B_FAMEVT" "$TA" '{"title":"수정시도"}'
err "E1 수정" 403 SCHEDULE_READ_ONLY
call DELETE "/schedules/$B_FAMEVT" "$TA"
err "E1 삭제" 403 SCHEDULE_READ_ONLY
call PATCH "/schedules/$B_FAMEVT" "$TA" '{"isCompleted":true}'
err "E1 완료" 403 SCHEDULE_READ_ONLY
call GET "/schedules/$B_TRIP" "$TA"
err "E2 비공유 카테고리 일정 조회" 404 SCHEDULE_NOT_FOUND
call POST /categories "$TB" '{"name":"취미"}'
B_HOBBY=$(j d.id)
D13=$(day 13)
mk_schedule "$TB" "{\"title\":\"등산\",\"startDate\":\"$D13\",\"endDate\":\"$D13\",\"categoryId\":\"$B_HOBBY\"}" >/dev/null
call GET /schedules "$TA"
eq "R3 새 카테고리 '등산'은 A 에게 안 보임" false "$(has_title '등산')"
call GET /schedules "$TB"
is "R4 B 의 데이터 그대로(가족 모임 제목·완료 여부)" "d.schedules.find(s => s.title === '가족 모임').isCompleted === false"

# ---------------------------------------------------------------- SC-09
sc "SC-09 목록 조회, 진행 상태·카테고리 필터, 정렬 (A)"
D2=$(day 2)
Dm1=$(day -1)
D1p=$(day 1)
mk_schedule "$TA" "{\"title\":\"X\",\"startDate\":\"$D2\",\"endDate\":\"$D2\",\"categoryId\":\"$A_WORK\"}" >/dev/null
mk_schedule "$TA" "{\"title\":\"Y\",\"startDate\":\"$Dm1\",\"endDate\":\"$D1p\",\"categoryId\":\"$A_WORK\"}" >/dev/null
W=$(mk_schedule "$TA" "{\"title\":\"W\",\"startDate\":\"$DM7\",\"endDate\":\"$DM7\",\"categoryId\":\"$A_WORK\"}")
call PATCH "/schedules/$W" "$TA" '{"isCompleted":true}'
call GET /schedules "$TA"
eq "R1 X 시작 전" NOT_STARTED "$(title_status X)"
eq "R1 Y 진행 중" IN_PROGRESS "$(title_status Y)"
eq "R1 Z 지연" OVERDUE "$(title_status 보고서\ 제출)"
eq "R1 W 완료" COMPLETED "$(title_status W)"
eq "R1 '가족 모임' 시작 전" NOT_STARTED "$(title_status 가족\ 모임)"
is "R1 기본 정렬: 시작 일시 오름차순" "(a => a.every((v, i) => i === 0 || a[i - 1] <= v))(d.schedules.map(s => s.startAt))"
is "R1 반복 일정은 1행" "d.schedules.filter(s => s.title === '운동').length === 1"
call GET /categories "$TA"
is "R2 필터 카테고리: 내 '기본'·'업무'와 B 의 '가족', B 의 '업무' 없음" "d.categories.filter(c => c.isMine).map(c => c.name).sort().join() === '기본,업무' && d.categories.filter(c => !c.isMine).map(c => c.name).join() === '가족'"
call GET "/schedules?status=NOT_STARTED&status=OVERDUE" "$TA"
is "R3 '시작 전'+'지연'은 X·Z·가족 모임 포함, 진행 중·완료 제외" "['X','보고서 제출','가족 모임'].every(t => d.schedules.some(s => s.title === t)) && !d.schedules.some(s => ['Y','W'].includes(s.title))"
call GET "/schedules?status=NOT_STARTED&status=OVERDUE&categoryId=$A_WORK" "$TA"
is "R4 + '업무' → X 만 (항목 간 AND)" "d.schedules.length === 1 && d.schedules[0].title === 'X'"
call GET "/schedules?sort=endAt&order=desc" "$TA"
is "R5 종료 일시 내림차순" "(a => a.every((v, i) => i === 0 || a[i - 1] >= v))(d.schedules.map(s => s.endAt))"
call GET "/schedules?sort=hack" "$TA"
err "정렬 키 화이트리스트 밖" 400 VALIDATION_ERROR
call GET "/schedules?status=BOGUS" "$TA"
err "잘못된 상태 값" 400 VALIDATION_ERROR

# ---------------------------------------------------------------- SC-10 (C 공유 포함)
sc "SC-10 공유자 필터와 기간 조회"
D14=$(day 14)
call POST /categories "$TC" '{"name":"식사"}'
C_MEAL=$(j d.id)
mk_schedule "$TC" "{\"title\":\"점심 약속\",\"startDate\":\"$D14\",\"endDate\":\"$D14\",\"categoryId\":\"$C_MEAL\"}" >/dev/null
call POST /share-requests "$TA" "{\"loginId\":\"$C\",\"message\":\"식사 일정 보여주세요\"}"
AC_REQ=$(j d.id)
call POST "/share-requests/$AC_REQ/approve" "$TC" "{\"sharedCategoryIds\":[\"$C_MEAL\"]}"
status "C 가 A 의 요청 승인" 200
call GET "/schedules?sharerId=$B_ID" "$TA"
is "R2 B 만 선택 → B 의 일정만" "d.schedules.length > 0 && d.schedules.every(s => s.owner.id === '$B_ID')"
call GET "/schedules?sharerId=$C_ID" "$TA"
is "C 만 선택 → '점심 약속'만" "d.schedules.length === 1 && d.schedules[0].title === '점심 약속'"
call GET "/schedules?sharerId=$A_ID" "$TA"
is "'나'만 선택 → 내 일정만" "d.schedules.length > 0 && d.schedules.every(s => s.isMine)"
mk_schedule "$TA" '{"title":"경계 일정","startDate":"2027-02-27","endDate":"2027-03-02"}' >/dev/null
call GET "/schedules?from=2027-02-01&to=2027-02-28" "$TA"
is "R3 2월 조회에 '월말 정산' 없음" "!d.schedules.some(s => s.title === '월말 정산')"
is "R5 2월 조회에 경계 걸친 일정 포함" "d.schedules.some(s => s.title === '경계 일정')"
call GET "/schedules?from=2027-03-01&to=2027-03-31" "$TA"
is "R4 3월 조회에 '월말 정산' 1행" "d.schedules.filter(s => s.title === '월말 정산').length === 1"
is "R5 3월 조회에도 경계 일정 포함" "d.schedules.some(s => s.title === '경계 일정')"
call GET "/schedules?from=2027-03-01" "$TA"
err "기간은 from·to 함께" 400 VALIDATION_ERROR

# ---------------------------------------------------------------- SC-11
sc "SC-11 캘린더 회차 조회와 공유 구분"
DE=$(day 42)
call GET "/occurrences?from=$D0&to=$DE" "$TA"
status "42일 범위 회차 조회" 200
is "R1·R2 내 일정은 isMine, B·C 일정은 공유자 정보와 함께 isMine=false" "d.occurrences.some(o => o.isMine) && d.occurrences.filter(o => o.title === '가족 모임').every(o => !o.isMine && o.owner.displayName === '비') && d.occurrences.filter(o => o.title === '점심 약속').every(o => !o.isMine && o.owner.displayName === '씨')"
is "R2 B·C 일정은 서로 다른 공유자(owner.id)" "d.occurrences.find(o => o.title === '가족 모임').owner.id !== d.occurrences.find(o => o.title === '점심 약속').owner.id"
is "R1 카테고리명이 내려옴(아이콘용 첫 글자)" "d.occurrences.find(o => o.title === 'X').category.name === '업무'"
call GET "/occurrences?from=$D0&to=$DE&sharerId=$B_ID" "$TA"
is "공유자 필터가 캘린더에도 동일 적용(FR-34)" "d.occurrences.length > 0 && d.occurrences.every(o => o.owner.id === '$B_ID')"

# ---------------------------------------------------------------- SC-13 / SC-14
sc "SC-13·14 일정 기간 변경(드래그 = 기간 PATCH)"
D4=$(day 4)
D8=$(day 8)
call PATCH "/schedules/$Z" "$TA" "{\"startDate\":\"$D4\",\"endDate\":\"$D8\"}"
status "SC-13 Z 를 +11일 이동" 200
is "R1 길이 5일 유지(시작 D+4 ~ 종료 D+8)" "d.startDate === '$D4' && d.endDate === '$D8'"
eq "R2 '지연' → '시작 전'" NOT_STARTED "$(j d.progressStatus)"
call PATCH "/schedules/$B_FAMEVT" "$TA" "{\"startDate\":\"$D4\",\"endDate\":\"$D4\"}"
err "R3 공유 일정 기간 변경 직접 호출" 403 SCHEDULE_READ_ONLY
call PATCH "/schedules/$SETTLE" "$TA" '{"startDate":"2027-01-30","endDate":"2027-01-30","recurrence":{"frequency":"MONTHLY","until":"2027-06-29"}}'
status "SC-14 '월말 정산' 전체 1일 앞당김" 200
eq "R2 1/30 회차" 1 "$(n_occ 2027-01-01 2027-02-11 '월말 정산')"
eq "R2 2월(30일 없음) 건너뜀" 0 "$(n_occ 2027-02-01 2027-03-14 '월말 정산')"
eq "R2 3/30" 1 "$(n_occ 2027-03-15 2027-04-25 '월말 정산')"
eq "R2 4/30·5/30" 2 "$(n_occ 2027-04-26 2027-06-06 '월말 정산')"
call GET /schedules "$TA"
is "R3 목록에는 여전히 1행" "d.schedules.filter(s => s.title === '월말 정산').length === 1"

# ---------------------------------------------------------------- SC-18
sc "SC-18 공유 중지·구독 해지 후 즉시 미노출"
call POST "/share-requests/$AB_REQ/stop" "$TB"
status "B 가 공유 중지" 200
eq "공유중지됨" STOPPED "$(j d.status)"
call GET /schedules "$TA"
eq "R1 같은 토큰으로 재조회 시 '가족 모임' 사라짐" false "$(has_title '가족 모임')"
call GET "/occurrences?from=$D0&to=$DE" "$TA"
is "R1 캘린더에서도 사라짐" "!d.occurrences.some(o => o.title === '가족 모임')"
call GET "/schedules/$B_FAMEVT" "$TA"
err "E1·R2 같은 Access Token 으로 직접 조회" 404 SCHEDULE_NOT_FOUND
call GET /categories "$TA"
is "R1 카테고리 필터에서 B 의 '가족'만 사라지고 C 의 '식사'는 남음" "d.categories.filter(c => !c.isMine).map(c => c.name).join() === '식사'"
call POST "/share-requests/$AB_REQ/stop" "$TB"
err "이미 종료된 공유 재중지" 409 SHARE_REQUEST_INVALID_STATE
call POST "/share-requests/$AB_REQ/approve" "$TB" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
err "R4 종료된 공유는 '승인됨'으로 되돌릴 수 없음" 409 SHARE_REQUEST_INVALID_STATE
call POST "/share-requests/$AC_REQ/unsubscribe" "$TA"
status "A 가 C 구독 해지" 200
eq "구독 해지됨" UNSUBSCRIBED "$(j d.status)"
call GET /schedules "$TA"
eq "R3 다음 조회부터 '점심 약속' 안 보임" false "$(has_title '점심 약속')"

# ---------------------------------------------------------------- SC-19
sc "SC-19 공유 요청 취소와 재요청"
call POST /share-requests "$TA" "{\"loginId\":\"$C\",\"message\":\"다시 부탁해요\"}"
status "종료 상태 이후 A → C 새 요청" 201
AC2=$(j d.id)
call POST "/share-requests/$AC2/cancel" "$TA"
status "R1 요청 취소" 200
eq "R1 취소됨" CANCELED "$(j d.status)"
call GET /share-requests "$TC"
is "R1 C 의 받은 요청에서 '요청됨'이 사라짐" "!d.shareRequests.some(r => r.id === '$AC2' && r.status === 'REQUESTED')"
call POST "/share-requests/$AB_REQ/cancel" "$TA"
err "R3 종료 상태 요청 취소" 409 SHARE_REQUEST_INVALID_STATE
call POST /share-requests "$TA" "{\"loginId\":\"$C\",\"message\":\"재요청\"}"
status "R2 C 에게 재요청" 201
eq "R2 요청됨" REQUESTED "$(j d.status)"
call POST /share-requests "$TA" "{\"loginId\":\"$B\",\"message\":\"다시 보여주세요\"}"
status "R2 B 에게 재요청" 201
AB2=$(j d.id)

# ---------------------------------------------------------------- SC-20
sc "SC-20 승인 후 공유 카테고리 변경"
call POST "/share-requests/$AB2/approve" "$TB" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
status "B 가 '가족'으로 재승인" 200
call PATCH "/share-requests/$AB2" "$TB" "{\"sharedCategoryIds\":[\"$B_FAM\",\"$B_WORK\"]}"
status "'업무' 추가" 200
call GET /schedules "$TA"
eq "R1 '출장' 보임" true "$(has_title '출장')"
call PATCH "/share-requests/$AB2" "$TB" "{\"sharedCategoryIds\":[\"$B_WORK\"]}"
status "'가족' 제외" 200
call GET /schedules "$TA"
eq "R2 '가족 모임' 안 보임" false "$(has_title '가족 모임')"
eq "R2 '출장'은 계속 보임" true "$(has_title '출장')"
call PATCH "/share-requests/$AB2" "$TB" '{"sharedCategoryIds":[]}'
err "E1 모두 제외" 400 VALIDATION_ERROR
call GET /share-requests "$TB"
is "R3 공유 카테고리는 '업무' 그대로" "JSON.stringify(d.shareRequests.find(r => r.id === '$AB2').sharedCategories).includes('업무')"
call PATCH "/share-requests/$AB2" "$TA" "{\"sharedCategoryIds\":[\"$B_FAM\"]}"
err "구독자(A)가 공유 카테고리 변경 시도" 404 SHARE_REQUEST_NOT_FOUND

# ---------------------------------------------------------------- SC-03
sc "SC-03 회원 탈퇴 (B)"
call POST /auth/login "" "{\"loginId\":\"$B\",\"password\":\"password1234\",\"clientType\":\"MOBILE\"}"
RB=$(j d.refreshToken)
call DELETE /account "$TB"
status "B 탈퇴" 204
call POST /auth/refresh "" "{\"refreshToken\":\"$RB\"}"
err "R3 B 의 Refresh Token 폐기" 401 AUTH_REFRESH_INVALID
call GET /schedules "$TA"
eq "R2 A 에게 B 의 '출장'이 보이지 않음" false "$(has_title '출장')"
call GET /share-requests "$TA"
is "R2 B 와의 공유가 종료 상태" "d.shareRequests.filter(r => r.counterpart.loginId === '$B').every(r => !['REQUESTED','APPROVED'].includes(r.status))"
call POST /share-requests "$TA" "{\"loginId\":\"$B\",\"message\":\"탈퇴한 사용자\"}"
err "R4 탈퇴한 아이디로 요청" 404 USER_NOT_FOUND
call POST /auth/login "" "{\"loginId\":\"$B\",\"password\":\"password1234\"}"
err "탈퇴한 계정 로그인" 401 AUTH_INVALID_CREDENTIALS

# ---------------------------------------------------------------- 정리
sc "정리: 테스트 계정 삭제 (A, C)"
call DELETE /account "$TA"
status "A 탈퇴" 204
call DELETE /account "$TC"
status "C 탈퇴" 204

echo
echo "결과: 통과 $PASS, 실패 $FAIL"
[ "$FAIL" -eq 0 ]
