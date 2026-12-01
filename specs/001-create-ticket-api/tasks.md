---

description: "Task list for POST /api/tickets"
---

# Tasks: 티켓 생성 API (POST /api/tickets)

**Input**: Design documents from `/specs/001-create-ticket-api/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md,
contracts/post-tickets.openapi.yaml, quickstart.md

**Tests**: constitution에 따라 필수. 각 단계에서 테스트를 먼저 작성한다.

**Organization**: spec.md의 사용자 스토리별로 구성한다. 새로 만들지 않고 기존 구현의 차이를
메우므로, 일부 테스트는 현재 코드에서 바로 통과한다. 각 테스트 작업의 **기대 결과**와 실제가
다르면 구현으로 넘어가기 전에 원인을 확인한다.

## 공통 규칙

- 기존 테스트를 삭제, skip, 완화하지 않는다.
- `any`, `@ts-ignore`, `console.log`를 사용하지 않는다. `src/client/`는 수정하지 않는다.
- DB 스키마, 마이그레이션, 패키지를 변경하지 않는다.
- 에러 메시지는 `data-model.md`의 문자열을 글자 그대로 사용한다.
- 날짜에 의존하는 테스트는 `jest.useFakeTimers()`와 `jest.setSystemTime()`으로 시각을 고정하고
  `afterEach`에서 `jest.useRealTimers()`로 복원한다.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 같은 단계에서 미완료 작업에 의존하지 않고 다른 파일을 다루므로 병렬 가능
- **[Story]**: US1(제목만으로 등록), US2(상세 정보 설정), US3(잘못된 입력 안내)

## Phase 1: Setup

**Purpose**: 작업 전 기준 상태 확인

- [X] T001 저장소 루트에서 `npm test`와 `npx tsc --noEmit --incremental false`를 실행해 기준
  결과를 확인한다(`__tests__/api/tickets.test.ts` 6개 통과 예상). 다르면 중단하고 보고한다.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 구현 전에 계약을 갱신한다 (FR-016, constitution II)

**⚠️ CRITICAL**: 이 단계가 끝나기 전에는 코드를 수정하지 않는다.

- [X] T002 [P] `docs/API_SPEC.md`의 "1. POST /api/tickets"와 "검증 스키마 (Zod)"의 생성 스키마를
  `specs/001-create-ticket-api/contracts/post-tickets.openapi.yaml`과 `data-model.md`에 맞게
  갱신한다: 에러 표에 400 "날짜는 YYYY-MM-DD 형식으로 입력해주세요", 400 "요청 형식이 올바르지
  않습니다", 500 `INTERNAL_ERROR` "서버 내부 오류가 발생했습니다" 추가; 타입 오류의 메시지 매핑
  (`research.md` R3); 날짜 실존 검사와 연도 0000 거부; 종료예정일의 "오늘"은 `Asia/Seoul` 기준.
  다른 엔드포인트의 절은 바꾸지 않는다.
- [X] T003 [P] `docs/REQUIREMENTS.md`의 FR-001 처리 규칙에서 "칼럼에 티켓이 없을 경우
  position = 0"을 "-1024 (최솟값을 0으로 간주)"로 고치고, 검증 에러 메시지 표에 T002의 400
  메시지 2종을 추가한다.
- [X] T004 [P] `docs/TEST_CASES.md`의 TC-API-001 표에 다음 시나리오를 추가한다: 001-12 날짜 형식
  오류, 001-13 없는 날짜·연도 0000·빈 문자열, 001-14 잘못된 JSON, 001-15 객체가 아닌 본문,
  001-16 타입 오류, 001-17 서비스 예외 500(내부 정보 미노출), 001-18 시스템 필드 무시,
  001-19 `Asia/Seoul` 날짜 경계, 001-20 제목 200자·설명 1000자 허용, 001-21 빈 Backlog의 첫
  position -1024. 입력과 기대 결과는 `data-model.md`를 따른다.

**Checkpoint**: 세 문서의 규칙과 메시지가 서로 일치한다.

---

## Phase 3: User Story 1 - 제목만으로 할 일 등록 (Priority: P1) 🎯 MVP

**Goal**: 제목만으로 생성하면 기본값과 맨 위 순서가 적용되고, 시각이 정확하게 반환된다.

**Independent Test**: 제목 하나로 생성해 201, `BACKLOG`, `MEDIUM`, null 필드를 확인하고, 두 번째
티켓의 position이 1024 작은지, 생성 시각이 실제 UTC와 맞는지 확인한다.

### Tests for User Story 1 (REQUIRED) ⚠️

- [X] T005 [P] [US1] `__tests__/services/ticketService.test.ts`를 신규 작성한다
  (`@jest-environment node`). `jest.mock('@/server/db', factory)`로
  `select().from().where()`와 `insert().values().returning()` 체인을 대체하고 실제
  `ticketService.create`를 호출한다. 검증: min이 `null`이면 values의 position이 -1024(001-21);
  min이 -1024면 -2048(001-10); 생략 입력은 priority `MEDIUM`, description·plannedStartDate·dueDate
  `null`; values에 status·startedAt·completedAt을 지정하지 않음; 반환된 startedAt·completedAt이
  `null`(001-11). **기대 결과: 현재 코드에서 통과** (기존 동작 고정).
- [X] T006 [P] [US1] `__tests__/services/dbConnection.test.ts`를 신규 작성한다
  (`@jest-environment node`). `postgres`와 `drizzle-orm/postgres-js`를 mock 처리하고,
  `process.env.DATABASE_URL`에 더미 값을 설정한 뒤 `jest.isolateModules`로 `@/server/db`를
  불러온다. `globalThis`의 `postgresClient`는 테스트 전에 제거한다. 검증: `postgres`가
  `(url, { connection: { TimeZone: 'UTC' } })`로 호출된다. 더미 URL에는 실제 접속 정보를 쓰지
  않는다. **기대 결과: 실패**.

### Implementation for User Story 1

- [X] T007 [US1] `src/server/db/index.ts`에서
  `postgres(connectionString, { connection: { TimeZone: 'UTC' } })`로 세션 시간대를 고정하고
  이유를 한 줄 주석으로 남긴다(`research.md` R5). T006이 통과해야 한다.
- [X] T008 [US1] `npm test`를 실행해 T005, T006과 기존 title-only 테스트(001-1)가 통과하는지
  확인한다. T005가 실패할 때만 `src/server/services/ticketService.ts`를 수정한다.

**Checkpoint**: 제목만으로 생성하는 흐름이 서비스 단위에서 확인된다. 실제 시각 값은 T019에서
확인한다.

---

## Phase 4: User Story 2 - 상세 정보를 함께 설정 (Priority: P2)

**Goal**: 모든 선택 필드를 반영하고, 한국 날짜 기준 오늘인 종료예정일을 허용한다.

**Independent Test**: 모든 필드로 생성해 입력값이 반영되는지, 서울의 오늘을 종료예정일로 보내
201이 나오는지 확인한다.

### Tests for User Story 2 (REQUIRED) ⚠️

- [X] T009 [P] [US2] `__tests__/shared/date.test.ts`를 신규 작성한다 (`@jest-environment node`).
  `@/shared/utils/date`의 `getTodayInSeoul(): string` 검증: `2026-01-31T14:59:59.999Z` →
  `2026-01-31`, `2026-01-31T15:00:00.000Z` → `2026-02-01`, `2026-12-31T15:00:00.000Z` →
  `2027-01-01`. **기대 결과: 실패** (모듈 없음).
- [X] T010 [P] [US2] `__tests__/api/tickets.test.ts`에 케이스를 추가한다: 시스템 시각의 서울 날짜와
  같은 dueDate는 201; 과거인 plannedStartDate는 201; 제목 200자와 설명 1000자는 201(001-20).
  기존 전체 필드 테스트(001-2)는 그대로 둔다. **기대 결과: 현재 코드에서 통과**.

### Implementation for User Story 2

- [X] T011 [US2] `src/shared/utils/date.ts`에 `getTodayInSeoul()`을 구현한다.
  `Intl.DateTimeFormat`의 `formatToParts`와 `timeZone: 'Asia/Seoul'`로 `YYYY-MM-DD`를 조합한다
  (`research.md` R1). T009가 통과해야 한다. 스키마에 적용하는 작업은 T015에서 한다.

**Checkpoint**: T009, T010과 기존 테스트가 통과한다.

---

## Phase 5: User Story 3 - 잘못된 입력 안내 (Priority: P3)

**Goal**: 모든 잘못된 요청과 서버 실패에 정해진 형식과 한국어 메시지를 반환하고, 검증 실패는
저장하지 않는다. 우선순위는 P3이지만 **출시 전 필수**이다.

**Independent Test**: 규칙을 하나씩 어겨 상태 코드와 `{ error: { code, message } }`를 확인하고,
400 요청에서 `ticketService.create`가 호출되지 않는지 확인한다.

### Tests for User Story 3 (REQUIRED) ⚠️

- [X] T012 [P] [US3] `__tests__/api/tickets.test.ts`에 400 케이스를 추가하고 `error` 객체를
  `toEqual`로 비교한다: 빈 제목(001-4), 공백 제목(001-5), 설명 1001자(001-7); dueDate와
  plannedStartDate의 `2026/02/15`(001-12); `2026-02-30`, `2026-13-01`, `0000-01-01`, `""`(001-13);
  본문 `null`, `[]`, `"text"`(001-15); `title: 5`, `description: null`, `priority: 5`,
  `dueDate: 5`(001-16, 메시지는 `data-model.md`). 날짜 경계(001-19): 시각
  `2026-01-31T15:00:00Z`에서 `2026-01-31`은 400, `2026-02-01`은 201이고,
  `2026-01-31T14:59:59.999Z`에서 `2026-01-31`은 201. `createRequest`의 매개변수는 `unknown`으로
  넓힌다. **기대 결과**: 날짜 형식·없는 날짜 일부, 객체가 아닌 본문, 타입 오류, 서울 경계의
  거부 케이스는 실패하고 001-4·5·7은 통과.
- [X] T013 [P] [US3] `__tests__/api/tickets.errors.test.ts`를 신규 작성한다
  (`@jest-environment node`). 수동 mock 대신
  `jest.mock('@/server/services/ticketService', () => ({ create: jest.fn() }))`를 사용하고
  `beforeEach`에서 mock을 초기화한다. 검증: 깨진 JSON 문자열 `{"title":`은 400
  `VALIDATION_ERROR` "요청 형식이 올바르지 않습니다"(001-14); `create`가 DB 정보를 담은 Error로
  reject하면 500이고 본문이 정확히 `{ error: { code: 'INTERNAL_ERROR', message: '서버 내부 오류가
  발생했습니다' } }`(001-17, 원본 메시지 미노출); `console.error`는 `jest.spyOn`으로 mock 처리 후
  복원; 검증 실패 요청에서는 `create` 미호출(SC-004); 본문에 id·status·position·startedAt·
  completedAt을 넣으면 `create` 인자에 해당 키가 없음(001-18). **기대 결과**: JSON과 500 케이스는
  실패, 나머지는 통과.
  `specs/001-create-ticket-api/research.md` R6의 `jest.spyOn` 설명도 이 방식으로 갱신한다.

### Implementation for User Story 3

- [X] T014 [P] [US3] `src/server/middleware/errorResponse.ts`를 신규 작성한다.
  `errorResponse(status: number, code: ErrorCode, message: string)`는
  `NextResponse.json({ error: { code, message } }, { status })`를 반환한다. `ErrorCode`는
  `docs/API_SPEC.md`의 에러 코드 3종을 `const` 객체 + `typeof` 패턴으로 정의한다(enum 금지).
- [X] T015 [US3] `src/shared/validations/ticket.ts`를 `data-model.md`대로 수정한다(T011 이후):
  루트 `z.object`와 title·description에 `invalid_type_error` "요청 형식이 올바르지 않습니다"
  (title 누락은 `required_error` 유지); priority의 `errorMap` 유지; 두 날짜 필드가 공유하는 날짜
  스키마(`invalid_type_error`와 정규식, 실존 검사 모두 "날짜는 YYYY-MM-DD 형식으로
  입력해주세요", 연도 0000 거부); dueDate는 `getTodayInSeoul()` 이상. refine은 regex 실패 후에도
  실행되므로 어떤 문자열에도 예외를 던지지 않게 `toISOString()` 전에 유효성을 확인하고, 과거
  검사는 날짜가 유효할 때만 실패시킨다(`research.md` R2). 빈 문자열도 거부한다.
  "요청 형식이 올바르지 않습니다"는 `INVALID_REQUEST_MESSAGE`로 export한다.
- [X] T016 [US3] `app/api/tickets/route.ts`를 수정한다(T014, T015 이후): `request.json()`을
  `unknown`으로 받고 자체 `try/catch`에서 400 `INVALID_REQUEST_MESSAGE` 반환; 검증 실패는 첫
  issue 메시지로 400; `ticketService.create`는 별도 `try/catch`로 감싸 `console.error`로 기록하고
  500 `INTERNAL_ERROR` "서버 내부 오류가 발생했습니다" 반환; 모든 에러는 `errorResponse` 사용.
  position 계산과 DB 접근을 넣지 않는다.
- [X] T017 [US3] `npm test`를 실행해 T012, T013을 포함한 모든 테스트가 통과하는지 확인한다.

**Checkpoint**: 세 사용자 스토리의 자동 테스트가 모두 통과한다.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T018 `npm test`와 `npx tsc --noEmit --incremental false`를 실행한다. 변경 파일에 `any`,
  `@ts-ignore`, `console.log`가 없는지, `docs/TEST_CASES.md`의 001-1~001-21에 대응하는 테스트가
  있는지 확인한다(SC-001).
- [X] T019 `specs/001-create-ticket-api/quickstart.md`의 실제 DB 확인을 수행한다(개발 서버 재시작
  후, 로컬 개발 DB만). 개발 DB에 행이 추가됨을 먼저 알린다. position 차이 1024, 생성 시각과
  실제 UTC의 차이 1분 이내(SC-006), 400 요청 뒤 행 수 불변, 서버 재시작 후 데이터 유지(SC-005)를
  기록한다. 응답 시간은 참고값만 기록하고 p95 검증(SC-003)은 미측정으로 보고한다. 확인용 행
  삭제는 사용자 승인 후 생성된 `id`를 지정해서만 하며, 승인이 없으면 남겨 둔다.

---

## Dependencies & Execution Order

```text
T001 → {T002, T003, T004}
     → US1: {T005, T006} → T007 → T008
     → US2: {T009, T010} → T011
     → US3: {T012, T013} → T014, T015 → T016 → T017
     → T018 → T019
```

- US1은 Phase 2 이후 독립적으로 진행할 수 있다.
- US2는 US1에 의존하지 않는다. 단, `getTodayInSeoul()`의 스키마 적용(T015)은 US3에서 한다.
- US3의 T015는 US2의 T011에 의존한다.
- T010과 T012는 같은 파일을 수정하므로 순서대로 진행한다.
- T014는 T015와 병렬로 작성할 수 있고, T012·T013의 실패 확인 뒤에 시작한다.

## Parallel Opportunities

| 단계 | 병렬 작업 |
|------|-----------|
| Phase 2 | T002, T003, T004 |
| US1 | T005, T006 |
| US2 | T009, T010 |
| US3 | T012, T013 (테스트 작성), 이후 T014와 T015 |

```text
# US1 예시
T005: __tests__/services/ticketService.test.ts
T006: __tests__/services/dbConnection.test.ts
```

## Implementation Strategy

### MVP First (User Story 1)

Phase 1 → 2 → 3을 마치고 US1을 확인한다. 기존 코드에 생성 흐름이 있으므로 이 단계의 코드
변경은 시간대 수정뿐이다. **MVP는 개발 확인 지점이며 출시 기준이 아니다.** 출시에는 US2, US3와
Phase 6이 모두 필요하다. US3 전에는 날짜 형식 검사와 500 처리가 없다.

### Incremental Delivery

US1 (시각 정확성) → US2 (서울 날짜 함수) → US3 (검증·에러 처리) → 실제 DB 확인

## Notes

- 커밋은 사용자가 요청할 때만 하며, 메시지에 `Co-Authored-By`를 넣지 않는다.
- 이 기능 이전의 미커밋 변경은 이 작업의 커밋과 섞지 않는다.
