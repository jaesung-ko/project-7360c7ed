// make-maps-baseline.mjs — 기존 추가 맵 4종(simple, zigzag, layers, dense) 회귀 기준값을 저장한다(N15).
// 신규 맵·물리 장치(포털, 끼임 방지)를 넣기 "전"에 한 번 실행해 둔 결과와, 넣은 뒤 결과가 같아야 한다.
// 사용법: node tests/make-maps-baseline.mjs  → tests/fixtures/maps-baseline.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../js/game.js';
import { getMap } from '../js/maps/index.js';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

/** 기준값을 저장할 기존 맵 id */
export const LEGACY_IDS = ['simple', 'zigzag', 'layers', 'dense'];

/**
 * 맵 하나에 대해 인원(2, 10, 50) × 시드(1~6)의 순위(index), 도착 틱, 종료 사유, 넛지 수를 모은다.
 * @param {string} id 맵 id
 */
export function collectMap(id) {
  const rows = [];
  for (const n of [2, 10, 50]) {
    const names = Array.from({ length: n }, (_, i) => `p${i}`);
    for (let seed = 1; seed <= 6; seed++) {
      const g = new Game({ names, seed, map: getMap(id).map });
      const res = g.runToEnd();
      rows.push({
        n,
        seed,
        order: res.map((r) => r.index),
        ticks: res.map((r) => r.tick),
        end: g.endReason,
        nudge: g.world.nudgeCount,
      });
    }
  }
  return rows;
}

// 직접 실행했을 때만 파일을 쓴다(다른 테스트에서 import할 때는 쓰지 않음).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    const out = {};
    for (const id of LEGACY_IDS) out[id] = collectMap(id);
    writeFileSync(join(OUT_DIR, 'maps-baseline.json'), JSON.stringify(out));
    console.log(`저장: ${LEGACY_IDS.length}개 맵 × ${out[LEGACY_IDS[0]].length}판`);
  } catch (err) {
    console.error('기준값 저장 실패:', err.message);
    process.exitCode = 1;
  }
}
