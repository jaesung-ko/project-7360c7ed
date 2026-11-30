// index.js — 맵 레지스트리와 맵 검증
// UI, 게임, 테스트는 모두 여기의 id로 맵을 고른다. 알 수 없거나 검증에 실패한 맵은 classic으로 되돌린다.

import { logError, logEvent } from '../logger.js';
import * as classic from './classic.js';
import * as maze from './maze.js';
import * as chaos from './chaos.js';
import * as portal from './portal.js';
import * as simple from './simple.js';
import * as zigzag from './zigzag.js';
import * as layers from './layers.js';
import * as dense from './dense.js';
import { checkStrict } from './checks.js';

export const DEFAULT_MAP_ID = 'classic';

/** 선택 상자에 보일 순서: 기본 맵 → 신규 3종(미로, 랜덤, 웜홀) → 기존 4종 */
const MODULES = [classic, maze, chaos, portal, simple, zigzag, layers, dense];
const BY_ID = new Map(MODULES.map((m) => [m.meta.id, m]));

/** 시드로 배치가 바뀌는 맵(chaos)이 검사에 실패했을 때 다른 난수열로 다시 만들어 볼 횟수 */
export const MAX_REGEN_ATTEMPTS = 8;

/** 장애물 사이 틈의 최소값. 이보다 좁으면(0 초과) 구슬 두 개가 아치처럼 걸릴 수 있다. */
export const MIN_GAP = 28;
/** 시작 구역(최대 50명 → 3줄, y 30~70) 아래로 장애물이 시작해야 하는 높이 */
export const SPAWN_CLEAR_Y = 100;

/** 맵 목록 [{id, name, desc, strict?, seeded?}] */
export function listMaps() {
  return MODULES.map((m) => ({ ...m.meta }));
}

export function hasMap(id) {
  return typeof id === 'string' && BY_ID.has(id);
}

/** 저장값이나 선택값을 올바른 맵 id로 바꾼다. 알 수 없으면 기본 맵. */
export function resolveMapId(raw) {
  return hasMap(raw) ? raw : DEFAULT_MAP_ID;
}

/** 점과 선분 사이 거리 */
function distToSegment(px, py, s) {
  const ex = s.x2 - s.x1;
  const ey = s.y2 - s.y1;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((px - s.x1) * ex + (py - s.y1) * ey) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  const dx = px - (s.x1 + ex * t);
  const dy = py - (s.y1 + ey * t);
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 맵이 끼임 없이 돌아갈 수 있는 기하 조건을 지키는지 검사한다(M01).
 * - 좌표가 유한하고 폭 안에 있으며, 결승선이 높이 안에 있다.
 * - 장애물은 시작 구역 아래, 결승선 위에 있다.
 * - 원-원, 원-선분 틈은 겹치거나(0 이하, 한 덩어리) MIN_GAP 이상이다.
 * - 회전 막대가 휩쓰는 원은 다른 장애물과 MIN_GAP 이상 떨어진다.
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateMap(map) {
  const errors = [];
  const fin = (...v) => v.every((n) => Number.isFinite(n));
  try {
    const { width: W, height: H, finishY } = map;
    if (!fin(W, H, finishY) || W <= 0 || finishY <= SPAWN_CLEAR_Y || finishY >= H) {
      errors.push(`크기/결승선 오류 W=${W} H=${H} finishY=${finishY}`);
    }
    if (!fin(map.marbleRadius) || !map.spawn || map.spawn.x1 > W) errors.push('구슬/시작 구역 오류');

    const circles = map.circles ?? [];
    // 바깥 벽(세로로 맵 전체를 덮는 선분)은 원-벽 틈 검사에는 쓰고 결승선 검사에서는 뺀다.
    const segments = map.segments ?? [];
    const isOuter = (s) => s.x1 === s.x2 && (s.x1 === 0 || s.x1 === W) && s.y1 < 0;
    // 회전 막대는 휩쓰는 원으로 본다.
    const sweeps = (map.rotors ?? []).map((r, i) => ({ x: r.cx, y: r.cy, r: r.half + r.t, label: `rotor${i}` }));

    for (const [i, c] of circles.entries()) {
      if (!fin(c.x, c.y, c.r) || c.x < 0 || c.x > W) errors.push(`circle${i} 좌표 오류`);
      if (c.y - c.r < SPAWN_CLEAR_Y || c.y + c.r >= finishY) errors.push(`circle${i} 높이 범위 밖 y=${c.y}`);
    }
    for (const s of sweeps) {
      if (s.x - s.r < 0 || s.x + s.r > W || s.y - s.r < SPAWN_CLEAR_Y || s.y + s.r >= finishY) {
        errors.push(`${s.label} 범위 밖`);
      }
    }
    for (const [i, s] of segments.entries()) {
      if (!fin(s.x1, s.y1, s.x2, s.y2, s.t)) errors.push(`segment${i} 좌표 오류`);
      else if (!isOuter(s) && Math.max(s.y1, s.y2) >= finishY) errors.push(`segment${i}가 결승선 아래`);
    }

    // 틈 검사: 0 < gap < MIN_GAP 이면 끼임 위험
    const badGap = (g) => g > 1e-6 && g < MIN_GAP;
    const solids = [...circles.map((c, i) => ({ ...c, label: `circle${i}` }))];
    for (let i = 0; i < solids.length; i++) {
      const a = solids[i];
      for (let j = i + 1; j < solids.length; j++) {
        const b = solids[j];
        const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        if (badGap(g)) errors.push(`${a.label}-${b.label} 틈 ${g.toFixed(1)}`);
      }
      for (const [k, s] of segments.entries()) {
        const g = distToSegment(a.x, a.y, s) - a.r - s.t;
        if (badGap(g)) errors.push(`${a.label}-segment${k} 틈 ${g.toFixed(1)}`);
      }
    }
    // 회전 막대는 무엇과도 겹치면 안 되고 틈도 MIN_GAP 이상이어야 한다.
    for (let i = 0; i < sweeps.length; i++) {
      const a = sweeps[i];
      const others = [...solids, ...sweeps.slice(i + 1)];
      for (const b of others) {
        const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        if (g < MIN_GAP) errors.push(`${a.label}-${b.label} 틈 ${g.toFixed(1)}`);
      }
      for (const [k, s] of segments.entries()) {
        const g = distToSegment(a.x, a.y, s) - a.r - s.t;
        if (g < MIN_GAP) errors.push(`${a.label}-segment${k} 틈 ${g.toFixed(1)}`);
      }
    }
  } catch (err) {
    errors.push(`검증 중 예외: ${err.message}`);
  }
  return { ok: errors.length === 0, errors };
}

/** 맵 하나의 전체 검사: 기본 검사 + 신규 맵(meta.strict)은 엄격 검사(checks.js)까지 */
function fullCheck(mod, map) {
  const v = validateMap(map);
  if (!v.ok || !mod.meta.strict) return v;
  return checkStrict(map);
}

/** 모양이 고정인 맵의 검증 결과 캐시(시드 맵은 배치가 매번 달라 캐시하지 않는다) */
const validated = new Map();

/**
 * 시드 맵(chaos)을 만든다. 검사에 실패하면 attempt 1~MAX_REGEN_ATTEMPTS로 다시 만들고,
 * 그래도 실패하면 예외를 던진다(getMap이 기록하고 classic으로 복구).
 */
function createSeeded(mod, seed) {
  const errs = [];
  for (let attempt = 0; attempt <= MAX_REGEN_ATTEMPTS; attempt++) {
    const map = mod.create({ seed, attempt });
    const v = fullCheck(mod, map);
    if (v.ok) {
      // 재생성 성공은 오류가 아니므로 이벤트로 남긴다(재현 조사용).
      if (attempt > 0) logEvent('map.regen',`${mod.meta.id} seed=${seed} attempt=${attempt}에서 생성 성공`);
      return map;
    }
    errs.push(`#${attempt}: ${v.errors[0]}`);
  }
  throw new Error(`맵 생성 실패(${mod.meta.id} seed=${seed}): ${errs.slice(0, 3).join('; ')}`);
}

/**
 * 맵을 만든다. 알 수 없는 id, 생성 실패, 검증 실패면 오류를 기록하고 기본 맵을 돌려준다(M02, N12).
 * 맵 객체는 호출마다 새로 만든다(판끼리 상태를 공유하지 않게, M08).
 * @param {string} id
 * @param {{seed?: number}} [opts] 시드 맵(chaos)의 배치를 정할 게임 시드. 없으면 예시 시드.
 * @returns {{id: string, meta: object, map: object, fallback: boolean}}
 */
export function getMap(id, opts = {}) {
  if (!hasMap(id)) {
    logError('map.unknown', `알 수 없는 맵 id: ${String(id).slice(0, 40)} → ${DEFAULT_MAP_ID}`);
    return { ...loadDefault(), fallback: true };
  }
  if (id === DEFAULT_MAP_ID) return { ...loadDefault(), fallback: false };
  return loadModule(BY_ID.get(id), opts, true);
}

/**
 * 맵 모듈 하나로 맵을 만들고 검사한다. 실패하면 기록하고 classic으로 복구한다(N12).
 * 테스트에서 일부러 실패하는 가짜 모듈을 넣어 볼 수 있게 내보낸다(loadModuleForTest).
 * @param {{meta: object, create: Function, EXAMPLE_SEED?: number}} mod
 * @param {{seed?: number}} opts
 * @param {boolean} useCache 고정 맵 검증 결과 캐시 사용 여부
 */
function loadModule(mod, opts, useCache) {
  const id = mod?.meta?.id;
  try {
    let map;
    if (mod.meta.seeded) {
      const seed = Number.isFinite(opts.seed) ? opts.seed >>> 0 : mod.EXAMPLE_SEED ?? 1;
      map = createSeeded(mod, seed);
    } else {
      map = mod.create();
      let v = useCache ? validated.get(id) : undefined;
      if (!v) {
        v = fullCheck(mod, map);
        if (useCache) validated.set(id, v);
      }
      if (!v.ok) throw new Error(`맵 검증 실패(${id}): ${v.errors.slice(0, 3).join('; ')}`);
    }
    return { id, meta: { ...mod.meta }, map, fallback: false };
  } catch (err) {
    logError('map.load', err);
    return { ...loadDefault(), fallback: true };
  }
}

/** 테스트 전용: 가짜 맵 모듈로 생성 실패·복구 경로를 확인한다(캐시는 쓰지 않음). */
export function loadModuleForTest(mod, opts = {}) {
  return loadModule(mod, opts, false);
}

/** 기본 맵(classic)은 기존 코드 그대로라 검증 실패로 막지 않는다. */
function loadDefault() {
  return { id: DEFAULT_MAP_ID, meta: { ...classic.meta }, map: classic.create() };
}
