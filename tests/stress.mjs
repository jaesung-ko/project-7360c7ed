// stress.mjs — 끼임/꼴찌 판정 대량 검증: 맵별로 여러 인원 × 여러 시드를 기본 제한(30초)으로 돌린다.
// 사용법: node tests/stress.mjs [시드 개수(기본 100)] [맵 id(생략하면 전체 맵)]
//   예) node tests/stress.mjs 300 zigzag
// 실패 조건: 시간 초과 종료, 순위 누락/중복, 패자가 마지막 순위가 아님, 넛지 난 판이 1% 초과,
//            최장 소요 시간이 26초 초과(M03~M06).
import { Game } from '../js/game.js';
import { listMaps, getMap, hasMap } from '../js/maps/index.js';

const SEEDS = Number(process.argv[2]) || 100;
const mapArg = process.argv[3];
const SIZES = [2, 3, 5, 10, 20, 50];
// 넛지가 난 판의 허용 비율. 넘으면 맵에 끼는 곳이 있다는 뜻이다.
const MAX_NUDGE_RATE = 0.01;
// 50명 기준 최장 소요 시간 상한(제한 30초보다 여유 있게)
const MAX_SEC = 26;

if (mapArg && !hasMap(mapArg)) {
  console.log(`알 수 없는 맵: ${mapArg} (가능: ${listMaps().map((m) => m.id).join(', ')})`);
  process.exit(1);
}
const ids = mapArg ? [mapArg] : listMaps().map((m) => m.id);

/** 맵 하나를 검증하고 통과 여부를 돌려준다. */
function stressMap(id) {
  let fail = 0;
  let maxSec = 0;
  let totalNudge = 0;
  let nudgedGames = 0;
  let rescuedGames = 0; // 구출(신규 맵 끼임 방지 장치)이 한 번이라도 난 판 수
  const secsBySize = {};

  for (const n of SIZES) {
    const names = Array.from({ length: n }, (_, i) => `p${i}`);
    let sum = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      try {
        const { map } = getMap(id, { seed }); // 시드 맵(chaos)은 판마다 배치가 바뀐다
        const g = new Game({ names, seed, map });
        const res = g.runToEnd();
        const problems = [];
        // 시간 초과로 끝나면 구슬이 어딘가 걸렸다는 뜻이다.
        if (g.endReason === 'timeout') problems.push('timeout');
        // 넛지·구출은 안전장치라 실패로 치지 않고 판 수만 센다(아래에서 비율로 판정).
        if (g.world.nudgeCount > 0) {
          nudgedGames++;
          console.log(`WARN [${id}] n=${n} seed=${seed}: nudge${g.world.nudgeCount}`);
        }
        if (g.world.rescueCount > 0) {
          rescuedGames++;
          console.log(`WARN [${id}] n=${n} seed=${seed}: rescue${g.world.rescueCount}`);
        }
        // 모든 참가자가 정확히 한 번씩 순위를 받아야 한다.
        const idx = new Set(res.map((r) => r.index));
        if (res.length !== n || idx.size !== n) problems.push(`results=${res.length}/${idx.size}`);
        // 패자는 마지막 순위여야 한다(내기 규칙: 꼴찌가 진다).
        if (!g.loser || g.loser.rank !== n) problems.push('loser-rank');
        totalNudge += g.world.nudgeCount;
        maxSec = Math.max(maxSec, g.elapsedSec);
        sum += g.elapsedSec;
        if (problems.length) {
          fail++;
          console.log(`FAIL [${id}] n=${n} seed=${seed}: ${problems.join(',')}`);
        }
      } catch (err) {
        // 예외도 실패로 기록하고 다음 판으로 넘어간다.
        fail++;
        console.log(`FAIL [${id}] n=${n} seed=${seed}: 예외 ${err.message}`);
      }
    }
    secsBySize[n] = (sum / SEEDS).toFixed(1);
  }

  const total = SIZES.length * SEEDS;
  const rate = nudgedGames / total;
  const rRate = rescuedGames / total;
  const ok = fail === 0 && rate <= MAX_NUDGE_RATE && rRate <= MAX_NUDGE_RATE && maxSec <= MAX_SEC;
  console.log(
    `[${id}] 판 수 ${total}, 실패 ${fail}, 넛지 난 판 ${nudgedGames}(${(rate * 100).toFixed(2)}%), ` +
      `구출 난 판 ${rescuedGames}(${(rRate * 100).toFixed(2)}%), ` +
      `총 넛지 ${totalNudge}, 최장 ${maxSec.toFixed(1)}초, ` +
      `평균(인원별) ${SIZES.map((n) => `${n}명 ${secsBySize[n]}s`).join(' ')} → ${ok ? '통과' : '실패'}`,
  );
  return ok;
}

let allOk = true;
for (const id of ids) allOk = stressMap(id) && allOk;
console.log(allOk ? '통과' : '실패');
process.exitCode = allOk ? 0 : 1;
