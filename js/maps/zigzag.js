// zigzag.js — 복잡 A: 좌우로 번갈아 내려가는 긴 경사판과, 경사판 끝마다 놓인 회전 막대/범퍼 군집
import { createBuilder } from './parts.js';

export const meta = { id: 'zigzag', name: '복잡 A · 지그재그', desc: '긴 경사판 6장, 회전 막대 4개, 범퍼 군집 2곳' };

export function create() {
  const b = createBuilder(2300, 2230);
  const { W } = b;

  // 시작 직후 핀 4줄로 흩뜨린다.
  b.pinField({ y0: 160, rows: 4, dy: 40, dx: 48, offEven: 56, offOdd: 80 });

  // 경사판 6장: 왼쪽에서 시작(→ 오른쪽 아래)과 오른쪽에서 시작(→ 왼쪽 아래)을 번갈아 둔다.
  // 끝점은 반대쪽 벽에서 160 떨어져 있어 여러 구슬이 한꺼번에 빠져도 막히지 않는다.
  // 경사판 위에서는 마찰로 구슬이 초속 75 정도로만 구르므로 길이가 시간을 좌우한다.
  // 길이 270·높이차 150(29도)은 50명 최장 26.9초로 기준(26초)을 넘어, 길이 240·높이차 200(약 40도)으로 줄였다.
  const SPAN = 240; // 경사판 가로 길이
  const RISE = 200; // 경사판 높이 차
  const PITCH = 290; // 경사판 사이 세로 간격(마지막 회전 막대와 깔때기 틈 확보)
  // 경사판 끝 아래 장치: 'R+'/'R-'는 회전 막대(시계/반시계), 'B'는 범퍼 군집
  const under = ['R+', 'R-', 'B', 'R+', 'B', 'R-'];
  for (let i = 0; i < 6; i++) {
    const y = 340 + i * PITCH;
    const fromLeft = i % 2 === 0;
    // 경사판 끝점 x(구슬이 떨어지는 곳)
    const endX = fromLeft ? SPAN : W - SPAN;
    if (fromLeft) b.seg(0, y, endX, y + RISE);
    else b.seg(W, y, endX, y + RISE);

    // 끝점 바깥쪽(벽 방향)으로 48 떨어진 곳이 낙하 지점의 중심이다.
    const cx = fromLeft ? endX + 48 : endX - 48;
    const yEnd = y + RISE;
    if (under[i] === 'B') {
      // 삼각형 범퍼 군집: 위 1개, 아래 2개(범퍼끼리 틈 28 이상, 다음 경사판과 틈 40 이상)
      const s = fromLeft ? 1 : -1;
      b.bumper(cx - 18 * s, yEnd + 60, 14);
      b.bumper(cx - 58 * s, yEnd + 100, 14);
      b.bumper(cx + 22 * s, yEnd + 100, 14);
    } else {
      b.rotor(cx, yEnd + 70, 34, under[i] === 'R+' ? 1 : -1);
    }
  }

  // 마지막 깔때기(틈 80) → 결승선
  b.funnel(2120, 2200, 80);
  return b.build();
}
