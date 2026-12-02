---
name: changelog
description: 작업 이력(프롬프트, 변경 파일·라인 수, 날짜/시간, 브랜치, 테스트 결과)을 CHANGELOG.md에 기록하고, "요약" 인자를 주면 CLAUDE.md의 최근 변경사항 요약(최근 7~14일)을 갱신한다.
disable-model-invocation: true
argument-hint: '[요약]'
allowed-tools: Bash(git status:*), Bash(git branch:*), Bash(git diff:*), Bash(git log:*), Bash(date:*), Read, Edit, Write
---

# /changelog

사용자가 직접 호출할 때만 실행한다. Hook은 사용하지 않는다.

- `/changelog` : CHANGELOG.md에 이번 작업 항목 1건을 추가한다.
- `/changelog 요약` : 위 기록에 더해 CLAUDE.md의 "최근 변경 요약" 섹션을 갱신한다.

## 1. 정보 수집

1. **Prompt**: 이 대화에서 `/changelog` 호출 직전에 사용자가 요청한 작업 내용을 그대로 인용한다.
   - 여러 요청이면 이번에 기록할 커밋/작업 범위에 해당하는 요청을 모두 적는다.
   - 인자에 따옴표로 묶은 문장이 있으면 그것을 Prompt로 사용한다.
   - 사용자의 말은 요약·윤색하지 않는다. 비밀값(토큰, 비밀번호, 개인 이메일)이 있으면 `***`로 가린다.
2. **날짜/시간, 브랜치**: `date "+%Y-%m-%d %H:%M"`, `git branch --show-current`
3. **변경 파일과 라인 수**: 마지막 기록 이후의 변경만 대상으로 한다.
   - CHANGELOG.md의 가장 최근 항목에 `커밋 범위`가 있으면 그 이후 커밋부터, 없으면 `git status --short`의 미커밋 변경을 대상으로 한다.
   - `git diff --numstat HEAD`(미커밋), `git diff --numstat <기준>..HEAD`(커밋 범위)로 파일별 `+추가, -삭제`를 얻는다.
   - 추적되지 않은 새 파일은 `git status --short`의 `??` 항목이며, 라인 수는 파일의 줄 수로 계산한다.
   - `.env*`, `*.log`, `node_modules/`, 빌드 산출물은 기록하지 않는다.
4. **테스트 결과**: 이번 작업에서 이미 실행한 테스트 결과(통과/실패 수, 타입 검사, 빌드)만 기록한다.
   - 실행한 적이 없으면 `테스트 미실행`이라고 적는다. 추정하거나 지어내지 않는다.
   - 사용자가 요청하지 않았다면 이 스킬이 테스트를 새로 실행하지 않는다.

## 2. CHANGELOG.md 기록

파일이 없으면 `# Changelog` 제목과 한 줄 설명으로 새로 만든다. **새 항목은 제목 바로 아래(최신순)에 추가**하고 기존 항목은 수정하지 않는다.

항목 형식:

```markdown
## [브랜치명] - YYYY-MM-DD HH:MM

### 🎯 Prompt
> "사용자가 입력한 요청"

### ✅ Changes
- **Added**: 새 기능 (`파일경로`)
- **Modified**: 수정 내용 (`파일경로`)

### 🧪 Tests
- 테스트 결과 (예: Jest 160/160 통과, tsc 통과)

### 📁 Files Modified
- `파일명` (+10, -2 lines)
```

규칙:
- `Added`/`Modified`/`Removed`는 해당하는 것만 쓴다. 한 줄에 한 변경, 변경 이유가 아닌 **무엇이 바뀌었는지**를 쓴다.
- 파일 목록은 경로 순으로 정렬하고, 새 파일은 `(new, +N lines)`로 표기한다.
- 커밋 해시가 있으면 `### 🔖 Commits` 아래에 `- 7자리해시 메시지`로 적고, 다음 기록의 기준으로 쓴다.
- 같은 내용을 중복 기록하지 않는다. 마지막 항목 이후 변경이 없으면 "기록할 변경이 없습니다"라고 알리고 끝낸다.

## 3. CLAUDE.md 요약 (`요약` 인자가 있을 때만)

CLAUDE.md의 아래 마커 사이만 교체한다. 마커가 없으면 파일 맨 끝에 섹션을 추가한다. 다른 부분(특히 speckit이 관리하는 "Active Technologies"/"Recent Changes")은 건드리지 않는다.

```markdown
<!-- CHANGELOG-SUMMARY:START -->
## 최근 변경 요약 (최근 14일, 자동 생성: /changelog 요약)
- YYYY-MM-DD [브랜치] 한 줄 요약 (주요 파일)
<!-- CHANGELOG-SUMMARY:END -->
```

- CHANGELOG.md에서 **최근 14일**(오늘 기준) 항목만 골라 최신순으로 항목당 1줄, 최대 10줄로 요약한다. 7일 이내 항목이 충분하면 7일까지만 써도 된다.
- 요약에는 Prompt 원문을 넣지 않는다(공개 저장소에 올라갈 수 있다). 변경의 결과만 쓴다.

## 4. 마무리

- 기록한 항목의 제목과 수정한 파일 목록을 짧게 보고한다.
- **커밋하지 않는다.** CHANGELOG.md/CLAUDE.md 변경은 사용자가 커밋을 요청할 때 함께 포함한다.
- 커밋 메시지에 Co-Authored-By를 넣지 않는다(CLAUDE.md 규칙).
