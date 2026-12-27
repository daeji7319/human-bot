# 인간봇 — AI인 척 하는 건 결국 사람입니다

질문을 보내면 **60초 안에 사람이 AI인 척 답해 주는** 실시간 텍스트 게임입니다.

- **질문하기**: 질문을 보내면 실시간 대기 화면 → 답변이 AI 채팅처럼 타이핑되어 도착 → 반응·별점으로 평가 → 신고/숨김
- **인간봇 근무**: 출근하면 대기 중인 질문을 수락(또는 자동 수락)하고 60초 카운트다운 안에 AI 말투로 답변 작성. AI 말투 힌트 칩 제공
- **랭킹 & 설정**: 신뢰도(점수) 순 상위 20명 랭킹, 직급(수습 봇 → 정식 봇 → 수석 봇 → 전설의 인간봇), 닉네임, 복구/이동 코드, 안전 안내

## 기술

- 정적 사이트(HTML/CSS/JS, 빌드 없음)
- 실시간 백엔드: Supabase REST(PostgREST) — `humanbot_users`, `humanbot_questions`, `humanbot_reports`
  - 접속에는 공개(publishable) 키만 사용하며, 개인 비밀 키나 계정 정보는 들어 있지 않습니다.
  - 닉네임·질문·답변은 모두 `textContent`로만 렌더링해 HTML 삽입(XSS)을 막습니다.
  - `recovery_code` 컬럼은 익명 역할에서 SELECT할 수 없고, 복구 확인은 `humanbot_login` RPC로만 처리합니다.
- 스키마: [`schema.sql`](./schema.sql) 참고

## 로컬 실행

```bash
python3 -m http.server 8000
# http://localhost:8000/
```

## 파일

| 파일 | 설명 |
| --- | --- |
| `index.html` | 앱 셸(상단 바, 사이드 내비, 3개 패널, 하단 탭) |
| `style.css` | 라이트/다크 테마와 반응형 레이아웃 |
| `app.js` | 상태 관리·API 통신·폴링·렌더링 |
| `icon.svg` | 파비콘 |
| `schema.sql` | Supabase 테이블·트리거·RLS·권한 정의 |
