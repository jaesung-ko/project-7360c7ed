// parts.js — 맵 조립용 공통 부품(벽, 핀 줄, 경사판, 깔때기, 범퍼, 회전 막대)
// 모든 맵은 이 부품으로 맵 객체 {width, height, finishY, marbleRadius, spawn, circles, segments, rotors}를 만든다.
// 결정성: Math.random, sin/cos를 쓰지 않는다(브라우저가 달라도 같은 좌표).

export const MAP_WIDTH = 400;
export const MARBLE_RADIUS = 7;

/** 기본 반발 계수: 기존 classic 맵과 같은 값 */
export const E = Object.freeze({ wall: 0.35, pin: 0.5, bumper: 0.9, rotor: 0.4 });

/**
 * 빈 맵 작성기를 만든다. 좌우 벽은 위쪽으로 넉넉히 늘려 시작 직후 이탈을 막는다.
 * @param {number} height 월드 높이
 * @param {number} finishY 결승선 y
 */
export function createBuilder(height, finishY) {
  const W = MAP_WIDTH;
  const circles = [];
  const segments = [];
  const rotors = [];

  const b = {
    W,
    /** 선분(벽, 경사판). t는 두께 반지름 */
    seg(x1, y1, x2, y2, e = E.wall, t = 3) {
      segments.push({ x1, y1, x2, y2, t, e });
    },
    /** 핀(작은 원) */
    pin(x, y, r = 4) {
      circles.push({ x, y, r, e: E.pin, kind: 'pin' });
    },
    /** 범퍼(크고 잘 튕기는 원) */
    bumper(x, y, r = 14) {
      circles.push({ x, y, r, e: E.bumper, kind: 'bumper' });
    },
    /** 회전 막대. dir: +1 시계, -1 반시계 */
    rotor(cx, cy, half, dir, ux = 1, uy = 0) {
      rotors.push({ cx, cy, half, ux, uy, dir, t: 4, e: E.rotor });
    },
    /**
     * 엇갈린 핀 숲. 짝수 줄은 offEven, 홀수 줄은 offOdd부터 좌우 대칭으로 놓는다.
     * deflect가 true면 홀수 줄 높이에 벽 쪽 짧은 경사판을 달아 벽을 따라 곧장 떨어지는 길을 막는다.
     */
    pinField({ y0, rows, dy, dx, offEven, offOdd, xMin = 0, xMax = W, deflect = false }) {
      for (let row = 0; row < rows; row++) {
        const y = y0 + row * dy;
        const odd = row % 2 === 1;
        const off = odd ? offOdd : offEven;
        for (let x = xMin + off; x <= xMax - off + 1e-9; x += dx) b.pin(x, y);
        if (deflect && odd) {
          b.seg(xMin, y - 8, xMin + 20, y + 2);
          b.seg(xMax, y - 8, xMax - 20, y + 2);
        }
      }
    },
    /** 좌우 대칭 깔때기: 벽(y)에서 가운데 틈(gap) 양 끝(y2)까지 */
    funnel(y, y2, gap) {
      const half = gap / 2;
      b.seg(0, y, W / 2 - half, y2);
      b.seg(W, y, W / 2 + half, y2);
    },
    /** 완성된 맵 객체 */
    build() {
      return {
        width: W,
        height,
        finishY,
        marbleRadius: MARBLE_RADIUS,
        // 시작 구역: classic과 같은 값(50명 → 3줄, y 30~70)
        spawn: { x0: 20, x1: W - 20, y0: 30, dx: 18, dy: 20 },
        circles,
        segments,
        rotors,
      };
    },
  };

  // 좌우 외벽
  b.seg(0, -400, 0, height);
  b.seg(W, -400, W, height);
  return b;
}
