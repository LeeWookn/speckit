<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0 (MINOR: 섹션 추가)
- Modified principles: 없음
- Added sections: Guardrails (절대 준수 사항)
- Modified sections: Governance (Guardrails 예외 불가 조항)
- Removed sections: 없음
- Templates:
  ✅ .specify/templates/plan-template.md (Guardrails 게이트, 버전 표기)
  ✅ .specify/templates/tasks-template.md (파괴적 작업의 승인·복구 안내)
  ✅ .specify/templates/spec-template.md, CLAUDE.md (변경 불필요)
  ⚠ .claude/commands/speckit.tasks.md ("Tests are OPTIONAL" 문구가 품질 게이트와 충돌)
- Follow-up TODOs (규칙 간 해석 확인):
  ⚠ "DB 리셋 대신 SQL로 해결"과 원칙 V의 "raw SQL MUST NOT"의 적용 범위 구분 필요
- Follow-up TODOs (기존 코드·명세의 미준수 및 모호점):
  ⚠ app/api/tickets/route.ts: 잘못된 JSON, 서비스 예외에 정해진 에러 형식 응답 없음 (III)
  ⚠ src/shared/validations/ticket.ts: 날짜 필드에 API_SPEC.md의 YYYY-MM-DD 정규식 없음 (II, IV)
  ⚠ docs/API_SPEC.md: 날짜 형식 오류, 잘못된 JSON, 잘못된 path id의 에러 메시지 미정의 (II, IV)
  ⚠ docs/API_SPEC.md: Timezone은 Asia/Seoul이나 검증 스키마 예시는 UTC 날짜를 비교 (II)
-->

# Tika Constitution

## Core Principles

### I. TypeScript Strict 모드 (NON-NEGOTIABLE)

- `tsconfig.json`의 `strict: true`를 MUST 유지하며, 개별 strict 옵션을 MUST NOT 끈다.
- `any` 타입을 MUST NOT 사용한다. 타입을 알 수 없으면 `unknown`과 타입 가드를 사용한다.
- `@ts-ignore`, `@ts-nocheck`로 타입 오류를 MUST NOT 숨긴다.
- `tsc --noEmit`이 오류 없이 MUST 통과해야 한다.

**Rationale**: 프론트엔드와 백엔드가 `src/shared/`의 타입을 공유하므로, 타입 검사가 느슨해지면
계약 위반이 런타임에야 드러난다.

### II. API 계약 준수

- API의 경로, 메서드, 요청 필드, 성공 응답 본문, HTTP 상태 코드, 에러 코드와 메시지는
  `docs/API_SPEC.md`와 MUST 정확히 일치해야 한다.
- 명세에 없는 필드, 래퍼 객체, 동작을 MUST NOT 추가한다. 204 응답은 본문이 MUST NOT 있다.
- 명세에 오류나 빈틈이 있으면 `docs/API_SPEC.md`를 먼저 수정한 뒤 구현을 MUST 변경한다.

**Rationale**: API 명세는 프론트엔드, 백엔드, 테스트가 함께 의존하는 단일 계약이다.

### III. 통일된 에러 응답 형식

- 모든 에러 응답 본문은 MUST `{ "error": { "code": string, "message": string } }` 형식이며,
  다른 필드를 MUST NOT 포함한다.
- `docs/API_SPEC.md`에 정의된 `code`와 `message`는 MUST 그대로 사용한다.
- 처리하지 못한 예외도 500과 `INTERNAL_ERROR` 코드로 같은 형식을 MUST 반환한다.
- 스택 트레이스, 쿼리, 접속 정보 등 내부 정보를 응답에 MUST NOT 노출한다.

**Rationale**: 클라이언트가 한 가지 방식으로 모든 에러를 처리할 수 있어야 한다.

### IV. Zod 요청 검증

- 클라이언트가 보내는 모든 입력(본문, path 파라미터, query 파라미터)은 서비스 호출 전에
  Zod 스키마로 MUST 검증한다.
- 스키마는 `src/shared/validations/`에 MUST 정의하고 프론트엔드와 백엔드가 공유한다.
- 검증에 실패하면 400과 `VALIDATION_ERROR`를 MUST 반환한다. 단, `docs/API_SPEC.md`가 다른
  응답을 정의한 경우에는 명세를 따른다.
- 검증되지 않은 값을 타입 단언으로 우회해 서비스에 MUST NOT 전달한다.

**Rationale**: TypeScript 타입은 런타임 입력을 보장하지 않는다.

### V. 서비스 계층 분리

- 비즈니스 로직과 DB 쿼리는 `src/server/services/`에 MUST 작성한다. DB 연결과 스키마 정의는
  `src/server/db/`에 둔다.
- `app/api/`의 Route Handler는 요청 파싱, Zod 검증, 서비스 호출, 응답 반환(에러 매핑 포함)만
  MUST 담당한다.
- 서비스는 `NextRequest`, `NextResponse` 등 HTTP 객체에 MUST NOT 의존한다.
- DB 쿼리는 Drizzle ORM으로 MUST 작성하며 raw SQL을 MUST NOT 사용한다.

**Rationale**: 비즈니스 규칙을 HTTP 없이 테스트하고 재사용할 수 있어야 한다.

## 추가 제약 사항

- 기술 스택은 `docs/TRD.md`를 MUST 따른다. Next.js 15 App Router, React 19, Drizzle ORM,
  PostgreSQL, Zod, Jest를 사용한다.
- 디렉토리 경계를 MUST 지킨다. `src/client/`는 DB에 직접 접근하지 않고, `src/server/`에는
  React 코드를 작성하지 않는다.
- 공유 타입은 `@/shared/types`에서 MUST 가져오며, 타입을 바꿀 때는 이 파일을 먼저 수정한다.
- 실제 비밀 정보가 담긴 환경 변수 파일은 MUST NOT 커밋한다.

## 개발 워크플로우와 품질 게이트

1. 구현 전에 관련 명세(`API_SPEC.md`, `COMPONENT_SPEC.md`, `DATA_MODEL.md`)를 MUST 확인한다.
2. 새 기능은 `docs/TEST_CASES.md`의 해당 테스트를 구현보다 먼저 MUST 작성한다.
3. 테스트를 MUST NOT 삭제하거나 skip 처리한다.
4. 병합 전에 `npm test`와 `tsc --noEmit`이 MUST 통과해야 한다.
5. `console.log`는 커밋하기 전에 MUST 제거한다.

## 🚨 Guardrails (절대 준수 사항)

AI 코딩 에이전트가 실수로 위험한 작업을 수행하지 않도록 명시적으로 금지하는 규칙들이다.
이 규칙들은 어떤 상황에서도 위반할 수 없다.

### 데이터베이스 금지 명령어

- `DROP TABLE`, `DROP DATABASE` — 절대 금지
- `TRUNCATE` — 절대 금지
- `DELETE FROM` (`WHERE` 절 없이) — 절대 금지
- `ALTER TABLE DROP COLUMN` — 사용자 명시적 허가 필요

### 데이터베이스 안전 규칙

- 삭제/리셋 작업 시 반드시 사용자 승인 요청
- 삭제 전 백업 또는 복구 방법 안내
- 테스트 데이터 존재 시 DB 리셋 대신 SQL로 해결
- 운영 DB 자동 변경 절대 금지

### Git 금지 명령어

- `git push --force` — 절대 금지
- `git reset --hard` — 절대 금지
- `git clean -fd` — 사용자 확인 필요
- `git branch -D` (main/master) — 절대 금지

### 패키지 관리 금지 명령어

- `npm audit fix --force` — 절대 금지
- `rm -rf node_modules && npm install` — 사용자 확인 필요
- 메이저 버전 자동 업그레이드 — 절대 금지

### 파일 시스템 금지 명령어

- `rm -rf /` 또는 루트 경로 삭제 — 절대 금지
- 프로젝트 외부 파일 수정 — 절대 금지
- `.env` 파일 삭제 — 사용자 확인 필요
- `src/` 디렉토리 전체 삭제 — 절대 금지

### 안전 작업 원칙

- 파괴적 작업(삭제, 초기화) 전 반드시 사용자 확인
- 복구 불가능한 작업은 백업 방법 먼저 안내
- 자동화된 스크립트의 파괴적 명령 실행 금지
- 의심스러운 작업은 실행 전 사용자에게 설명 및 확인

## Governance

- 이 constitution은 spec, plan, tasks와 충돌할 때 우선한다. `CLAUDE.md`는 실행 지침으로
  사용하며, 두 문서가 충돌하면 한 변경 안에서 MUST 함께 맞춘다.
- 개정은 변경 이유와 Sync Impact Report를 포함해 이 파일을 수정하고, 영향받는 템플릿을
  MUST 함께 갱신한다. 프로젝트 관리자의 검토를 받은 뒤 병합한다.
- 버전은 Semantic Versioning을 따른다. 원칙의 삭제나 호환되지 않는 재정의는 MAJOR,
  원칙이나 섹션의 추가 및 실질적 확장은 MINOR, 표현 정리와 오탈자 수정은 PATCH이다.
- 모든 plan은 Constitution Check를 MUST 통과해야 하며, 모든 코드 리뷰는 원칙 준수를
  MUST 확인한다.
- 예외는 plan의 Complexity Tracking에 이유와 기각한 대안을 MUST 기록한다.
  NON-NEGOTIABLE 원칙과 Guardrails의 규칙은 예외를 둘 수 없다. "사용자 확인/허가 필요"로
  표시된 작업은 확인이나 허가를 받은 경우에만 수행한다.

**Version**: 1.1.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-01
