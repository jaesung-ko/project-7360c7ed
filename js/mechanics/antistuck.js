// antistuck.js — 맵 공통 갇힘 방지(구출) 장치(N06)
// 기존 넛지(1초 정지 → 밀기)는 "멈춘" 구슬만 잡는다. 이 장치는 "움직이지만 내려가지 못하는" 구슬
// (회전 막대 주변을 맴돌거나 좁은 곳에서 튀기만 하는 구슬)을 잡는다.
//  - 구슬마다 지금까지 가장 낮게 내려간 y(bestY)와 그때 틱(bestTick)을 기록한다.
//  - bestY보다 minDrop 넘게 더 내려가면 기록을 갱신한다.
//  - windowSec 동안 갱신이 없으면 시드 난수로 밀어 준다(구출). 같은 구슬이 반복되면 더 세게 민다.
// 설정은 map.antiStuck = {windowSec, minDrop}. 기존 맵 결과를 바꾸지 않도록 설정이 있는 맵에서만 켠다.

/** 구출 기본 세기(가로, 위쪽) */
export const RESCUE = Object.freeze({ vx: 180, vy: 120, maxBoost: 3 });

/**
 * 한 틱이 끝난 뒤 구출이 필요한 구슬을 민다.
 * @param {object} world physics.js World (marbles, rng, tick, rescueCount 사용)
 * @param {{windowSec: number, minDrop: number}} cfg
 * @param {number} tickRate 초당 틱 수
 */
export function applyAntiStuck(world, cfg, tickRate) {
  const windowTicks = Math.round(cfg.windowSec * tickRate);
  for (const m of world.marbles) {
    if (!m.active) continue;
    if (m.y > m.bestY + cfg.minDrop) {
      m.bestY = m.y;
      m.bestTick = world.tick;
      continue;
    }
    if (world.tick - m.bestTick < windowTicks) continue;

    // 구출: 반복될수록 세게(최대 maxBoost배). 방향과 크기는 시드 난수라 재현된다.
    const boost = Math.min(1 + m.rescues, RESCUE.maxBoost);
    m.vx = (world.rng() * 2 - 1) * RESCUE.vx * boost;
    m.vy = -world.rng() * RESCUE.vy * boost;
    m.rescues++;
    world.rescueCount++;
    m.bestY = m.y;
    m.bestTick = world.tick;
  }
}
