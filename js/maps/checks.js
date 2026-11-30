// checks.js — 신규 맵(maze, chaos, portal)용 엄격한 기하 검사(N03, N04)
// index.js의 validateMap(기존 맵 기준, 틈 28)에 더해 아래를 검사한다.
//  1) 틈: 원-원, 원-선분, 선분-선분 틈이 0 이하(연결) 또는 STRICT_GAP 이상
//  2) 경사: 수직이 아닌 선분은 |dy/dx| ≥ MIN_SLOPE (완만하면 마찰로 구슬이 거의 멈춘다)
//  3) 회전 막대가 휩쓰는 원은 모든 물체와 STRICT_GAP 이상
//  4) 포털: 입구·출구가 맵 안, finishY-250 위, 출구 주변 30 비움, 출구가 다른 입구 밖
//  5) 주머니: 시작점에서 닿는 빈 칸이 아래·좌·우 이동만으로 결승선에 닿는지(격자 탐색)
// 결정성: 덧셈·곱셈·sqrt만 사용한다.

/** 신규 맵 장애물 사이 최소 틈 */
export const STRICT_GAP = 32;
/** 경사판 최소 기울기 |dy/dx| (약 35도) */
export const MIN_SLOPE = 0.7;
/** 포털 출구 주변에 비워 둘 반지름 */
export const PORTAL_EXIT_CLEAR = 30;
/** 포털은 결승선에서 이만큼 위에 있어야 한다 */
export const PORTAL_FINISH_MARGIN = 250;

/** 점과 선분 사이 거리 */
export function distPointSeg(px, py, x1, y1, x2, y2) {
  const ex = x2 - x1;
  const ey = y2 - y1;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((px - x1) * ex + (py - y1) * ey) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  const dx = px - (x1 + ex * t);
  const dy = py - (y1 + ey * t);
  return Math.sqrt(dx * dx + dy * dy);
}

/** 두 선분이 교차하는지(끝점 접촉 포함) */
function segmentsIntersect(a, b) {
  const cross = (ox, oy, ax, ay, bx, by) => (ax - ox) * (by - oy) - (ay - oy) * (bx - ox);
  const d1 = cross(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const d2 = cross(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  const d3 = cross(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const d4 = cross(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** 두 선분 사이 최소 거리(교차하면 0) */
export function distSegSeg(a, b) {
  if (segmentsIntersect(a, b)) return 0;
  return Math.min(
    distPointSeg(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
    distPointSeg(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
    distPointSeg(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
    distPointSeg(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2),
  );
}

/** 0 < gap < STRICT_GAP 이면 끼임 위험 */
const badGap = (g) => g > 1e-6 && g < STRICT_GAP;

/**
 * 틈·경사·회전 막대·포털 규칙을 검사한다.
 * @param {object} map
 * @returns {string[]} 위반 목록(비어 있으면 통과)
 */
export function checkGeometry(map) {
  const errors = [];
  const circles = map.circles ?? [];
  const segments = map.segments ?? [];
  const rotors = map.rotors ?? [];
  const portals = map.portals ?? [];
  const W = map.width;

  // 2) 경사: 수직 선분(벽)이 아니면 기울기 확인
  for (const [i, s] of segments.entries()) {
    const dx = Math.abs(s.x2 - s.x1);
    const dy = Math.abs(s.y2 - s.y1);
    if (dx > 1e-9 && dy < dx * MIN_SLOPE) errors.push(`segment${i} 경사 완만 ${(dy / dx).toFixed(2)}`);
  }

  // 1) 틈
  for (let i = 0; i < circles.length; i++) {
    const a = circles[i];
    for (let j = i + 1; j < circles.length; j++) {
      const b = circles[j];
      const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
      if (badGap(g)) errors.push(`circle${i}-circle${j} 틈 ${g.toFixed(1)}`);
    }
    for (const [k, s] of segments.entries()) {
      const g = distPointSeg(a.x, a.y, s.x1, s.y1, s.x2, s.y2) - a.r - s.t;
      if (badGap(g)) errors.push(`circle${i}-segment${k} 틈 ${g.toFixed(1)}`);
    }
  }
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const g = distSegSeg(segments[i], segments[j]) - segments[i].t - segments[j].t;
      if (badGap(g)) errors.push(`segment${i}-segment${j} 틈 ${g.toFixed(1)}`);
    }
  }

  // 3) 회전 막대: 휩쓰는 원은 무엇과도 STRICT_GAP 이상
  for (const [i, r] of rotors.entries()) {
    const R = r.half + r.t;
    for (const [k, c] of circles.entries()) {
      const g = Math.hypot(r.cx - c.x, r.cy - c.y) - R - c.r;
      if (g < STRICT_GAP) errors.push(`rotor${i}-circle${k} 틈 ${g.toFixed(1)}`);
    }
    for (const [k, s] of segments.entries()) {
      const g = distPointSeg(r.cx, r.cy, s.x1, s.y1, s.x2, s.y2) - R - s.t;
      if (g < STRICT_GAP) errors.push(`rotor${i}-segment${k} 틈 ${g.toFixed(1)}`);
    }
    for (let j = i + 1; j < rotors.length; j++) {
      const o = rotors[j];
      const g = Math.hypot(r.cx - o.cx, r.cy - o.cy) - R - o.half - o.t;
      if (g < STRICT_GAP) errors.push(`rotor${i}-rotor${j} 틈 ${g.toFixed(1)}`);
    }
  }

  // 4) 포털
  const limitY = map.finishY - PORTAL_FINISH_MARGIN;
  for (const [i, p] of portals.entries()) {
    const fin = [p.x, p.y, p.r, p.tx, p.ty].every(Number.isFinite);
    if (!fin || p.r <= 0) {
      errors.push(`portal${i} 좌표 오류`);
      continue;
    }
    for (const [x, y, what] of [[p.x, p.y, '입구'], [p.tx, p.ty, '출구']]) {
      if (x - p.r < 0 || x + p.r > W || y < 100 || y > limitY) errors.push(`portal${i} ${what} 범위 밖`);
    }
    // 출구 주변 비움: 장애물 표면까지 PORTAL_EXIT_CLEAR 이상
    for (const c of circles) {
      if (Math.hypot(p.tx - c.x, p.ty - c.y) - c.r < PORTAL_EXIT_CLEAR) errors.push(`portal${i} 출구가 원과 가까움`);
    }
    for (const s of segments) {
      if (distPointSeg(p.tx, p.ty, s.x1, s.y1, s.x2, s.y2) - s.t < PORTAL_EXIT_CLEAR) errors.push(`portal${i} 출구가 선분과 가까움`);
    }
    for (const r of rotors) {
      if (Math.hypot(p.tx - r.cx, p.ty - r.cy) - r.half - r.t < PORTAL_EXIT_CLEAR) errors.push(`portal${i} 출구가 회전 막대와 가까움`);
    }
    // 출구가 어떤 입구(자기 포함) 안에도 들어가지 않아야 한다(구슬 반지름 여유 포함)
    for (const [j, q] of portals.entries()) {
      if (Math.hypot(p.tx - q.x, p.ty - q.y) < q.r + (map.marbleRadius ?? 7) + 4) errors.push(`portal${i} 출구가 portal${j} 입구 안`);
    }
  }
  return errors;
}

/**
 * 주머니(아래·좌·우로만 움직여서는 결승선에 못 가는 빈 곳) 검출(N04).
 * 구슬 중심이 놓일 수 있는 칸을 격자로 만들고,
 *  - 시작 구역에서 상하좌우로 닿는 칸(reach)
 *  - 결승선에서 거꾸로(위·좌·우 이웃으로) 퍼져 닿는 칸(canFinish)
 * 을 구한 뒤 reach && !canFinish 인 칸 수를 센다. 회전 막대와 포털은 빈 공간으로 본다.
 * @param {object} map
 * @param {number} [cell=2] 격자 크기
 * @returns {{pockets: number, sample: {x: number, y: number} | null}}
 */
export function findPockets(map, cell = 2) {
  const R = map.marbleRadius;
  const W = map.width;
  const yTop = map.spawn.y0;
  const yBot = map.finishY + cell;
  const cols = Math.floor(W / cell) + 1;
  const rows = Math.floor((yBot - yTop) / cell) + 1;
  const blocked = new Uint8Array(cols * rows);
  const toX = (c) => c * cell;
  const toY = (r) => yTop + r * cell;

  /** 중심과 장애물 표면 사이가 구슬 반지름보다 가까우면 막힌 칸 */
  const markBox = (minX, minY, maxX, maxY, isBlocked) => {
    const c0 = Math.max(0, Math.floor(minX / cell));
    const c1 = Math.min(cols - 1, Math.ceil(maxX / cell));
    const r0 = Math.max(0, Math.floor((minY - yTop) / cell));
    const r1 = Math.min(rows - 1, Math.ceil((maxY - yTop) / cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const k = r * cols + c;
        if (!blocked[k] && isBlocked(toX(c), toY(r))) blocked[k] = 1;
      }
    }
  };
  for (const o of map.circles) {
    const lim = o.r + R - 0.5;
    markBox(o.x - lim, o.y - lim, o.x + lim, o.y + lim, (x, y) => (x - o.x) ** 2 + (y - o.y) ** 2 < lim * lim);
  }
  for (const s of map.segments) {
    const lim = s.t + R - 0.5;
    markBox(
      Math.min(s.x1, s.x2) - lim,
      Math.min(s.y1, s.y2) - lim,
      Math.max(s.x1, s.x2) + lim,
      Math.max(s.y1, s.y2) + lim,
      (x, y) => distPointSeg(x, y, s.x1, s.y1, s.x2, s.y2) < lim,
    );
  }
  // 좌우 끝 칸(벽 안쪽 구슬 반지름 이내)은 물리 경계 장치 때문에 갈 수 없다.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) if (toX(c) < R || toX(c) > W - R) blocked[r * cols + c] = 1;
  }

  // reach: 시작 구역 맨 윗줄 빈 칸에서 상하좌우로 퍼진다.
  const reach = new Uint8Array(cols * rows);
  const queue = new Int32Array(cols * rows);
  let head = 0;
  let tail = 0;
  const { x0, x1 } = map.spawn;
  for (let c = Math.ceil(x0 / cell); c <= Math.floor(x1 / cell); c++) {
    if (!blocked[c]) {
      reach[c] = 1;
      queue[tail++] = c;
    }
  }
  while (head < tail) {
    const k = queue[head++];
    const r = Math.floor(k / cols);
    const c = k - r * cols;
    const nb = [r > 0 ? k - cols : -1, r < rows - 1 ? k + cols : -1, c > 0 ? k - 1 : -1, c < cols - 1 ? k + 1 : -1];
    for (const n of nb) {
      if (n >= 0 && !blocked[n] && !reach[n]) {
        reach[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // canFinish: 맨 아랫줄(결승선 아래) 빈 칸에서 거꾸로 퍼진다. 위 이웃(아래로 내려와 닿음), 좌우 이웃.
  const fin = new Uint8Array(cols * rows);
  head = 0;
  tail = 0;
  for (let c = 0; c < cols; c++) {
    const k = (rows - 1) * cols + c;
    if (!blocked[k]) {
      fin[k] = 1;
      queue[tail++] = k;
    }
  }
  while (head < tail) {
    const k = queue[head++];
    const r = Math.floor(k / cols);
    const c = k - r * cols;
    const nb = [r > 0 ? k - cols : -1, c > 0 ? k - 1 : -1, c < cols - 1 ? k + 1 : -1];
    for (const n of nb) {
      if (n >= 0 && !blocked[n] && !fin[n]) {
        fin[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  let pockets = 0;
  let sample = null;
  for (let k = 0; k < cols * rows; k++) {
    if (reach[k] && !fin[k]) {
      pockets++;
      if (!sample) {
        const r = Math.floor(k / cols);
        sample = { x: toX(k - r * cols), y: toY(r) };
      }
    }
  }
  return { pockets, sample };
}

/**
 * 신규 맵 엄격 검사 전체. 기하 위반과 주머니를 모두 확인한다.
 * @returns {{ok: boolean, errors: string[]}}
 */
export function checkStrict(map) {
  const errors = [];
  try {
    errors.push(...checkGeometry(map));
    // 최소 장애물 수(랜덤 장애물 맵): 너무 적으면 "장애물 많은 맵"이 아니다.
    if (Number.isFinite(map.minObstacles) && !(map.obstacleCount >= map.minObstacles)) {
      errors.push(`장애물 ${map.obstacleCount}개 < 최소 ${map.minObstacles}개`);
    }
    const p = findPockets(map);
    if (p.pockets > 0) errors.push(`주머니 ${p.pockets}칸 (예: x=${p.sample.x} y=${p.sample.y})`);
  } catch (err) {
    errors.push(`엄격 검사 중 예외: ${err.message}`);
  }
  return { ok: errors.length === 0, errors };
}
