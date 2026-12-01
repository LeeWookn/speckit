# Data Model: 티켓 생성

엔티티와 스키마의 정의는 `docs/DATA_MODEL.md`를 따른다. **스키마 변경은 없다.**

## Ticket (생성 시 값)

| 필드 | 출처 | 생성 시 값 |
|------|------|------------|
| id | DB | 자동 증가 |
| title | 입력 | 입력한 그대로 |
| description | 입력 | 생략 시 `null` |
| status | 시스템 | `BACKLOG` (DB 기본값) |
| priority | 입력 | 생략 시 `MEDIUM` |
| position | 서비스 | `(BACKLOG의 min(position) ?? 0) - 1024` |
| plannedStartDate | 입력 | 생략 시 `null` |
| dueDate | 입력 | 생략 시 `null` |
| startedAt | 시스템 | `null` |
| completedAt | 시스템 | `null` |
| createdAt, updatedAt | DB | `now()` (UTC 세션) |

DB의 `position` 기본값 `1`은 서비스가 항상 값을 지정하므로 이 경로에서는 사용되지 않는다.

## 입력 검증 규칙 (CreateTicketInput)

| 필드 | 필수 | 규칙 | 위반 메시지 |
|------|------|------|-------------|
| (본문) | O | JSON 객체 | 요청 형식이 올바르지 않습니다 |
| title | O | 문자열 | 누락: 제목을 입력해주세요 / 타입: 요청 형식이 올바르지 않습니다 |
| | | 1자 이상, 공백만 불가 | 제목을 입력해주세요 |
| | | 200자 이하 (공백 포함) | 제목은 200자 이내로 입력해주세요 |
| description | X | 문자열 | 요청 형식이 올바르지 않습니다 |
| | | 1000자 이하 | 설명은 1000자 이내로 입력해주세요 |
| priority | X | `LOW`, `MEDIUM`, `HIGH` | 우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요 |
| plannedStartDate | X | 실존하는 `YYYY-MM-DD` | 날짜는 YYYY-MM-DD 형식으로 입력해주세요 |
| dueDate | X | 실존하는 `YYYY-MM-DD` | 날짜는 YYYY-MM-DD 형식으로 입력해주세요 |
| | | `Asia/Seoul` 오늘 이후(오늘 포함) | 종료예정일은 오늘 이후 날짜를 선택해주세요 |

- 선택 필드의 명시적 `null`은 타입 오류이다.
- 정의되지 않은 필드는 제거한다.
- 타입 `CreateTicketInput`은 `src/shared/types`의 기존 정의를 유지한다.

## 상태 전이

생성은 `BACKLOG` 진입만 다룬다. 다른 전이는 범위 밖이다.
