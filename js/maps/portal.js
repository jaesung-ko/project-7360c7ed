// portal.js — 창의 맵 "웜홀": 순간이동 포털이 있는 맵
// 설계 이유: 꼴찌 내기에서는 "끝까지 모른다"가 재미의 핵심이다. 전진 포털은 뒤처진 구슬에게 역전 기회를,
// 후퇴 포털은 선두에게 위기를 준다. 움직이는 범퍼(충돌 위험 큼)나 회전 날개(기존 회전 막대와 비슷함)보다
// 차별성이 크고, 물리는 "위치 이동"만 추가하면 돼 구현 위험이 작다.
// 규칙(mechanics/portals.js): 구슬마다 포털별 1회, vx 유지, vy 0~200 제한. 출구 주변 30은 비운다.
import { createBuilder } from './parts.js';

export const meta = {
  id: 'portal',
  name: '웜홀',
  desc: '순간이동 포털: ▼ 포털은 아래로 지름길, 빨간 ▲ 포털은 위로 되돌림(점선 고리가 출구, 포털마다 한 번씩)',
  strict: true,
};

/**
 * 포털 목록. kind: forward(아래로 전진) / back(위로 후퇴). pair는 화면 색 구분용.
 * 입구·출구는 모두 결승선 250 위에 있고, 출구는 다른 입구와 겹치지 않는다(checks.js 검사).
 */
export const PORTALS = Object.freeze([
  { id: 'f1', kind: 'forward', pair: 0, x: 96, y: 420, r: 20, tx: 300, ty: 780 },
  { id: 'f2', kind: 'forward', pair: 1, x: 304, y: 420, r: 20, tx: 100, ty: 780 },
  { id: 'b1', kind: 'back', pair: 2, x: 200, y: 1230, r: 20, tx: 200, ty: 800 },
  { id: 'f3', kind: 'forward', pair: 3, x: 200, y: 1520, r: 20, tx: 200, ty: 1760 },
]);

export function create() {
  const b = createBuilder(2100, 2030);

  // 1) 위쪽 핀 숲(y 160~304): 시작 직후 흩뜨린다.
  b.pinField({ y0: 160, rows: 5, dy: 36, dx: 48, offEven: 56, offOdd: 80 });

  // 2) 전진 포털 f1·f2(y 420) 사이 가운데 범퍼: 가운데로 떨어진 구슬을 좌우 포털 쪽으로 보낸다.
  b.bumper(200, 430, 16);
  // 포털 아래 범퍼 줄(포털에 안 들어간 구슬은 여기서 튕긴다)
  for (const x of [60, 200, 340]) b.bumper(x, 560, 14);

  // 3) 가운데 핀 숲(y 860~1004): f1·f2 출구(y 780)와 b1 출구(y 800) 아래
  b.pinField({ y0: 860, rows: 5, dy: 36, dx: 48, offEven: 56, offOdd: 80 });

  // 4) 회전 막대 2개(y 1100): 후퇴 포털 b1 앞에서 구슬을 섞는다.
  b.rotor(100, 1110, 38, 1);
  b.rotor(300, 1110, 38, -1);

  // 5) 후퇴 포털 b1(y 1230) 양옆 범퍼: 가운데로 몰린 구슬 일부가 포털로 들어간다.
  b.bumper(90, 1240, 14);
  b.bumper(310, 1240, 14);

  // 6) 아래 핀 숲(y 1320~1464)과 전진 포털 f3(y 1520) → 출구(y 1760)
  b.pinField({ y0: 1320, rows: 5, dy: 36, dx: 48, offEven: 56, offOdd: 80 });
  for (const x of [70, 330]) b.bumper(x, 1620, 15);

  // 7) 마지막 깔때기(틈 80) → 결승선
  b.funnel(1830, 1960, 80);

  const map = b.build();
  // 포털은 판끼리 상태를 공유하지 않도록 복사해서 넣는다(사용 기록은 구슬 쪽에 있다).
  map.portals = PORTALS.map((p) => ({ ...p }));
  map.antiStuck = { windowSec: 4, minDrop: 24 };
  return map;
}
