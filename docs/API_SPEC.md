# Tika - API 명세서 (API_SPEC.md)

> Base URL: `/api`
> 인증: 없음 (MVP - 단일 사용자)
> Content-Type: application/json
> Timezone: Asia/Seoul

---

## 공통 규칙

### 에러 응답 형식

모든 에러는 동일한 구조로 반환한다.

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "사람이 읽을 수 있는 에러 메시지"
  }
}
```

### HTTP 상태 코드

| 코드 | 의미 | 사용 |
|------|------|------|
| 200 | OK | 조회, 수정, 상태 변경 성공 |
| 201 | Created | 티켓 생성 성공 |
| 204 | No Content | 삭제 성공 |
| 400 | Bad Request | 요청 검증 실패 (Zod 검증 에러) |
| 404 | Not Found | 존재하지 않는 리소스 |
| 500 | Internal Server Error | 서버 내부 오류 |

### 에러 코드 정의

| 코드 | 의미 |
|------|------|
| VALIDATION_ERROR | 요청 데이터 검증 실패 |
| TICKET_NOT_FOUND | 티켓을 찾을 수 없음 |
| INTERNAL_ERROR | 서버 내부 오류 |

모든 엔드포인트는 처리하지 못한 예외에 500 `INTERNAL_ERROR` "서버 내부 오류가 발생했습니다"를 반환한다.

### 날짜 필드 구분

| 필드명 | 타입 | 형식 | 입력 주체 | 설명 |
|--------|------|------|----------|------|
| plannedStartDate | DATE | YYYY-MM-DD | 사용자 | 시작예정일 |
| dueDate | DATE | YYYY-MM-DD | 사용자 | 종료예정일 |
| startedAt | TIMESTAMP | ISO 8601 | 시스템 | 시작일 (TODO 이동 시 자동) |
| completedAt | TIMESTAMP | ISO 8601 | 시스템 | 종료일 (Done 이동 시 자동) |
| createdAt | TIMESTAMP | ISO 8601 | 시스템 | 생성 시각 |
| updatedAt | TIMESTAMP | ISO 8601 | 시스템 | 수정 시각 |

---

## 1. POST /api/tickets

**설명**: 새 티켓을 생성하여 Backlog에 추가한다.
**관련 FR**: FR-001 (티켓 생성)

### Request Body

| 필드 | 타입 | 필수 | 제약조건 | 기본값 | 설명 |
|------|------|------|----------|--------|------|
| title | string | O | 1~200자, 공백만 불가 | - | 티켓 제목 |
| description | string | X | 최대 1000자 | null | 상세 설명 |
| priority | string | X | LOW \| MEDIUM \| HIGH | MEDIUM | 우선순위 |
| plannedStartDate | string | X | 실제로 존재하는 YYYY-MM-DD | null | 시작예정일 |
| dueDate | string | X | 실제로 존재하는 YYYY-MM-DD, 오늘 이후(오늘 포함, Asia/Seoul 기준) | null | 종료예정일 |

```json
{
  "title": "API 설계 문서 작성",
  "description": "REST API 엔드포인트와 요청/응답 형식을 정의한다",
  "priority": "HIGH",
  "plannedStartDate": "2026-02-10",
  "dueDate": "2026-02-15"
}
```

### 처리 규칙

- status는 항상 `BACKLOG`로 설정
- position은 해당 칼럼의 `min(position) - 1024` (맨 위 배치). 칼럼이 비어 있으면 최솟값을 0으로 보아 `-1024`
- createdAt, updatedAt 자동 설정
- 정의되지 않은 필드는 무시한다. 선택 필드는 생략하며, 명시적 `null`은 타입 오류이다

### Response 201 Created

```json
{
  "id": 1,
  "title": "API 설계 문서 작성",
  "description": "REST API 엔드포인트와 요청/응답 형식을 정의한다",
  "status": "BACKLOG",
  "priority": "HIGH",
  "position": -1024,
  "plannedStartDate": "2026-02-10",
  "dueDate": "2026-02-15",
  "startedAt": null,
  "completedAt": null,
  "createdAt": "2026-02-01T09:00:00.000Z",
  "updatedAt": "2026-02-01T09:00:00.000Z"
}
```

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 제목 누락 | "제목을 입력해주세요" |
| 400 | VALIDATION_ERROR | 제목 200자 초과 | "제목은 200자 이내로 입력해주세요" |
| 400 | VALIDATION_ERROR | 제목 공백만 입력 | "제목을 입력해주세요" |
| 400 | VALIDATION_ERROR | 설명 1000자 초과 | "설명은 1000자 이내로 입력해주세요" |
| 400 | VALIDATION_ERROR | 잘못된 우선순위 값 | "우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요" |
| 400 | VALIDATION_ERROR | 과거 종료예정일 | "종료예정일은 오늘 이후 날짜를 선택해주세요" |
| 400 | VALIDATION_ERROR | 날짜 형식 오류, 존재하지 않는 날짜(연도 0000 포함), 빈 문자열, 날짜 필드의 타입 오류 | "날짜는 YYYY-MM-DD 형식으로 입력해주세요" |
| 400 | VALIDATION_ERROR | JSON으로 해석할 수 없는 본문, 객체가 아닌 본문, title·description의 타입 오류 | "요청 형식이 올바르지 않습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 (내부 정보는 노출하지 않음) | "서버 내부 오류가 발생했습니다" |

> priority의 모든 오류(타입 오류 포함)는 우선순위 메시지를 사용한다. 여러 규칙을 어기면 에러 하나만 반환한다.

---

## 2. GET /api/tickets

**설명**: 전체 티켓을 칼럼별로 그룹화하여 조회한다 (보드 렌더링용).
**관련 FR**: FR-002 (보드 조회), FR-008 (오버듀 판정)

### Query Parameters

없음 (전체 티켓을 칼럼별로 반환)

### 처리 규칙

- 4개 칼럼(BACKLOG, TODO, IN_PROGRESS, DONE)별로 티켓을 그룹화
- 각 칼럼 내 정렬: position 오름차순
- 각 티켓에 `isOverdue` 파생 필드 포함 (`dueDate < 오늘 AND status ≠ DONE`)
- "오늘"은 `Asia/Seoul` 기준 날짜이다
- Done 칼럼: `completedAt` 기준 24시간 이내(정확히 24시간 포함) 티켓만 포함
- `total`은 응답에 포함된 티켓 수이다

### Response 200 OK

```json
{
  "board": {
    "BACKLOG": [
      {
        "id": 7,
        "title": "알림 기능 조사",
        "description": null,
        "status": "BACKLOG",
        "priority": "LOW",
        "position": 1,
        "plannedStartDate": null,
        "dueDate": null,
        "startedAt": null,
        "completedAt": null,
        "createdAt": "2026-02-01T09:00:00.000Z",
        "updatedAt": "2026-02-01T09:00:00.000Z",
        "isOverdue": false
      }
    ],
    "TODO": [
      {
        "id": 5,
        "title": "로그인 페이지 구현",
        "description": null,
        "status": "TODO",
        "priority": "HIGH",
        "position": 1,
        "plannedStartDate": "2026-02-03",
        "dueDate": "2026-02-10",
        "startedAt": "2026-02-01T00:00:00.000Z",
        "completedAt": null,
        "createdAt": "2026-02-01T09:00:00.000Z",
        "updatedAt": "2026-02-01T09:00:00.000Z",
        "isOverdue": true
      }
    ],
    "IN_PROGRESS": [],
    "DONE": []
  },
  "total": 2
}
```

---

## 3. GET /api/tickets/:id

**설명**: 특정 티켓의 전체 정보를 조회한다.
**관련 FR**: FR-003 (티켓 상세 조회)

### Path Parameters

| 파라미터 | 타입 | 설명 |
|----------|------|------|
| id | number | 티켓 ID |

### Response 200 OK

```json
{
  "id": 1,
  "title": "API 설계 문서 작성",
  "description": "REST API 엔드포인트와 요청/응답 형식을 정의한다",
  "status": "IN_PROGRESS",
  "priority": "HIGH",
  "position": 1,
  "plannedStartDate": "2026-02-10",
  "dueDate": "2026-02-15",
  "startedAt": "2026-01-28T00:00:00.000Z",
  "completedAt": null,
  "createdAt": "2026-02-01T09:00:00.000Z",
  "updatedAt": "2026-02-01T09:00:00.000Z",
  "isOverdue": false
}
```

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 올바르지 않은 ID (양의 정수가 아니거나 2147483647 초과) | "티켓 ID가 올바르지 않습니다" |
| 404 | TICKET_NOT_FOUND | 존재하지 않는 ID | "티켓을 찾을 수 없습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 | "서버 내부 오류가 발생했습니다" |

---

## 4. PATCH /api/tickets/:id

**설명**: 티켓의 제목, 설명, 우선순위, 시작예정일, 종료예정일을 수정한다 (부분 업데이트).
**관련 FR**: FR-004 (티켓 수정)

### Path Parameters

| 파라미터 | 타입 | 설명 |
|----------|------|------|
| id | number | 티켓 ID |

### Request Body (모든 필드 선택)

| 필드 | 타입 | 제약조건 | 설명 |
|------|------|----------|------|
| title | string | 1~200자, 공백만 불가 | 제목 변경 |
| description | string \| null | 최대 1000자. null이면 삭제 | 설명 변경 |
| priority | string | LOW \| MEDIUM \| HIGH | 우선순위 변경 |
| plannedStartDate | string \| null | YYYY-MM-DD. null이면 삭제 | 시작예정일 변경 |
| dueDate | string \| null | YYYY-MM-DD, 오늘 이후. null이면 삭제 | 종료예정일 변경 |

```json
{
  "title": "API 설계 문서 작성 (수정)",
  "priority": "MEDIUM",
  "plannedStartDate": "2026-02-12"
}
```

### 처리 규칙

- 전송된 필드만 업데이트 (PATCH)
- updatedAt 자동 갱신
- status, position, startedAt, completedAt은 이 API로 수정 불가 (보내면 무시한다)
- 빈 객체 `{}`는 허용하며 updatedAt만 갱신한다
- 날짜는 생성과 같은 규칙을 적용한다 (실제로 존재하는 YYYY-MM-DD, 종료예정일은 Asia/Seoul 기준 오늘 이후)
- 검사 순서: ID → 요청 본문 → 티켓 존재 여부

### Response 200 OK

수정된 티켓 전체 데이터 (GET /api/tickets/:id와 동일한 형식)

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 제목 200자 초과 | "제목은 200자 이내로 입력해주세요" |
| 400 | VALIDATION_ERROR | 설명 1000자 초과 | "설명은 1000자 이내로 입력해주세요" |
| 400 | VALIDATION_ERROR | 잘못된 우선순위 값 | "우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요" |
| 400 | VALIDATION_ERROR | 과거 종료예정일 | "종료예정일은 오늘 이후 날짜를 선택해주세요" |
| 400 | VALIDATION_ERROR | 빈 제목, 공백만 입력 | "제목을 입력해주세요" |
| 400 | VALIDATION_ERROR | 날짜 형식 오류, 존재하지 않는 날짜, 날짜 필드의 타입 오류 | "날짜는 YYYY-MM-DD 형식으로 입력해주세요" |
| 400 | VALIDATION_ERROR | 해석할 수 없는 본문, 객체가 아닌 본문, title·description의 타입 오류 | "요청 형식이 올바르지 않습니다" |
| 400 | VALIDATION_ERROR | 올바르지 않은 ID (양의 정수가 아니거나 2147483647 초과) | "티켓 ID가 올바르지 않습니다" |
| 404 | TICKET_NOT_FOUND | 존재하지 않는 ID | "티켓을 찾을 수 없습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 | "서버 내부 오류가 발생했습니다" |

---

## 5. PATCH /api/tickets/:id/complete

**설명**: 티켓을 Done 상태로 완료 처리하고, 종료일(completedAt)을 자동 설정한다.
**관련 FR**: FR-005 (티켓 완료)

### Path Parameters

| 파라미터 | 타입 | 설명 |
|----------|------|------|
| id | number | 티켓 ID |

### Request Body

없음

### 처리 규칙

- status를 `DONE`으로 변경
- `completedAt`을 현재 시각으로 설정
- position은 Done 칼럼의 `min(position) - 1024` (맨 위 배치)
- updatedAt 자동 갱신

### Response 200 OK

```json
{
  "id": 3,
  "title": "API 설계 문서 작성",
  "description": "REST API 엔드포인트와 요청/응답 형식을 정의한다",
  "status": "DONE",
  "priority": "HIGH",
  "position": -1024,
  "plannedStartDate": "2026-02-10",
  "dueDate": "2026-02-15",
  "startedAt": "2026-01-28T00:00:00.000Z",
  "completedAt": "2026-02-01T15:30:00.000Z",
  "createdAt": "2026-02-01T09:00:00.000Z",
  "updatedAt": "2026-02-01T15:30:00.000Z"
}
```

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 올바르지 않은 ID (양의 정수가 아니거나 2147483647 초과) | "티켓 ID가 올바르지 않습니다" |
| 404 | TICKET_NOT_FOUND | 존재하지 않는 ID | "티켓을 찾을 수 없습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 | "서버 내부 오류가 발생했습니다" |

---

## 6. DELETE /api/tickets/:id

**설명**: 티켓을 영구 삭제한다.
**관련 FR**: FR-006 (티켓 삭제)

### Path Parameters

| 파라미터 | 타입 | 설명 |
|----------|------|------|
| id | number | 티켓 ID |

### 처리 규칙

- 하드 삭제 (soft delete 아님, MVP 기준)

### Response 204 No Content

본문 없음

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 올바르지 않은 ID (양의 정수가 아니거나 2147483647 초과) | "티켓 ID가 올바르지 않습니다" |
| 404 | TICKET_NOT_FOUND | 존재하지 않는 ID | "티켓을 찾을 수 없습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 | "서버 내부 오류가 발생했습니다" |

---

## 7. PATCH /api/tickets/reorder

**설명**: 드래그앤드롭으로 티켓의 상태(칼럼)와 순서를 변경한다. Done으로의 이동은 `/api/tickets/:id/complete`를 사용하고, 그 외 모든 이동(Done에서 나가는 것 포함)은 이 API를 사용한다.
**관련 FR**: FR-007 (상태/순서 변경)

### Request Body

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| ticketId | number | O | 이동할 티켓 ID |
| status | string | O | 대상 칼럼 (BACKLOG \| TODO \| IN_PROGRESS) |
| position | number | O | 저장할 순서 값 (32비트 정수, 음수 가능). 순번(index)이 아니다 |

> **주의**: status에 `DONE`은 허용하지 않는다. Done 이동은 `PATCH /api/tickets/:id/complete`를 사용한다.

```json
{
  "ticketId": 3,
  "status": "IN_PROGRESS",
  "position": 0
}
```

### 처리 규칙

**상태/순서 변경**:
- 대상 티켓의 status와 position 동시 업데이트
- 전체 작업을 트랜잭션으로 처리 (원자성 보장)
- updatedAt 자동 갱신

**position 재계산 로직**:
- 클라이언트가 position을 계산해 보낸다
- 두 카드 사이에 삽입할 때: `(prev + next) / 2`를 **올림**한 값
- 간격이 1 미만이면(대상 칼럼의 다른 티켓과 position이 같으면): 서버가 이동한 티켓을 같은 값을 가진 티켓의 **앞**에 두고, 해당 칼럼 전체를 `0, 1024, 2048, …`로 재정렬
- 그 외에는 받은 position을 그대로 저장
- 맨 앞 삽입: 첫 번째 카드의 position - 1024
- 맨 뒤 삽입: 마지막 카드의 position + 1024

**비즈니스 로직 (startedAt)**:
- TODO로 이동 시: `startedAt = 현재 시각`
- "TODO로 이동"은 다른 상태에서 TODO가 되는 경우이다 (TODO 안의 순서 변경은 유지)
- TODO 또는 DONE에서 BACKLOG로 이동 시: `startedAt = null`
- 그 외 이동: startedAt 변경 없음

**비즈니스 로직 (completedAt)**:
- Done에서 다른 칼럼으로 이동 시: `completedAt = null`

### Response 200 OK

```json
{
  "ticket": {
    "id": 3,
    "title": "API 설계 문서 작성",
    "description": "REST API 엔드포인트와 요청/응답 형식을 정의한다",
    "status": "IN_PROGRESS",
    "priority": "HIGH",
    "position": 0,
    "plannedStartDate": "2026-02-10",
    "dueDate": "2026-02-15",
    "startedAt": "2026-01-28T00:00:00.000Z",
    "completedAt": null,
    "createdAt": "2026-02-01T09:00:00.000Z",
    "updatedAt": "2026-02-01T10:30:00.000Z"
  },
  "affected": [
    { "id": 5, "position": 1024 },
    { "id": 8, "position": 2048 }
  ]
}
```

**affected**: 순서가 변경된 다른 티켓들의 ID와 새 position

### 에러 응답

| 상태 코드 | 코드 | 조건 | 메시지 |
|----------|------|------|--------|
| 400 | VALIDATION_ERROR | 잘못된 status 값 | "상태는 BACKLOG, TODO, IN_PROGRESS 중 선택해주세요" |
| 400 | VALIDATION_ERROR | 해석할 수 없는 본문, 객체가 아닌 본문, ticketId·position 누락 또는 오류 | "요청 형식이 올바르지 않습니다" |
| 404 | TICKET_NOT_FOUND | 존재하지 않는 ticketId | "티켓을 찾을 수 없습니다" |
| 500 | INTERNAL_ERROR | 서버 내부 오류 | "서버 내부 오류가 발생했습니다" |

---

## API 엔드포인트 요약

| # | 메서드 | 경로 | 설명 | 관련 FR |
|---|--------|------|------|---------|
| 1 | POST | /api/tickets | 티켓 생성 | FR-001 |
| 2 | GET | /api/tickets | 전체 보드 조회 | FR-002, FR-008 |
| 3 | GET | /api/tickets/:id | 티켓 상세 조회 | FR-003 |
| 4 | PATCH | /api/tickets/:id | 티켓 수정 | FR-004 |
| 5 | PATCH | /api/tickets/:id/complete | 티켓 완료 | FR-005 |
| 6 | DELETE | /api/tickets/:id | 티켓 삭제 | FR-006 |
| 7 | PATCH | /api/tickets/reorder | 상태/순서 변경 (DnD) | FR-007 |

---

## 프론트엔드 DnD 라우팅 규칙

프론트엔드에서 드래그앤드롭 이벤트 발생 시, 대상 칼럼에 따라 호출할 API를 분기한다.

| 이동 방향 | 호출 API | 비고 |
|-----------|----------|------|
| 아무 칼럼 → Done | `PATCH /api/tickets/:id/complete` | completedAt 자동 설정 |
| Done → 다른 칼럼 | `PATCH /api/tickets/reorder` | completedAt 초기화 |
| Done 외 칼럼 간 이동 | `PATCH /api/tickets/reorder` | startedAt 규칙 적용 |
| 같은 칼럼 내 순서 변경 | `PATCH /api/tickets/reorder` | position만 변경 |

---

## 검증 스키마 (Zod)

프론트엔드 폼과 백엔드 API에서 동일한 Zod 스키마를 공유한다. 스키마는 `src/shared/validations/ticket.ts`에 정의한다.

### 생성 스키마 (CreateTicketInput)

`getTodayInSeoul()`은 `Asia/Seoul` 기준 오늘 날짜를 `YYYY-MM-DD`로 반환한다 (`src/shared/utils/date.ts`).
`isRealDate()`는 연도 0000이 아닌 실제로 존재하는 날짜인지 확인하며, 어떤 문자열에도 예외를 던지지 않는다.

```typescript
const INVALID_REQUEST_MESSAGE = '요청 형식이 올바르지 않습니다';
const INVALID_DATE_MESSAGE = '날짜는 YYYY-MM-DD 형식으로 입력해주세요';

const dateSchema = z.string({ invalid_type_error: INVALID_DATE_MESSAGE })
  .regex(/^\d{4}-\d{2}-\d{2}$/, INVALID_DATE_MESSAGE)
  .refine(isRealDate, INVALID_DATE_MESSAGE);

const createTicketSchema = z.object({
  title: z.string({ required_error: '제목을 입력해주세요', invalid_type_error: INVALID_REQUEST_MESSAGE })
    .min(1, '제목을 입력해주세요')
    .max(200, '제목은 200자 이내로 입력해주세요')
    .refine(val => val.trim().length > 0, '제목을 입력해주세요'),
  description: z.string({ invalid_type_error: INVALID_REQUEST_MESSAGE })
    .max(1000, '설명은 1000자 이내로 입력해주세요')
    .optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH'], {
    errorMap: () => ({ message: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요' }),
  }).optional(),
  plannedStartDate: dateSchema.optional(),
  dueDate: dateSchema
    .refine(val => !isRealDate(val) || val >= getTodayInSeoul(), '종료예정일은 오늘 이후 날짜를 선택해주세요')
    .optional(),
}, { invalid_type_error: INVALID_REQUEST_MESSAGE });
```

### 수정 스키마 (UpdateTicketInput)

```typescript
const updateTicketSchema = z.object({
  title: z.string()
    .min(1, '제목을 입력해주세요')
    .max(200, '제목은 200자 이내로 입력해주세요')
    .refine(val => val.trim().length > 0, '제목을 입력해주세요')
    .optional(),
  description: z.string()
    .max(1000, '설명은 1000자 이내로 입력해주세요')
    .nullable()
    .optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH'], {
    errorMap: () => ({ message: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요' }),
  }).optional(),
  plannedStartDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  dueDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(val => !val || val >= new Date().toISOString().split('T')[0], '종료예정일은 오늘 이후 날짜를 선택해주세요')
    .nullable()
    .optional(),
});
```

### 순서 변경 스키마 (ReorderTicketInput)

```typescript
const reorderTicketSchema = z.object({
  ticketId: z.number().int().positive(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS'], {
    errorMap: () => ({ message: '상태는 BACKLOG, TODO, IN_PROGRESS 중 선택해주세요' }),
  }),
  position: z.number().int(),
});
```
