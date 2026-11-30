// physics.js — 고정 타임스텝 2D 물리(구슬=원)
// 덧셈, 곱셈, 나눗셈, sqrt만 써서 같은 시드면 같은 결과가 나오게 한다(T06, T10).
// 충돌: 구슬-고정 원, 구슬-선분(캡슐), 구슬-회전 막대, 구슬-구슬.
// 맵 장치(포털, 구출)는 js/mechanics/ 모듈에 있고 맵에 설정이 있을 때만 동작한다.

import { applyPortals, MAX_PORTALS } from './mechanics/portals.js';
import { applyAntiStuck } from './mechanics/antistuck.js';

/** 1초당 물리 틱 수. 판정과 시간은 모두 이 틱 단위로 계산한다. */
export const TICK_RATE = 120;
export const TICK_MS = 1000 / TICK_RATE;
const SUBSTEPS = 2;
const DT = 1 / TICK_RATE / SUBSTEPS;

/** 물리 상수(테스트에서 확인할 수 있도록 내보낸다). */
export const PHYS = Object.freeze({
  gravity: 520, // 아래 방향 가속도
  maxSpeed: 650, // 속도 상한(터널링 방지: 서브스텝당 이동 < 3 단위)
  airDrag: 0.9995, // 서브스텝마다 곱하는 공기 저항
  friction: 0.985, // 접촉 시 접선 속도 감쇠
  marbleE: 0.6, // 구슬끼리 반발 계수
  stuckTicks: TICK_RATE, // 이 틱 수(1초) 동안 거의 안 움직이면 넛지
  stuckDist: 3, // "거의 안 움직임" 기준 거리
  nudgeSpeed: 220, // 넛지 세기
  pinSlip: 25, // 핀 정수리에 닿은 구슬에 주는 최소 옆 속도(꼭대기 균형 끼임 방지)
});

// 회전 막대: 서브스텝마다 0.01rad 회전(초당 2.4rad). sin/cos 대신 상수를 써서 브라우저 간 차이를 없앤다.
const ROT_COS = 0.9999500004166653;
const ROT_SIN = 0.009999833334166664;

/** 고정 물체를 격자 칸에 나눠 담아 근처 물체만 검사하는 공간 해시. */
class StaticGrid {
  constructor(cellSize) {
    this.cell = cellSize;
    this.cells = new Map();
    this.stamp = 0;
  }
  key(cx, cy) {
    return (cy + 64) * 4096 + (cx + 64);
  }
  insert(item, minX, minY, maxX, maxY) {
    const c = this.cell;
    for (let cy = Math.floor(minY / c); cy <= Math.floor(maxY / c); cy++) {
      for (let cx = Math.floor(minX / c); cx <= Math.floor(maxX / c); cx++) {
        const k = this.key(cx, cy);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(item);
      }
    }
  }
  /** 범위와 겹치는 칸의 물체를 중복 없이 out에 담는다. */
  query(minX, minY, maxX, maxY, out) {
    out.length = 0;
    const stamp = ++this.stamp;
    const c = this.cell;
    for (let cy = Math.floor(minY / c); cy <= Math.floor(maxY / c); cy++) {
      for (let cx = Math.floor(minX / c); cx <= Math.floor(maxX / c); cx++) {
        const list = this.cells.get(this.key(cx, cy));
        if (!list) continue;
        for (const it of list) {
          if (it._stamp === stamp) continue;
          it._stamp = stamp;
          out.push(it);
        }
      }
    }
    return out;
  }
}

/**
 * 구슬과 원(고정 또는 표면 속도가 있는 점)의 충돌을 처리한다.
 * @returns {boolean} 충돌했으면 true
 */
function collideCircle(m, cx, cy, cr, e, svx = 0, svy = 0, slip = 0) {
  const dx = m.x - cx;
  const dy = m.y - cy;
  const min = m.r + cr;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return false;

  let d = Math.sqrt(d2);
  let nx;
  let ny;
  if (d < 1e-9) {
    // 중심이 정확히 겹치면 위쪽으로 밀어낸다.
    nx = 0;
    ny = -1;
    d = 0;
  } else {
    nx = dx / d;
    ny = dy / d;
  }

  // 겹친 만큼 밀어낸다.
  const pen = min - d;
  m.x += nx * pen;
  m.y += ny * pen;

  // 상대 속도의 법선 성분을 반사하고 접선 성분은 마찰로 줄인다.
  const rvx = m.vx - svx;
  const rvy = m.vy - svy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const tx = -ny;
    const ty = nx;
    const vt = (rvx * tx + rvy * ty) * PHYS.friction;
    const newVn = -vn * e;
    m.vx = svx + nx * newVn + tx * vt;
    m.vy = svy + ny * newVn + ty * vt;
  }
  // 핀 꼭대기 미끄럼: 거의 정수리에 닿으면 옆으로 살짝 밀어 균형(끼임)을 깨뜨린다.
  // 방향은 접촉 위치(nx 부호)로, 정확히 가운데면 구슬 id 홀짝으로 정해 결정성을 지킨다.
  if (slip > 0 && ny < -0.9 && nx * nx < 0.04) {
    const side = nx > 0 ? 1 : nx < 0 ? -1 : m.id % 2 === 0 ? 1 : -1;
    if (m.vx * side < slip) m.vx = side * slip;
  }
  return true;
}

/** 선분 위에서 점 (px, py)에 가장 가까운 점을 구한다. */
function closestOnSegment(px, py, x1, y1, x2, y2) {
  const ex = x2 - x1;
  const ey = y2 - y1;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((px - x1) * ex + (py - y1) * ey) / len2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return [x1 + ex * t, y1 + ey * t];
}

export class World {
  /**
   * @param {object} map createMap() 결과
   * @param {() => number} rng 시드 난수(넛지에 사용)
   * @param {{nudge?: boolean}} [options] 테스트용 옵션
   */
  constructor(map, rng, options = {}) {
    this.map = map;
    this.rng = rng;
    this.nudgeEnabled = options.nudge !== false;
    this.tick = 0;
    this.marbles = [];
    this.nudgeCount = 0;
    // 신규 맵 장치: 포털과 구출(끼임 방지). 맵에 설정이 없으면 꺼져 있어 기존 맵 결과는 그대로다.
    this.portals = Array.isArray(map.portals) && map.portals.length ? map.portals.slice(0, MAX_PORTALS) : null;
    this.antiStuck = map.antiStuck ?? null;
    this.rescueCount = 0;
    this.teleportCount = 0;
    // 회전 막대는 상태(방향)가 바뀌므로 복사해서 쓴다.
    this.rotors = map.rotors.map((r) => ({ ...r }));

    // 고정 물체를 공간 해시에 등록한다.
    this.grid = new StaticGrid(40);
    for (const c of map.circles) {
      const item = { type: 'circle', ...c };
      this.grid.insert(item, c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r);
    }
    for (const s of map.segments) {
      const item = { type: 'segment', ...s };
      this.grid.insert(
        item,
        Math.min(s.x1, s.x2) - s.t,
        Math.min(s.y1, s.y2) - s.t,
        Math.max(s.x1, s.x2) + s.t,
        Math.max(s.y1, s.y2) + s.t,
      );
    }
    this._near = [];
  }

  /** 구슬을 추가한다. */
  addMarble({ id, x, y, vx = 0, vy = 0, r = this.map.marbleRadius }) {
    const m = {
      id, x, y, vx, vy, r, active: true, ax: x, ay: y, at: this.tick, nudges: 0,
      // 포털 사용 기록(비트마스크)과 구출 기준점(가장 낮게 내려간 y와 그 틱)
      portalMask: 0, teleports: 0, bestY: y, bestTick: this.tick, rescues: 0,
    };
    this.marbles.push(m);
    return m;
  }

  /** 물리를 1틱 진행한다. */
  step() {
    for (let s = 0; s < SUBSTEPS; s++) this.substep();
    this.tick++;
    if (this.portals) applyPortals(this);
    if (this.nudgeEnabled) this.checkStuck();
    // 구출은 넛지 옵션과 함께 켜고 끈다(테스트에서 nudge:false면 둘 다 끔).
    if (this.antiStuck && this.nudgeEnabled) applyAntiStuck(this, this.antiStuck, TICK_RATE);
  }

  substep() {
    const { gravity, maxSpeed, airDrag } = PHYS;
    const ms = this.marbles;

    // 회전 막대 회전
    for (const r of this.rotors) {
      const s = ROT_SIN * r.dir;
      const ux = r.ux * ROT_COS - r.uy * s;
      const uy = r.ux * s + r.uy * ROT_COS;
      const inv = 1 / Math.sqrt(ux * ux + uy * uy); // 오차 누적 방지용 정규화
      r.ux = ux * inv;
      r.uy = uy * inv;
    }

    // 적분(반암시적 오일러)
    for (const m of ms) {
      if (!m.active) continue;
      m.vy += gravity * DT;
      m.vx *= airDrag;
      m.vy *= airDrag;
      m.x += m.vx * DT;
      m.y += m.vy * DT;
    }

    // 구슬-고정 물체, 회전 막대 충돌
    const near = this._near;
    for (const m of ms) {
      if (!m.active) continue;
      const pad = m.r + 16;
      this.grid.query(m.x - pad, m.y - pad, m.x + pad, m.y + pad, near);
      for (const it of near) {
        if (it.type === 'circle') {
          collideCircle(m, it.x, it.y, it.r, it.e, 0, 0, PHYS.pinSlip);
        } else {
          const [px, py] = closestOnSegment(m.x, m.y, it.x1, it.y1, it.x2, it.y2);
          collideCircle(m, px, py, it.t, it.e);
        }
      }
      for (const r of this.rotors) this.collideRotor(m, r);
    }

    // 구슬-구슬 충돌(같은 질량)
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      if (!a.active) continue;
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        if (!b.active) continue;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        if (dy > min || dy < -min) continue;
        const dx = b.x - a.x;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        let nx;
        let ny;
        if (d < 1e-9) {
          nx = 1;
          ny = 0;
          d = 0;
        } else {
          nx = dx / d;
          ny = dy / d;
        }
        const half = (min - d) / 2;
        a.x -= nx * half;
        a.y -= ny * half;
        b.x += nx * half;
        b.y += ny * half;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const jn = (-(1 + PHYS.marbleE) * rv) / 2;
          a.vx -= jn * nx;
          a.vy -= jn * ny;
          b.vx += jn * nx;
          b.vy += jn * ny;
        }
      }
    }

    // 속도 상한과 월드 경계 안전장치(T09)
    const W = this.map.width;
    for (const m of ms) {
      if (!m.active) continue;
      const sp2 = m.vx * m.vx + m.vy * m.vy;
      if (sp2 > maxSpeed * maxSpeed) {
        const k = maxSpeed / Math.sqrt(sp2);
        m.vx *= k;
        m.vy *= k;
      }
      if (m.x < m.r) {
        m.x = m.r;
        if (m.vx < 0) m.vx = -m.vx * 0.5;
      } else if (m.x > W - m.r) {
        m.x = W - m.r;
        if (m.vx > 0) m.vx = -m.vx * 0.5;
      }
      if (m.y < -300) {
        m.y = -300;
        if (m.vy < 0) m.vy = 0;
      }
    }
  }

  /** 회전 막대(캡슐)와의 충돌. 막대 표면 속도를 반영해 쳐내는 효과를 낸다. */
  collideRotor(m, r) {
    const x1 = r.cx - r.ux * r.half;
    const y1 = r.cy - r.uy * r.half;
    const x2 = r.cx + r.ux * r.half;
    const y2 = r.cy + r.uy * r.half;
    const [px, py] = closestOnSegment(m.x, m.y, x1, y1, x2, y2);
    // 각속도 ω = 0.01rad × 서브스텝 수 × 틱 수 (rad/s)
    const omega = 0.01 * SUBSTEPS * TICK_RATE * r.dir;
    const rx = px - r.cx;
    const ry = py - r.cy;
    collideCircle(m, px, py, r.t, r.e, -omega * ry, omega * rx);
  }

  /** 1초 넘게 거의 움직이지 않은 구슬을 시드 난수로 밀어 준다(T08). */
  checkStuck() {
    const { stuckTicks, stuckDist, nudgeSpeed } = PHYS;
    for (const m of this.marbles) {
      if (!m.active) continue;
      const dx = m.x - m.ax;
      const dy = m.y - m.ay;
      if (dx * dx + dy * dy > stuckDist * stuckDist) {
        m.ax = m.x;
        m.ay = m.y;
        m.at = this.tick;
      } else if (this.tick - m.at >= stuckTicks) {
        m.vx = (this.rng() * 2 - 1) * nudgeSpeed;
        m.vy = -this.rng() * nudgeSpeed * 0.6;
        m.ax = m.x;
        m.ay = m.y;
        m.at = this.tick;
        m.nudges++;
        this.nudgeCount++;
      }
    }
  }
}
