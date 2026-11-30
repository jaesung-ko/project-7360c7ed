// bench.mjs — 맵 튜닝용: 인원별 자연 종료 시간과 넛지 횟수를 잰다.
// 사용법: node tests/bench.mjs
import { Game } from '../js/game.js';

for (const n of [2, 10, 30, 50]) {
  const names = Array.from({ length: n }, (_, i) => `p${i}`);
  const rows = [];
  for (let seed = 1; seed <= 6; seed++) {
    const t0 = Date.now();
    // 시간 초과를 크게 잡아 자연 종료 시간을 본다.
    const g = new Game({ names, seed, timeoutSec: 300 });
    g.runToEnd();
    rows.push(`${g.elapsedSec.toFixed(1)}s/${g.endReason}/nudge${g.world.nudgeCount}/${Date.now() - t0}ms`);
  }
  console.log(`n=${n}:`, rows.join('  '));
}
