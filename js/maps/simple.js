// simple.js — 심플 맵: 장애물이 적고 길이 짧다. 회전 막대 없음.
import { createBuilder } from './parts.js';

export const meta = { id: 'simple', name: '심플', desc: '핀 3줄, 경사판 2장, 범퍼 3개로 짧고 단순한 맵' };

export function create() {
  const b = createBuilder(1200, 1130);
  const { W } = b;

  // 핀 3줄(간격 56): 시작 배치를 흩뜨린다. 벽과 핀 사이 틈은 50 이상.
  b.pinField({ y0: 190, rows: 3, dy: 50, dx: 56, offEven: 60, offOdd: 88 });

  // 큰 경사판 2장: 왼쪽 벽 → 오른쪽 아래, 오른쪽 벽 → 왼쪽 아래(약 30도)
  b.seg(0, 400, 250, 545);
  b.seg(W, 620, 150, 765);

  // 범퍼 3개
  for (const x of [100, 200, 300]) b.bumper(x, 860, 15);

  // 하단 깔때기(가운데 틈 90) → 결승선
  b.funnel(930, 1040, 90);
  return b.build();
}
