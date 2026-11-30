// verify-rank.mjs — 패자·순위 판정 독립 검산과 끼임 확인(Q02, Q07, Q08)
// 실행: node tests/verify-rank.mjs <맵 id> [판 수(기본 200)] [난수 시작값(기본 1)]
//       node tests/verify-rank.mjs info   → 맵별 장애물 수
// stress.mjs와 다른 점:
//  1) 인원 2~50명 전부와 화면에서 만드는 범위(0~999999)의 시드를 섞어 쓴다.
//  2) 게임의 순위 목록을 믿지 않고, 구슬 좌표를 따로 추적해 도착 순서를 다시 계산한다.
//  3) 마지막 한 명도 결승선까지 계속 굴려서, 조기 종료에 가려진 끼임이 없는지 본다.
import { Game, STATE } from '../js/game.js';
import { listMaps, getMap, hasMap } from '../js/maps/index.js';
import { mulberry32 } from '../js/rng.js';
import { TICK_RATE } from '../js/physics.js';

const arg = process.argv[2];

if (arg === 'info') {
  for (const { id } of listMaps()) {
    const { map } = getMap(id);
    const pins = map.circles.filter((c) => c.kind === 'pin').length;
    const bumpers = map.circles.length - pins;
    const segs = map.segments.length - 2; // 좌우 외벽 제외
    const total = map.circles.length + segs + map.rotors.length;
    console.log(
      `[${id}] 핀 ${pins}, 범퍼 ${bumpers}, 경사판 ${segs}, 회전 막대 ${map.rotors.length}, ` +
        `합계 ${total}, 결승선 ${map.finishY}, 높이 1000당 ${((total / map.finishY) * 1000).toFixed(0)}`,
    );
  }
  process.exit(0);
}

if (!hasMap(arg)) {
  console.log(`알 수 없는 맵: ${arg}`);
  process.exit(1);
}
const GAMES = Number(process.argv[3]) || 200;
const pickRng = mulberry32(Number(process.argv[4]) || 1);
const SOLO_LIMIT_TICKS = 60 * TICK_RATE; // 마지막 구슬 확인용 상한(60초)

let fail = 0;
let maxSec = 0;
let maxFullSec = 0;
let nudged = 0;
let lastStanding = 0;

for (let i = 0; i < GAMES; i++) {
  const n = 2 + (i % 49); // 2~50명을 차례로
  const seed = Math.floor(pickRng() * 1000000);
  try {
    const names = Array.from({ length: n }, (_, k) => `p${k}`);
    const g = new Game({ names, seed, map: getMap(arg, { seed }).map }); // 시드 맵은 게임 시드로 배치
    const finishY = g.map.finishY;
    const arrived = new Map(); // index → {tick, y}
    const watch = () => {
      for (const m of g.marbles) {
        if (!arrived.has(m.index) && m.body.y >= finishY) {
          arrived.set(m.index, { tick: g.world.tick, y: m.body.y });
        }
      }
    };
    g.start();
    while (g.state === STATE.RUNNING) {
      g.step();
      watch();
    }
    const problems = [];
    if (g.endReason === 'timeout') problems.push('timeout');
    if (g.world.nudgeCount > 0) nudged++;
    maxSec = Math.max(maxSec, g.elapsedSec);

    // 독립 계산한 도착 순서: 틱 → 깊이 → 입력 순서. 미도착 구슬은 맨 뒤.
    const mine = [...arrived.entries()]
      .sort((a, b) => a[1].tick - b[1].tick || b[1].y - a[1].y || a[0] - b[0])
      .map(([idx]) => idx);
    const missing = g.marbles.map((m) => m.index).filter((idx) => !arrived.has(idx));
    if (missing.length > 1) problems.push(`미도착 ${missing.length}`);
    if (missing.length === 1) lastStanding++;
    const expected = [...mine, ...missing];
    const actual = g.results.map((r) => r.index);
    if (actual.length !== n || new Set(actual).size !== n) problems.push('순위 누락/중복');
    if (expected.join() !== actual.join()) problems.push('순위 불일치');
    if (!g.loser || g.loser.index !== expected[n - 1]) problems.push('패자 오판정');

    // 남은 한 명을 끝까지 굴려 본다(원래 판정에는 영향 없음).
    if (missing.length === 1) {
      const body = g.marbles[missing[0]].body;
      body.active = true;
      while (body.y < finishY && g.world.tick < SOLO_LIMIT_TICKS) g.world.step();
      if (body.y < finishY) problems.push(`마지막 구슬 60초 내 미도착 x=${body.x.toFixed(0)} y=${body.y.toFixed(0)}`);
    }
    maxFullSec = Math.max(maxFullSec, g.world.tick / TICK_RATE);

    if (problems.length) {
      fail++;
      console.log(`FAIL [${arg}] n=${n} seed=${seed}: ${problems.join(', ')}`);
    }
  } catch (err) {
    // 예외도 실패로 세고 다음 판으로 넘어간다.
    fail++;
    console.log(`FAIL [${arg}] n=${n} seed=${seed}: 예외 ${err.message}`);
  }
}

console.log(
  `[${arg}] 판 수 ${GAMES}, 실패 ${fail}, 넛지 난 판 ${nudged}(${((nudged / GAMES) * 100).toFixed(2)}%), ` +
    `마지막 생존 종료 ${lastStanding}, 게임 최장 ${maxSec.toFixed(1)}초, 전원 도착까지 최장 ${maxFullSec.toFixed(1)}초`,
);
process.exitCode = fail ? 1 : 0;
