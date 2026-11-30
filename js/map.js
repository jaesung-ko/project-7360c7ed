// map.js — 핀볼 맵(핀, 범퍼, 경사판, 회전 막대, 결승선) 정의
// 맵은 시드와 무관하게 고정이다. 결과의 차이는 시작 배치와 넛지 난수에서만 나온다.

/** 월드 크기(물리 단위). 화면에서는 너비에 맞춰 확대/축소한다. */
export const WORLD_WIDTH = 400;
export const WORLD_HEIGHT = 1850;
export const FINISH_Y = 1780;
export const MARBLE_RADIUS = 7;

/**
 * 맵을 만든다.
 * - circles: 고정 원(핀, 범퍼) {x, y, r, e(반발 계수), kind}
 * - segments: 고정 선분(벽, 깔때기) {x1, y1, x2, y2, t(두께 반지름), e}
 * - rotors: 회전 막대 {cx, cy, half(반 길이), ux, uy(방향 단위벡터), dir(+1 시계, -1 반시계), t, e}
 * @returns {object}
 */
export function createMap() {
  const W = WORLD_WIDTH;
  const circles = [];
  const segments = [];
  const rotors = [];

  const seg = (x1, y1, x2, y2, e = 0.35, t = 3) => segments.push({ x1, y1, x2, y2, t, e });

  // 좌우 벽: 위쪽으로 넉넉히 늘려 시작 직후 튕겨 나가도 이탈하지 않게 한다.
  seg(0, -400, 0, WORLD_HEIGHT);
  seg(W, -400, W, WORLD_HEIGHT);

  // 구역 A: 엇갈린 핀 숲 (y 170~674)
  // 벽과 핀 사이 틈은 구슬 지름(14)보다 넉넉해야 끼지 않는다 → 홀수 줄은 x=60부터 시작.
  for (let row = 0; row < 15; row++) {
    const y = 170 + row * 36;
    const off = row % 2 === 0 ? 40 : 60;
    for (let x = off; x <= W - off; x += 40) circles.push({ x, y, r: 4, e: 0.5, kind: 'pin' });
    // 벽을 따라 곧장 떨어지는 길을 막는 작은 경사판(벽에서 안쪽으로).
    // x=60 핀과 같은 높이에 두어 끝과 위·아래 핀 사이 틈을 구슬 두 개(28)보다 넓게 한다.
    // (예전 위치 y-28~y-16은 x=40 핀과 틈이 약 20이라 구슬 두 개가 아치처럼 걸렸다.)
    if (row % 4 === 3) {
      seg(0, y - 10, 22, y + 2);
      seg(W, y - 10, W - 22, y + 2);
    }
  }

  // 구역 B: 첫 번째 깔때기(가운데 틈 80)와 회전 막대 두 개
  seg(0, 720, 160, 820);
  seg(W, 720, 240, 820);
  rotors.push({ cx: 125, cy: 900, half: 42, ux: 1, uy: 0, dir: 1, t: 4, e: 0.4 });
  rotors.push({ cx: 275, cy: 900, half: 42, ux: 1, uy: 0, dir: -1, t: 4, e: 0.4 });

  // 범퍼: 크고 잘 튕기는 원
  for (const x of [70, 200, 330]) circles.push({ x, y: 990, r: 14, e: 0.9, kind: 'bumper' });

  // 구역 C: 간격이 넓은 두 번째 핀 숲 (y 1060~1440)
  for (let row = 0; row < 11; row++) {
    const y = 1060 + row * 38;
    const odd = row % 2 === 1;
    // 홀수 줄의 벽 쪽 핀(x=24)은 벽과 틈이 17뿐이라 구슬이 끼었다 → 72부터 둔다.
    const off = odd ? 72 : 48;
    for (let x = off; x <= W - off; x += 48) circles.push({ x, y, r: 4, e: 0.5, kind: 'pin' });
    // 핀을 뺀 벽 쪽 통로로 곧장 떨어지지 않게, 홀수 줄마다 짧은 경사판을 단다.
    if (odd) {
      seg(0, y - 8, 20, y + 2);
      seg(W, y - 8, W - 20, y + 2);
    }
  }

  // 구역 D: 마지막 깔때기(가운데 틈 70) → 결승선
  seg(0, 1500, 165, 1680);
  seg(W, 1500, 235, 1680);

  return {
    width: W,
    height: WORLD_HEIGHT,
    finishY: FINISH_Y,
    marbleRadius: MARBLE_RADIUS,
    // 시작 구역: 이 범위 안에 구슬을 줄지어 놓는다.
    spawn: { x0: 20, x1: W - 20, y0: 30, dx: 18, dy: 20 },
    circles,
    segments,
    rotors,
  };
}
