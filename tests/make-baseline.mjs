// make-baseline.mjs — 기존 맵(classic) 회귀 기준값을 저장한다(M09).
// 맵을 추가하기 "전"에 한 번 실행해 둔 결과와, 추가 후 결과가 같아야 한다.
// 사용법: node tests/make-baseline.mjs  → tests/fixtures/classic-baseline.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../js/game.js';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

/** 인원 × 시드 1~6의 순위(index)와 도착 틱을 모은다. */
export function collectClassic(makeGame) {
  const rows = [];
  for (const n of [2, 10, 50]) {
    const names = Array.from({ length: n }, (_, i) => `p${i}`);
    for (let seed = 1; seed <= 6; seed++) {
      const g = makeGame({ names, seed });
      const res = g.runToEnd();
      rows.push({ n, seed, order: res.map((r) => r.index), ticks: res.map((r) => r.tick), end: g.endReason });
    }
  }
  return rows;
}

// 직접 실행했을 때만 파일을 쓴다(다른 테스트에서 import할 때는 쓰지 않음).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    const rows = collectClassic((cfg) => new Game(cfg));
    writeFileSync(join(OUT_DIR, 'classic-baseline.json'), JSON.stringify(rows));
    console.log(`저장: ${rows.length}판`);
  } catch (err) {
    console.error('기준값 저장 실패:', err.message);
    process.exitCode = 1;
  }
}
