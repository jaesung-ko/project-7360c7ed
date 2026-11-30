# QA 상세 — 재검증 (task 0eaa4578)

## 1. 테스트 케이스 (실행 전 작성)
이전 업무의 Q01~Q10 원문은 문서에 남아 있지 않다. 테스트 파일 주석(Q02·Q07·Q08 = verify-rank, Q03~Q05 = ui-flow)과
`t-3720a7ca-00-plan.md`의 QA 항목을 근거로 아래처럼 다시 정리했다. 번호 대응은 위 두 근거 외에는 추정이다.

| ID | 내용 | 통과 기준 | 방법 |
|---|---|---|---|
| R01 | 맵 5종 선택 가능, 신규 4종 구성(복잡 2·심플 1·장애물 많음 1) | 순서·이름 일치, 5종 시작→종료 | ui-flow U01·U02, verify-rank info |
| R02 | 맵 전환·잠금·복원 | 진행 중 변경 무시, 저장값 복원 | ui-flow U03·U04 |
| R03 | 재시작·재현성 | 같은 맵+시드면 같은 순위, 배속 무관 | ui-flow U05~U07, maps M07·M08 |
| R04 | D1 회귀 | 진행 맵 = 선택 상자 = selected = 저장값, 생성 실패 시 유지 | ui-flow U08·U09 |
| R05 | 끼임·시간 초과 | timeout 0, 넛지 판 1% 이하, 최장 26초 이하 | stress.mjs |
| R06 | 순위 누락·꼴찌 오판정 | 좌표 독립 검산과 일치 | verify-rank.mjs |
| R07 | 기존 기능 회귀 | T01~T20, M01~M11 통과(classic 기준값 동일) | run.mjs, maps.mjs |
| R08 | 프로세스 간 재현성 | 별도 실행 2회의 결과 지문이 같음 | tmp/qa-determinism.mjs |
| R09 | 조작 순서 무작위 검증(추가) | 어떤 순서로 눌러도 R04 불변식 유지, 저장 실패에도 진행 | tmp/qa-ui-fuzz.mjs |
| R10 | 실제 브라우저(5종 완주, 360px, 꼴찌 따라가기) | 눈으로 확인 | 수동 |

## 2. 실행 결과 (2026-11-27, Node)
판정: **통과** (자동 검증 범위). 실제 브라우저 검증(R10)은 **미실시**.

| ID | 명령 | 결과 | 판정 |
|---|---|---|---|
| R01 | ui-flow U01·U02, `verify-rank.mjs info` | 5종 선택·완주. 높이 1000당 장애물: classic 126, simple 21, zigzag 20, layers 53, dense 138 | 통과 |
| R02~R04 | `node tests/ui-flow.mjs` | 9 통과, 0 실패 (U08·U09 포함) | 통과 |
| R07 | `node tests/run.mjs` / `node tests/maps.mjs` | 20/20, 9/9 | 통과 |
| R05 | `node tests/stress.mjs 100 <맵>` × 5종 | 3000판 실패 0, 넛지 0. 최장 classic 17.8, simple 11.8, zigzag 23.1, layers 18.2, dense 20.5초 | 통과 |
| R06 | `node tests/verify-rank.mjs <맵> 980 20261127` × 5종 | 4900판 실패 0(순위 누락·불일치·꼴찌 오판정·60초 미도착 0). 넛지 simple 1판(0.10%). 게임 최장 zigzag 23.6초 | 통과 |
| R08 | `node tmp/qa-determinism.mjs` 2회 | 600판 불일치 0, 두 실행 지문 동일(a441afc2e6dde1ed) | 통과 |
| R09 | `node tmp/qa-ui-fuzz.mjs` | 무작위 조작 6000회(완주 656, 마지막 구간 저장 실패 포함) 위반 0 | 통과 |
| R10 | - | 브라우저 실행 수단을 확인하지 않음(폴더 밖 조회 금지) | 미실시 |

## 3. 코드 검토 (`js/main.js` `launch()` 변경)
- 생성·시작 성공 뒤에만 `game`, `lastConfig`, `selected`, 선택 상자, 저장값을 갱신한다. 결함 D1 해소 확인. 새 결함 발견 없음.
- 참고(결함 아님): 맵 로드 실패로 classic 대체가 일어나면 저장된 맵 선택도 classic으로 바뀐다(안내 문구는 표시됨).

## 4. 남은 확인 항목
- 브라우저에서 5종 완주, 360px 화면, 꼴찌 따라가기.
- zigzag 시간 여유: 이번 최장 23.6초, 이전 QA에서 25.1초 관측(기준 26초, 제한 30초).
- "장애물 많음"은 classic 대비 합계 252 대 225(약 12% 많음). 의도 확인 필요.

## 5. 커밋·업로드 주의 (서비스 담당)
- 커밋 포함: `js/main.js`, `tests/ui-flow.mjs`, `tests/verify-rank.mjs`, 문서.
- 커밋 제외: `doc/t-a8cc6382-01-developer.md`, `doc/t-ed25a84a-02-developer.md`의 작업 폴더 변경(되돌리거나 지우지 않음), `tmp/`.
- `doc/error.log`의 훅 기록에는 PC 사용자 폴더 경로(계정명 포함)가 있다. GitHub 업로드 전에 포함 여부 결정이 필요하다.
- `doc/error.log`에 11-25 "자동 배포 시작 target=public" 기록이 있다. push 전에 자동 배포 설정 확인이 필요하다.
