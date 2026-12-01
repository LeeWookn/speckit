# Research: 티켓 생성 API

미해결 항목 없음. 사용자 결정 3건은 spec.md의 Clarifications에 기록했다.

## R1. "오늘"의 계산

- **Decision**: `src/shared/utils/date.ts`에서 `Intl.DateTimeFormat`의 `formatToParts`와
  `timeZone: 'Asia/Seoul'`로 `YYYY-MM-DD`를 만든다.
- **Rationale**: 서버 시간대와 무관하고 프론트엔드와 공유할 수 있으며 의존성이 필요 없다.
  Jest fake timer로 고정한 시각에도 적용된다.
- **Alternatives**: UTC+9 고정 연산(시간대 의도가 코드에 드러나지 않음), `format()` 결과를 그대로
  사용(로케일 데이터에 따라 형식이 달라질 수 있음), 날짜 라이브러리(새 의존성).

## R2. 날짜 검증

- **Decision**: 정규식 `^\d{4}-\d{2}-\d{2}$` 검사 후, UTC로 파싱한 결과가 유효하고 다시 만든
  문자열이 입력과 같은지 확인한다. 연도 `0000`은 거부한다. 두 날짜 필드가 같은 스키마를 쓴다.
- **Rationale**: 확인 결과 `2026-02-30`은 오류 없이 `2026-03-02`가 된다. `2026-13-01`처럼
  파싱할 수 없는 값은 `toISOString()`이 예외를 던지므로 먼저 유효성을 검사해야 한다.
  PostgreSQL은 연도 0을 받지 않는다.
- **Alternatives**: 정규식만 사용(없는 날짜가 DB까지 전달되어 500), `z.string().date()`
  (연도 0 처리와 메시지 지정을 별도로 확인해야 함).
- **주의**: Zod 3.25.76에서는 `regex`가 실패해도 뒤의 `refine`이 실행된다. 첫 issue는 형식
  오류이지만, refine 함수는 어떤 문자열에도 예외를 던지지 않아야 한다. 과거 날짜 검사는 날짜가
  유효할 때만 실패로 판정한다.

## R3. 에러 메시지 매핑

- **Decision**: 응답에는 `error.errors[0].message`를 사용하고, 모든 issue에 한국어 메시지가
  나오도록 스키마에 지정한다.

| 입력 | 메시지 |
|------|--------|
| 루트가 객체가 아님 (`null`, 배열, 문자열) | 요청 형식이 올바르지 않습니다 |
| `title` 누락 | 제목을 입력해주세요 (`required_error`) |
| `title`, `description`의 타입 오류 (`null` 포함) | 요청 형식이 올바르지 않습니다 (`invalid_type_error`) |
| `priority`의 모든 오류 | 우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요 (`errorMap`) |
| 날짜 필드의 타입·형식 오류 | 날짜는 YYYY-MM-DD 형식으로 입력해주세요 |

- **Rationale**: Zod 3.25.76에서 확인한 결과, 지정하지 않은 루트·타입 오류는 영문 기본 메시지가
  나온다.
- **Alternatives**: Route Handler에서 issue 코드별 변환(검증 규칙이 두 곳으로 나뉨).
- 알 수 없는 필드는 `z.object`의 기본 동작(제거)을 유지한다.

## R4. 에러 응답과 500 처리

- **Decision**: `src/server/middleware/errorResponse.ts`의 함수 하나로 에러 응답을 만든다.
  JSON 파싱의 `try/catch`와 서비스 호출의 `try/catch`를 분리한다. 500에서는 원인을
  `console.error`로 서버에만 기록한다.
- **Rationale**: 하나로 묶으면 파싱 오류와 서버 오류가 섞인다. 뒤따르는 API들이 같은 함수를 쓴다.
  `CLAUDE.md`가 금지하는 것은 `console.log` 커밋이며, 기록이 없으면 500의 원인을 알 수 없다.
- **Alternatives**: Next.js `middleware.ts`(Route Handler의 예외를 잡지 못함), 고차 함수 래퍼
  (엔드포인트가 하나인 지금은 과함).

## R5. 시각 저장의 9시간 오차

- **관측** (읽기 쿼리): DB 세션 시간대는 `Asia/Seoul`이고 `now()::timestamp`는 한국 시간을
  반환한다. Drizzle은 `timestamp` 값을 UTC로 해석하므로, 07:22Z에 생성한 값이 16:22Z로 읽힌다.
- **Decision**: `postgres(url, { connection: { TimeZone: 'UTC' } })`로 세션 시간대를 고정한다.
- **Rationale**: `DATA_MODEL.md`의 스키마와 마이그레이션을 바꾸지 않고, DB 기본값과 앱이 쓰는
  값(`$onUpdate`)의 기준이 같아진다.
- **Alternatives**: `timestamptz`로 변경(명세 변경과 마이그레이션 필요, 이후 검토 가능),
  서비스에서 시각 지정(다른 insert 경로에는 적용되지 않음), DB 서버 설정 변경(환경마다 필요).
- **검증**: 설정 후 quickstart에서 생성 시각이 실제 UTC와 1분 이내인지 확인한다.

## R6. 테스트 전략

- **Decision**: API 테스트는 기존 서비스 mock을 사용한다. 실패 처리 케이스는 별도 파일
  (`__tests__/api/tickets.errors.test.ts`)에서 `jest.fn()` factory mock으로 서비스 실패를
  주입하고 호출 여부를 확인하며, `console.error`는 mock 처리 후 복원한다. 서비스 테스트는
  `jest.mock('@/server/db', factory)`로 쿼리 체인을 대체해 insert에 전달된 값을 확인한다.
- **Rationale**: 001-10은 position을 흉내 내는 mock이 아니라 실제 서비스 로직으로 검증해야 한다.
  테스트가 로컬 DB 상태에 의존하지 않는다.
- **Alternatives**: 테스트 DB 통합 테스트(DB 준비와 데이터 정리 절차가 필요, 이번 범위 제외).
- 날짜에 의존하는 테스트는 기존처럼 `jest.setSystemTime`으로 고정한다.
