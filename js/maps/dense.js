// dense.js — 장애물 많음: 촘촘한 핀 숲 5구역 사이사이에 범퍼 줄 3개와 회전 막대 4개
import { createBuilder } from './parts.js';

export const meta = { id: 'dense', name: '장애물 많음', desc: '촘촘한 핀 숲 5구역, 범퍼 줄 3개, 회전 막대 4개' };

export function create() {
  const b = createBuilder(1900, 1830);

  // 핀 숲 한 구역: 5줄, 가로 간격 38(핀 사이 틈 30), 세로 간격 34 → 높이 136.
  // 짝수 줄은 x=48부터(벽과 틈 41), 홀수 줄은 x=67부터 + 벽 쪽 짧은 경사판.
  const zone = (y0) => b.pinField({ y0, rows: 5, dy: 34, dx: 38, offEven: 48, offOdd: 67, deflect: true });

  // 구역 사이 장치와 핀 사이 틈은 40 이상으로 둔다(회전 막대는 휩쓰는 원 기준).
  zone(160); // 구역 1: y 160~296
  for (const x of [80, 160, 240, 320]) b.bumper(x, 370, 14); // 범퍼 줄 1

  zone(440); // 구역 2: y 440~576
  b.rotor(110, 670, 40, 1); // 회전 막대 1·2(서로 반대 방향, 휩쓸 범위 y 626~714)
  b.rotor(290, 670, 40, -1);

  zone(760); // 구역 3: y 760~896
  for (const x of [70, 150, 250, 330]) b.bumper(x, 970, 14); // 범퍼 줄 2

  zone(1040); // 구역 4: y 1040~1176
  b.rotor(110, 1270, 40, -1); // 회전 막대 3·4
  b.rotor(290, 1270, 40, 1);

  zone(1360); // 구역 5: y 1360~1496
  for (const x of [100, 200, 300]) b.bumper(x, 1570, 15); // 범퍼 줄 3

  // 마지막 깔때기(틈 80) → 결승선
  b.funnel(1630, 1760, 80);
  return b.build();
}
