// portals.js — 순간이동 포털(웜홀 맵 전용, N13)
// 포털 데이터: {id, kind: 'forward' | 'back', x, y, r, tx, ty}
//  - 구슬 중심이 입구 원(x, y, r) 안에 들어오면 출구(tx, ty)로 옮긴다.
//  - 구슬마다 포털별로 한 번만 쓸 수 있다(무한 반복 방지). 비트마스크로 기록한다.
//  - 가로 속도(vx)는 유지하고, 세로 속도(vy)는 0~MAX_EXIT_VY로 제한한다(출구에서 튀어 오르거나 너무 빨리 떨어지지 않게).
// 결정성: 구슬 배열 순서 → 포털 배열 순서로 검사하고 난수를 쓰지 않는다.

/** 출구에서의 최대 낙하 속도 */
export const MAX_EXIT_VY = 200;
/** 한 맵에 둘 수 있는 최대 포털 수(비트마스크 크기) */
export const MAX_PORTALS = 30;

/**
 * 한 틱이 끝난 뒤 포털 진입을 처리한다.
 * @param {object} world physics.js World (marbles, portals, tick, teleportCount를 사용)
 */
export function applyPortals(world) {
  const ps = world.portals;
  for (const m of world.marbles) {
    if (!m.active) continue;
    for (let i = 0; i < ps.length; i++) {
      const bit = 1 << i;
      if (m.portalMask & bit) continue; // 이미 쓴 포털
      const p = ps[i];
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      if (dx * dx + dy * dy > p.r * p.r) continue;

      // 이동: 위치를 출구로, 세로 속도는 범위 제한
      m.portalMask |= bit;
      m.x = p.tx;
      m.y = p.ty;
      if (m.vy < 0) m.vy = 0;
      else if (m.vy > MAX_EXIT_VY) m.vy = MAX_EXIT_VY;
      m.teleports++;
      world.teleportCount++;

      // 끼임 판정 기준점 초기화(뒤로 보내진 구슬이 곧바로 구출되지 않게)
      m.ax = m.x;
      m.ay = m.y;
      m.at = world.tick;
      m.bestY = m.y;
      m.bestTick = world.tick;
      break; // 한 틱에 한 번만 이동
    }
  }
}
