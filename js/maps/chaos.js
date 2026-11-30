// chaos.js — 랜덤 장애물: 게임 시드로 장애물 위치·종류를 매번 새로 만든다(150개 안팎).
// - 같은 시드면 같은 배치(재현), 다른 시드면 다른 배치(N11).
// - 맵 난수는 게임 물리 난수와 섞이지 않게 mulberry32(hashSeed('chaos:' + seed))로 따로 만든다.
// - 모든 무작위 장애물은 서로·벽·고정 경사와 GAP 이상 떨어뜨린다(아무것에도 닿지 않음 → V자 주머니가 생기지 않음).
// - 생성 결과가 검사(checks.js)를 통과하지 못하면 index.js가 attempt 1~8로 다시 만든다.
import { createBuilder } from './parts.js';
import { mulberry32, hashSeed } from '../rng.js';
import { distPointSeg, distSegSeg } from './checks.js';

export const meta = {
  id: 'chaos',
  name: '랜덤 장애물',
  desc: '판마다(시드마다) 위치·종류가 바뀌는 장애물 150여 개. 같은 시드면 같은 배치',
  strict: true,
  seeded: true,
};

/** 시드 입력이 없을 때 미리보기에 쓰는 예시 시드 */
export const EXAMPLE_SEED = 1;
/** 무작위 장애물 사이 최소 틈(검사 기준 32보다 조금 넉넉하게) */
const GAP = 34;
/** 핀과 핀 사이 최소 틈(검사 기준 32에 부동소수 여유 0.5) */
const PIN_GAP = 32.5;
/** 장애물을 놓는 높이 범위와 띠 수 */
const Y_TOP = 150;
const Y_BOTTOM = 1640;
const BANDS = 6;
/** 목표·최소 장애물 수(고정 벽·깔때기 제외) */
export const TARGET_COUNT = 150;
export const MIN_COUNT = 120;

/**
 * 랜덤 장애물 맵을 만든다.
 * @param {{seed?: number, attempt?: number}} [opts] attempt>0이면 다른 난수열로 다시 만든다.
 */
export function create({ seed = EXAMPLE_SEED, attempt = 0, target = TARGET_COUNT } = {}) {
  const key = attempt > 0 ? `chaos:${seed >>> 0}:${attempt}` : `chaos:${seed >>> 0}`;
  const rng = mulberry32(hashSeed(key));
  const rand = (a, b) => a + (b - a) * rng();
  const b = createBuilder(1900, 1830);
  const { W } = b;

  // 놓인 모양(거리 검사용). 원: {c: true, x, y, r}, 선분: {c: false, x1, y1, x2, y2, t}
  const shapes = [];
  const segShape = (x1, y1, x2, y2, t = 3) => ({ c: false, x1, y1, x2, y2, t });
  /** 새 모양과 기존 모양들·좌우 벽 사이 틈이 모두 GAP 이상인지 */
  const fits = (s) => {
    // 좌우 벽(x=0, x=W, 두께 3)
    const minX = s.c ? s.x - s.r : Math.min(s.x1, s.x2) - s.t;
    const maxX = s.c ? s.x + s.r : Math.max(s.x1, s.x2) + s.t;
    if (minX - 3 < GAP || W - 3 - maxX < GAP) return false;
    for (const o of shapes) {
      let d;
      if (s.c && o.c) d = Math.hypot(s.x - o.x, s.y - o.y) - s.r - o.r;
      else if (s.c) d = distPointSeg(s.x, s.y, o.x1, o.y1, o.x2, o.y2) - s.r - o.t;
      else if (o.c) d = distPointSeg(o.x, o.y, s.x1, s.y1, s.x2, s.y2) - o.r - s.t;
      else d = distSegSeg(s, o) - s.t - o.t;
      // 핀끼리는 검사 기준(32)에 가깝게 붙여 더 많이 넣는다. 나머지는 GAP으로 넉넉하게.
      if (d < (s.pin && o.pin ? PIN_GAP : GAP)) return false;
    }
    return true;
  };

  // 1) 고정: 벽에 붙은 짧은 경사(벽을 따라 곧장 떨어지는 길을 막음)와 마지막 깔때기
  const wallSlope = (left, y) => {
    const s = left ? segShape(0, y, 34, y + 30) : segShape(W, y, W - 34, y + 30);
    b.seg(s.x1, s.y1, s.x2, s.y2);
    shapes.push(s);
  };
  for (const y of [420, 820, 1220]) wallSlope(true, y);
  for (const y of [620, 1020, 1420]) wallSlope(false, y);
  b.funnel(1660, 1790, 80);
  shapes.push(segShape(0, 1660, W / 2 - 40, 1790), segShape(W, 1660, W / 2 + 40, 1790));

  const bandH = (Y_BOTTOM - Y_TOP) / BANDS;
  const bandY = (i) => Y_TOP + i * bandH;
  /** n개를 띠에 고르게 나눠 띠 번호 목록으로 만든다(어느 띠가 하나 더 받을지는 난수). */
  const spread = (n) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push(i % BANDS);
    // 나머지 몫을 받는 띠를 섞는다.
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  /** 띠 안에서 maker()로 만든 모양을 tries번까지 놓아 본다. */
  const place = (band, maker, tries, commit) => {
    for (let t = 0; t < tries; t++) {
      const s = maker(bandY(band), bandY(band + 1));
      if (fits(s)) {
        shapes.push(s);
        commit(s);
        return true;
      }
    }
    return false;
  };
  let count = 0;

  // 2) 회전 막대 3~6개(휩쓰는 원으로 검사). 위 띠(시작 구역 근처)는 피한다.
  const nRotor = 3 + Math.floor(rng() * 4);
  for (const band of spread(nRotor)) {
    const half = rand(28, 38);
    const dir = rng() < 0.5 ? 1 : -1;
    place(
      band,
      (y0, y1) => ({ c: true, x: rand(0, W), y: rand(Math.max(y0, 240) + half, y1 - half), r: half + 4, half, dir }),
      40,
      (s) => {
        b.rotor(s.x, s.y, s.half, s.dir);
        count++;
      },
    );
  }

  // 3) 짧은 경사판 8~16개: 가로 40~90, 기울기 0.75~1.1, 방향 무작위. 양 끝 모두 아무것에도 닿지 않는다.
  const nSlope = 8 + Math.floor(rng() * 9);
  for (const band of spread(nSlope)) {
    place(
      band,
      (y0, y1) => {
        const span = rand(40, 90);
        const drop = span * rand(0.75, 1.1);
        const x = rand(0, W - span);
        const y = rand(y0, y1 - drop);
        return rng() < 0.5 ? segShape(x, y, x + span, y + drop) : segShape(x + span, y, x, y + drop);
      },
      60,
      (s) => {
        b.seg(s.x1, s.y1, s.x2, s.y2);
        count++;
      },
    );
  }

  // 4) 범퍼 8~20개(반지름 11~16)
  const nBumper = 8 + Math.floor(rng() * 13);
  for (const band of spread(nBumper)) {
    place(
      band,
      (y0, y1) => {
        const r = rand(11, 16);
        return { c: true, x: rand(0, W), y: rand(y0 + r, y1 - r), r };
      },
      60,
      (s) => {
        b.bumper(s.x, s.y, s.r);
        count++;
      },
    );
  }

  // 5) 핀으로 목표 개수까지 채운다(띠마다 고르게, 반지름 4)
  const pinMaker = (y0, y1) => ({ c: true, pin: true, x: rand(0, W), y: rand(y0 + 4, y1 - 4), r: 4 });
  const addPin = (s) => {
    b.pin(s.x, s.y);
    count++;
  };
  const nPin = Math.max(0, target - count);
  for (const band of spread(nPin)) place(band, pinMaker, 120, addPin);
  // 띠가 꽉 차서 모자라면 아무 띠에나 더 넣어 본다(최소 개수 보장, 시도 횟수 상한으로 무한 반복 방지).
  for (let t = 0; t < 8000 && count < target; t++) place(Math.floor(rng() * BANDS), pinMaker, 1, addPin);

  const map = b.build();
  map.antiStuck = { windowSec: 4, minDrop: 24 };
  map.obstacleCount = count; // 테스트(N11)·안내용
  map.minObstacles = MIN_COUNT; // 이보다 적으면 checkStrict가 실패 → index.js가 다시 만든다
  map.seedKey = key;
  return map;
}

