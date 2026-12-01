# Implementation Plan: 티켓 생성 API (POST /api/tickets)

**Branch**: `001-create-ticket-api` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-create-ticket-api/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.claude/commands/speckit.plan.md` for the execution workflow.

## Summary

기존 구현(Route Handler, 서비스, Zod 스키마)을 새로 만들지 않고 spec과의 차이를 메운다.

| # | 차이 | 조치 |
|---|------|------|
| 1 | 날짜 형식과 실존 여부를 검사하지 않음 | Zod 스키마에 날짜 검증 추가 |
| 2 | "오늘"을 UTC로 계산 | `Asia/Seoul` 날짜 함수를 `src/shared/`에 추가 |
| 3 | 타입 오류와 객체가 아닌 본문에 영문 기본 메시지 | 모든 필드와 루트에 한국어 메시지 지정 |
| 4 | 잘못된 JSON과 저장 실패를 처리하지 않음 | Route Handler에서 400, 500으로 매핑 |
| 5 | `createdAt`, `updatedAt`이 9시간 앞서게 읽힘 | DB 세션 시간대를 UTC로 고정 |
| 6 | 명세에 새 규칙과 메시지가 없음 | 구현 전에 `docs/` 갱신 |

## Technical Context

**Language/Version**: TypeScript 5.9 (strict)
**Primary Dependencies**: Next.js 15.1.6 (App Router), Zod 3.25, Drizzle ORM 0.38, postgres.js 3.4
**Storage**: 로컬 PostgreSQL (`tickets` 테이블 존재 확인, 세션 시간대 `Asia/Seoul`)
**Testing**: Jest 29 (`next/jest`), API·서비스 테스트는 `node` 환경
**Target Platform**: Node.js 서버 (배포 목표 Vercel, 이번 범위에서 배포 검증 제외)
**Project Type**: web
**Performance Goals**: 생성 응답 p95 300ms 이하
**Constraints**: `docs/API_SPEC.md` 계약 준수, DB 스키마 변경 없음, 새 의존성 없음
**Scale/Scope**: 단일 사용자 MVP, 엔드포인트 1개

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Based on `.specify/memory/constitution.md` (v1.1.0). 설계 기준의 판정이며, 현재 코드의
미준수 항목(II, III, IV)은 이 계획에서 해소한다.

| Gate | 설계 전 | 설계 후 | 근거 |
|------|---------|---------|------|
| Guardrails | PASS | PASS | 삭제·리셋·마이그레이션·패키지 변경 없음. 수동 검증 데이터 정리는 승인 후 수행 |
| I. TypeScript strict | PASS | PASS | 본문은 `unknown`으로 받고 Zod로 좁힘. `any` 없음 |
| II. API contract | PASS | PASS | 새 규칙과 메시지는 `API_SPEC.md`를 먼저 갱신 |
| III. Error format | PASS | PASS | 공통 에러 응답 함수 하나로 400, 500 생성 |
| IV. Zod validation | PASS | PASS | 본문 전체를 검증. path·query 입력 없음 |
| V. Service layer | PASS | PASS | position 계산과 DB 쿼리는 서비스에만 존재 |
| Quality gates | PASS | PASS | 실패하는 테스트를 먼저 작성하고 `npm test`, `tsc --noEmit` 실행 |

## Design

### 요청 처리 흐름

```text
POST /api/tickets
 └ Route Handler (app/api/tickets/route.ts)
    1. request.json()        실패 → 400 "요청 형식이 올바르지 않습니다"
    2. createTicketSchema    실패 → 400 첫 번째 issue의 메시지
    3. ticketService.create  예외 → 500 INTERNAL_ERROR
    4. 201 + Ticket
        └ Service (src/server/services/ticketService.ts)
           BACKLOG의 min(position) 조회 → (없으면 0) - 1024 → insert → Ticket 반환
```

### 계층별 책임

| 계층 | 파일 | 담당 | 하지 않는 것 |
|------|------|------|--------------|
| Zod | `src/shared/validations/ticket.ts` | 타입, 길이, 형식, 허용값, 날짜 규칙, 메시지 | DB 조회, HTTP 응답 |
| Route Handler | `app/api/tickets/route.ts` | JSON 파싱, 검증 호출, 서비스 호출, 상태 코드 매핑 | position 계산, DB 접근 |
| 에러 응답 | `src/server/middleware/errorResponse.ts` | `{ error: { code, message } }` 생성 | 검증, 비즈니스 규칙 |
| Service | `src/server/services/ticketService.ts` | 기본값, position, 저장, `Ticket` 변환 | `NextRequest`·`NextResponse` 사용, 입력 재검증 |
| DB | `src/server/db/index.ts` | 연결, 세션 시간대 UTC | 비즈니스 규칙 |

세부 결정과 대안은 [research.md](./research.md), 검증 규칙은 [data-model.md](./data-model.md),
계약은 [contracts/post-tickets.openapi.yaml](./contracts/post-tickets.openapi.yaml)을 따른다.

### 구현 순서 (TDD)

1. **명세 갱신**
   - `docs/API_SPEC.md`: 새 에러 3종, 500 응답, `Asia/Seoul` 기준, 날짜 실존 검사, 검증 스키마 예시
   - `docs/REQUIREMENTS.md`: 빈 칼럼의 position을 -1024로 수정
   - `docs/TEST_CASES.md`: TC-API-001에 아래 신규 시나리오 추가
2. **실패하는 테스트 작성** (기존 테스트는 삭제하거나 완화하지 않음)
   - API: 001-4, 001-5, 001-7, 날짜 형식·없는 날짜·빈 문자열, 잘못된 JSON, 객체가 아닌 본문,
     타입 오류, 서비스 예외 500(내부 메시지 미노출), 시스템 필드 무시
   - 날짜 경계: `2026-01-31T15:00:00Z`(서울 2월 1일 0시)에 `2026-01-31` 거부,
     `2026-02-01` 허용. 그 1ms 전에는 `2026-01-31` 허용
   - 경계값: 제목 200자, 설명 1000자 허용
   - 서비스(001-10, 001-11): 빈 Backlog → -1024, 최솟값 -1024 → -2048, 기본값 적용
3. **공유 계층**: 서울 날짜 함수, 검증 스키마와 메시지
4. **서버 계층**: 에러 응답 함수, Route Handler, DB 세션 시간대. 서비스는 테스트로 확인하고
   필요한 경우에만 수정
5. **검증**: `npm test`, `tsc --noEmit`, [quickstart.md](./quickstart.md)의 실제 DB 확인

## Project Structure

### Documentation (this feature)

```text
specs/001-create-ticket-api/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── post-tickets.openapi.yaml
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit.tasks에서 생성
```

### Source Code (repository root)

```text
app/api/tickets/route.ts                       # 수정
src/shared/utils/date.ts                       # 신규
src/shared/validations/ticket.ts               # 수정
src/server/middleware/errorResponse.ts         # 신규
src/server/services/ticketService.ts           # 유지 (테스트로 확인)
src/server/services/__mocks__/ticketService.ts # 유지
src/server/db/index.ts                         # 수정
__tests__/api/tickets.test.ts                  # 케이스 추가
__tests__/services/ticketService.test.ts       # 신규
docs/{API_SPEC,REQUIREMENTS,TEST_CASES}.md     # 수정 (구현 전)
```

**Structure Decision**: 기존 Next.js 단일 프로젝트 구조를 유지한다. `src/client/`는 수정하지
않으며, `src/shared/`를 먼저 수정한 뒤 백엔드에 반영한다.

## Risks

- **mock의 한계**: API 테스트는 서비스를, 서비스 테스트는 DB를 mock 처리하므로 실제 SQL, 저장,
  시각 값은 자동 테스트로 확인되지 않는다. quickstart의 실제 DB 확인이 필요하다.
- **기존 데이터**: 시간대 수정 전에 DB 기본값으로 저장된 시각은 9시간 앞선 채 남는다. 이 계획은
  기존 행을 변경하지 않는다.
- **배포 환경**: Vercel/Neon 연결 풀러에서의 접속 옵션 동작은 검증하지 않는다.
- **동시 생성**: position이 중복될 수 있으나 단일 사용자 MVP 범위에서 제외한다.

## Complexity Tracking

해당 없음 (Constitution Check 위반 없음).
