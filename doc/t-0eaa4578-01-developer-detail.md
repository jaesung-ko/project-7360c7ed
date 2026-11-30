# 개발자 상세 — 결함 D1 수정 (task 0eaa4578, 이전 3720a7ca 이어서)

## 테스트 케이스 (수정 전 작성, 수정 전 실패 확인)
| ID | 내용 | 기대 |
|---|---|---|
| U08(보강) | zigzag·시드 55 종료 → dense 선택 → 같은 시드로 다시 | 진행 맵·선택 상자·저장값(`pinball.map`) 모두 zigzag, 결과 동일, 이어서 '새 시드로 다시'도 zigzag(= selected) |
| U09(신규) | 위 상황에서 `Game.prototype.start`를 실패시키고 다시/시작 | 오류 안내, 선택 상자·저장값 dense 유지, 잠기지 않음, 복구 후 다시하기는 직전 판(zigzag) 설정 사용 |

수정 전: 7 통과 / 2 실패(U08 저장값 dense, U09 선택 상자 미동기화).

## 수정
- `js/main.js` `launch()`
  - 게임 생성·시작을 지역 변수 `next`로 먼저 수행 → 실패 시 `game`, `lastConfig`, `selected`, 선택 상자, 저장값 모두 이전 값 유지(이전에는 `start()` 실패 시 `game`이 깨진 객체로 바뀔 수 있었음).
  - 성공 후 `selected = chosen`, `ui.els.map.value = chosen.id`, `saveMapId(storage, chosen.id)`.
- `tests/ui-flow.mjs`: U08 확인 항목 추가, U09 추가.

## 실행 결과 (2026-11-27, Node)
| 테스트 | 결과 |
|---|---|
| `node tests/ui-flow.mjs` | 9 통과, 0 실패 |
| `node tests/run.mjs` | 20 통과, 0 실패 |
| `node tests/maps.mjs` | 9 통과, 0 실패 |
| `node tests/verify-rank.mjs <맵> 50` (5종) | 모두 실패 0. 최장: classic 16.7s, simple 11.6s, zigzag 22.0s, layers 16.5s, dense 19.5s |

참고: `verify-rank.mjs`는 맵 id 인자가 필수(인자 없이 실행 시 "알 수 없는 맵: undefined"로 종료 1).

## 한계
- 실제 브라우저 검증 미실시(가짜 DOM 기반 ui-flow만 실행).
- README 반영과 커밋은 서비스 담당 몫이라 하지 않음.
