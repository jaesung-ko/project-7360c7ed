// maze.js — 미로: 세로 벽으로 나뉜 3칸 × 8줄의 방. 칸마다 경사판·범퍼·핀 타일이 있고,
// 칸 사이 벽 곳곳에 "창"이 뚫려 있어 경사판 끝에서 옆 방으로 넘어가는 갈림길이 생긴다.
// 모든 방은 아래가 열려 있어 막다른 길은 "느린 우회로"가 될 뿐 갇히지 않는다(주머니 0, checks.js).
import { createBuilder } from './parts.js';

export const meta = {
  id: 'maze',
  name: '미로',
  desc: '벽으로 나뉜 3칸 × 8층 방. 벽의 창으로 옆 방에 넘어가는 갈림길이 많음',
  strict: true,
};

/** 칸 경계(벽 x). 바깥 벽 0·400, 안쪽 벽 134·266 */
const WALLS = [134, 266];
const EDGES = [0, 134, 266, 400];
const ROW0 = 150; // 첫 줄 위쪽 y
const ROW_H = 200; // 줄 높이
const SLOPE_TOP = 40; // 줄 위쪽 → 경사판 시작
const SPAN = 78; // 경사판 가로 길이(반대쪽 벽과 틈 48 이상)
const DROP = 64; // 경사판 높이 차(기울기 0.82 ≈ 39도)
const WIN_TOP = 100; // 줄 위쪽 → 창 시작
const WIN_BOTTOM = 170; // 줄 위쪽 → 창 끝(창 높이 70)

/**
 * 타일 배치. L: 왼쪽 아래로 흐르는 경사판(오른쪽 벽에 붙음), R: 오른쪽 아래로 흐르는 경사판(왼쪽 벽에 붙음),
 * B: 범퍼, P: 핀 3개. 경사판이 창 쪽을 향하면 그 줄에서 옆 방으로 넘어갈 수 있다.
 */
const TILES = [
  ['R', 'B', 'L'], // 0: 양쪽 방에서 가운데로 넘어감(창 134, 266)
  ['L', 'P', 'R'], // 1: 바깥으로 흩어짐(창 없음)
  ['R', 'L', 'P'], // 2: 왼쪽 벽 창에서 서로 엇갈림(창 134)
  ['P', 'R', 'L'], // 3: 오른쪽 벽 창에서 서로 엇갈림(창 266)
  ['B', 'L', 'R'], // 4: 가운데 → 왼쪽(창 134)
  ['R', 'P', 'L'], // 5: 양쪽 → 가운데(창 134, 266)
  ['L', 'R', 'B'], // 6: 가운데 → 오른쪽(창 266)
  ['R', 'B', 'L'], // 7: 마지막 줄(창 없음)
];
/** 줄별로 창이 뚫린 안쪽 벽 x */
const WINDOWS = [[134, 266], [], [134], [266], [134], [134, 266], [266], []];
const WALL_END = ROW0 + (TILES.length - 1) * ROW_H + WIN_BOTTOM; // 안쪽 벽 아래 끝

export function create() {
  const b = createBuilder(2000, 1930);

  // 1) 안쪽 벽: 창 사이 조각마다 윗끝에 둥근 모자를 씌워 벽 끝 위에서 균형 잡고 멈추는 일을 막는다.
  //    모자는 핀 재질(반발 0.5)이다. 범퍼(0.9)로 하면 좁은 방에서 구슬을 계속 위로 튕겨 4초 넘게 못 내려가는
  //    판이 생겼다(구출 발생, N06).
  for (const x of WALLS) {
    let top = ROW0;
    const piece = (y1, y2) => {
      b.seg(x, y1, x, y2);
      b.pin(x, y1 - 4, 10);
    };
    TILES.forEach((_, i) => {
      if (!WINDOWS[i].includes(x)) return;
      const y = ROW0 + i * ROW_H;
      piece(top, y + WIN_TOP);
      top = y + WIN_BOTTOM;
    });
    piece(top, WALL_END);
  }

  // 2) 방 타일
  TILES.forEach((row, i) => {
    const y = ROW0 + i * ROW_H;
    row.forEach((tile, j) => {
      const left = EDGES[j];
      const right = EDGES[j + 1];
      const cx = (left + right) / 2;
      if (tile === 'L') b.seg(right, y + SLOPE_TOP, right - SPAN, y + SLOPE_TOP + DROP);
      else if (tile === 'R') b.seg(left, y + SLOPE_TOP, left + SPAN, y + SLOPE_TOP + DROP);
      else if (tile === 'B') b.bumper(cx, y + 80, 14);
      else if (tile === 'P') {
        // 핀 3개(벽과 틈 33 이상, 핀끼리 틈 44 이상)
        b.pin(cx - 26, y + 60);
        b.pin(cx + 26, y + 60);
        b.pin(cx, y + 110);
      }
    });
  });

  // 3) 마지막 깔때기(틈 80) → 결승선
  b.funnel(1760, 1880, 80);

  const map = b.build();
  map.antiStuck = { windowSec: 4, minDrop: 24 };
  return map;
}

/** 테스트(N17)용: 줄 경계 y, 칸 경계 x, 타일 배치, 줄별 창 */
export const LAYOUT = Object.freeze({ ROW0, ROW_H, ROWS: TILES.length, EDGES, TILES, WINDOWS });
