# Quickstart: 티켓 생성 검증

구현을 마친 뒤 실행한다.

## 1. 자동 검증

```bash
npm test
npx tsc --noEmit
```

## 2. 실제 DB 확인 (로컬 개발 DB만 사용)

전제: `.env.local`의 `DATABASE_URL`이 로컬 DB를 가리키고 `tickets` 테이블이 있어야 한다.
아래 정상 요청은 **개발 DB에 행을 추가한다.**

```bash
npm run dev
```

다른 Git Bash 터미널에서 실행한다. 한글 본문이 깨지면 파일(`--data-binary @body.json`, UTF-8)로
보낸다.

```bash
# 201: 연속 2회 실행
curl -i -X POST http://localhost:3000/api/tickets \
  -H 'Content-Type: application/json' -d '{"title":"quickstart check"}'

# 400: 없는 날짜
curl -i -X POST http://localhost:3000/api/tickets \
  -H 'Content-Type: application/json' -d '{"title":"x","dueDate":"2026-02-30"}'

# 400: 잘못된 JSON
curl -i -X POST http://localhost:3000/api/tickets \
  -H 'Content-Type: application/json' -d '{"title":'
```

## 확인 항목

- [ ] 두 번째 티켓의 `position`이 첫 번째보다 1024 작다.
- [ ] `createdAt`, `updatedAt`이 `date -u` 결과와 1분 이내이다.
- [ ] 응답 필드가 계약과 같다 (추가 필드 없음).
- [ ] 400 요청 뒤에 행이 늘지 않는다 (`npm run db:studio`로 확인).
- [ ] 개발 서버를 다시 시작해도 생성한 티켓이 남아 있다.
- [ ] 300ms 목표는 개발 서버의 첫 컴파일을 제외한 응답 시간으로 참고만 한다. p95 측정은
      아니다.

## 데이터 정리

생성한 확인용 행의 삭제는 constitution Guardrails에 따라 **사용자 승인 후** 반환된 `id`를
지정해서만 수행한다. 전체 삭제나 DB 리셋은 하지 않는다. 확인용 행은 제목이 `quickstart check`라
다시 만들 수 있다.
