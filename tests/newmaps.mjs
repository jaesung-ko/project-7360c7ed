// newmaps.mjs — 신규 맵 3종(미로 maze, 랜덤 장애물 chaos, 웜홀 portal) 테스트 케이스 N03~N17 자동 검증
// 기준: doc/t-5778c854-01-planner.md 5절. N01·N02(선택·잠금)는 tests/ui-flow.mjs U01~U03·U10에서,
//       N05·N06 대량(시드 300/1000)은 tests/stress.mjs에서, N18(브라우저·모바일)은 수동으로 확인한다.
// 실행: node tests/newmaps.mjs        (가벼운 판: 수십 초)
//       node tests/newmaps.mjs full   (N04 chaos 500시드, N11 1000시드 등 큰 판)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { Game } from '../js/game.js';
import { World } from '../js/physics.js';
import { mulberry32 } from '../js/rng.js';
import { getMap, validateMap, loadModuleForTest, DEFAULT_MAP_ID, MAX_REGEN_ATTEMPTS } from '../js/maps/index.js';
import { checkStrict, checkGeometry, findPockets, distSegSeg } from '../js/maps/checks.js';
import { MIN_COUNT } from '../js/maps/chaos.js';
import { LAYOUT } from '../js/maps/maze.js';
import { MAX_EXIT_VY } from '../js/mechanics/portals.js';
import { getLogText } from '../js/logger.js';
import { LEGACY_IDS, collectMap } from './make-maps-baseline.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FULL = process.argv[2] === 'full';
const NEW_IDS = ['maze', 'chaos', 'portal'];
const SIZES = [2, 3, 5, 10, 20, 50];

// ---------------------------------------------------------------- 작은 테스트 도구
let passed = 0;
const failures = [];
function test(id, title, fn) {
  const t0 = performance.now();
  try {
    const note = fn();
    passed++;
    console.log(`  PASS ${id} ${title}${note ? ` — ${note}` : ''} (${((performance.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (err) {
    failures.push(id);
    console.log(`  FAIL ${id} ${title}\n       → ${err.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
const players = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const mapOf = (id, seed) => getMap(id, { seed }).map;
const play = (id, n, seed) => {
  const g = new Game({ names: players(n), seed, map: mapOf(id, seed) });
  g.runToEnd();
  return g;
};

// 테스트 중 logger 출력은 숨긴다.
const origError = console.error;
const origInfo = console.info;
console.error = () => {};
console.info = () => {};

test('N03', '기하: 신규 맵 위반 0, 일부러 만든 V자·틈 20·완만한 경사는 검출', () => {
  for (const id of ['maze', 'portal']) {
    const r = checkStrict(mapOf(id));
    assert(r.ok, `${id}: ${r.errors.slice(0, 3).join('; ')}`);
  }
  for (let seed = 1; seed <= 50; seed++) {
    const r = checkStrict(mapOf('chaos', seed));
    assert(r.ok, `chaos seed=${seed}: ${r.errors.slice(0, 3).join('; ')}`);
  }
  // 대조군 1: V자(두 경사판 아래 끝이 맞닿음) → 주머니
  const base = mapOf('maze');
  const vee = { ...base, segments: [...base.segments, { x1: 150, y1: 1700, x2: 200, y2: 1740, t: 3 }, { x1: 250, y1: 1700, x2: 200, y2: 1740, t: 3 }] };
  assert(findPockets(vee).pockets > 0, 'V자 주머니를 못 잡음');
  // 대조군 2: 틈 20인 핀 두 개
  const narrow = { ...base, circles: [...base.circles, { x: 300, y: 1730, r: 4 }, { x: 328, y: 1730, r: 4 }] };
  assert(checkGeometry(narrow).some((e) => e.includes('틈 20.0')), '틈 20을 못 잡음');
  // 대조군 3: 선분-선분 틈 20, 완만한 경사(0.3)
  // 평행한 두 경사판(가로 26 떨어짐 → 수직 거리 18.4 - 두께 6 = 틈 12.4)
  const n = base.segments.length;
  const segGap = { ...base, segments: [...base.segments, { x1: 40, y1: 1690, x2: 80, y2: 1730, t: 3 }, { x1: 66, y1: 1690, x2: 106, y2: 1730, t: 3 }] };
  assert(checkGeometry(segGap).some((e) => e.startsWith(`segment${n}-segment${n + 1} 틈 12.4`)), '선분 틈을 못 잡음');
  const flat = { ...base, segments: [...base.segments, { x1: 100, y1: 1700, x2: 200, y2: 1730, t: 3 }] };
  assert(checkGeometry(flat).some((e) => e.includes('경사 완만')), '완만한 경사를 못 잡음');
});

test('N04', `갇힘(정적): 주머니 칸 0 (chaos 시드 ${FULL ? 500 : 100}개)`, () => {
  for (const id of ['maze', 'portal']) eqPockets(id, mapOf(id));
  for (let seed = 1; seed <= (FULL ? 500 : 100); seed++) eqPockets(`chaos seed=${seed}`, mapOf('chaos', seed));
  function eqPockets(label, map) {
    const p = findPockets(map);
    assert(p.pockets === 0, `${label}: 주머니 ${p.pockets}칸 ${JSON.stringify(p.sample)}`);
  }
});

test('N05·N08·N09', `완주·제한 시간·순위: 인원 6종 × 시드 ${FULL ? 50 : 15}`, () => {
  let maxSec = 0;
  for (const id of NEW_IDS) {
    for (const n of SIZES) {
      for (let seed = 1; seed <= (FULL ? 50 : 15); seed++) {
        const g = play(id, n, seed);
        const res = g.results;
        assert(g.endReason !== 'timeout', `${id} n=${n} seed=${seed} 시간 초과`);
        assert(g.elapsedSec <= 26, `${id} n=${n} seed=${seed} ${g.elapsedSec.toFixed(1)}초`);
        assert(res.length === n && new Set(res.map((r) => r.index)).size === n, `${id} n=${n} seed=${seed} 순위 누락/중복`);
        assert(res.every((r, i) => r.rank === i + 1), `${id} 순위 번호`);
        assert(g.loser && g.loser.index === res[n - 1].index, `${id} 패자 ≠ 꼴찌`);
        maxSec = Math.max(maxSec, g.elapsedSec);
      }
    }
  }
  return `최장 ${maxSec.toFixed(1)}초`;
});

test('N06', '갇힘(동적): 넛지 난 판·구출 난 판 각각 ≤1% (인원 6종 × 시드 20)', () => {
  const out = [];
  for (const id of NEW_IDS) {
    let nudged = 0;
    let rescued = 0;
    let total = 0;
    for (const n of SIZES) {
      for (let seed = 101; seed <= 120; seed++) {
        const g = play(id, n, seed);
        total++;
        if (g.world.nudgeCount) nudged++;
        if (g.world.rescueCount) rescued++;
      }
    }
    assert(nudged / total <= 0.01, `${id} 넛지 ${nudged}/${total}`);
    assert(rescued / total <= 0.01, `${id} 구출 ${rescued}/${total}`);
    out.push(`${id} 넛지 ${nudged}·구출 ${rescued}/${total}`);
  }
  return out.join(', ');
});

test('N07', '벽 뚫림: 좌표 유한·범위 안, 선분 관통 0(포털 이동 제외)', () => {
  for (const id of NEW_IDS) {
    for (let seed = 1; seed <= 4; seed++) {
      const g = new Game({ names: players(20), seed, map: mapOf(id, seed) });
      // 바깥 벽은 경계 장치가 따로 막으므로 안쪽 선분만 본다.
      const segs = g.map.segments.filter((s) => !(s.x1 === s.x2 && (s.x1 === 0 || s.x1 === g.map.width) && s.y1 < 0));
      g.start();
      while (g.state === 'RUNNING') {
        const prev = g.world.marbles.map((m) => ({ x: m.x, y: m.y, t: m.teleports, a: m.active }));
        g.step();
        g.world.marbles.forEach((m, i) => {
          if (!prev[i].a) return;
          assert(Number.isFinite(m.x) && Number.isFinite(m.y), `${id} 좌표 NaN`);
          assert(m.x >= 0 && m.x <= g.map.width && m.y >= -300 && m.y <= g.map.height + 50, `${id} 범위 밖 (${m.x},${m.y})`);
          if (m.teleports !== prev[i].t) return; // 포털 이동은 관통이 아니다
          const move = { x1: prev[i].x, y1: prev[i].y, x2: m.x, y2: m.y };
          for (const s of segs) {
            assert(distSegSeg(move, s) > 0, `${id} seed=${seed} 선분 관통 (${move.x1.toFixed(0)},${move.y1.toFixed(0)})→(${m.x.toFixed(0)},${m.y.toFixed(0)})`);
          }
        });
      }
    }
  }
});

test('N10', '재시작: 같은 맵·시드·이름이면 순위·틱 동일, 다른 맵을 돌린 뒤에도 동일', () => {
  for (const id of NEW_IDS) {
    const a = play(id, 20, 4242).results.map((r) => [r.index, r.tick]);
    play(NEW_IDS[(NEW_IDS.indexOf(id) + 1) % 3], 12, 9); // 다른 맵을 끼워 돌림
    const b = play(id, 20, 4242).results.map((r) => [r.index, r.tick]);
    assert(JSON.stringify(a) === JSON.stringify(b), `${id} 결과 다름`);
    // reset()으로 같은 판 다시
    const g = new Game({ names: players(20), seed: 4242, map: mapOf(id, 4242) });
    g.runToEnd();
    const first = g.results.map((r) => r.index).join();
    g.reset();
    g.runToEnd();
    assert(first === g.results.map((r) => r.index).join(), `${id} reset 후 다름`);
  }
});

test('N11', `랜덤: 같은 시드 같은 배치, 100시드 중 99종 이상, ≥${MIN_COUNT}개, ${FULL ? 1000 : 300}시드 대체 0`, () => {
  const sig = (m) => JSON.stringify([m.circles, m.segments, m.rotors]);
  assert(sig(mapOf('chaos', 777)) === sig(mapOf('chaos', 777)), '같은 시드 다른 배치');
  const kinds = new Set();
  for (let seed = 1; seed <= 100; seed++) kinds.add(sig(mapOf('chaos', seed)));
  assert(kinds.size >= 99, `서로 다른 배치 ${kinds.size}종`);
  let minCount = Infinity;
  let regen = 0;
  for (let seed = 0; seed < (FULL ? 1000 : 300); seed++) {
    const before = getLogText().split('map.regen').length;
    const r = getMap('chaos', { seed: seed * 7919 });
    assert(!r.fallback && r.id === 'chaos', `seed=${seed * 7919} classic으로 대체됨`);
    regen += getLogText().split('map.regen').length - before;
    minCount = Math.min(minCount, r.map.obstacleCount);
    assert(r.map.obstacleCount >= MIN_COUNT, `seed=${seed * 7919} 장애물 ${r.map.obstacleCount}개`);
  }
  return `최소 ${minCount}개, 재생성 ${regen}회`;
});

test('N12', '생성 실패: classic 복구 + 오류 기록(알 수 없는 id, 예외, 검사 실패, 시드 맵 재시도 소진)', () => {
  const unknown = getMap('no-such-map');
  assert(unknown.fallback && unknown.id === DEFAULT_MAP_ID, '알 수 없는 id');
  assert(getLogText().includes('map.unknown'), '알 수 없는 id 기록');
  const throwing = { meta: { id: 'boom', name: 'x', desc: 'x' }, create() { throw new Error('테스트용 생성 예외'); } };
  const r1 = loadModuleForTest(throwing);
  assert(r1.fallback && r1.id === DEFAULT_MAP_ID, '예외 → classic');
  assert(getLogText().includes('테스트용 생성 예외'), '예외 기록');
  // 검사 실패: 결승선 아래 장애물
  const bad = { meta: { id: 'bad', name: 'x', desc: 'x', strict: true }, create: () => ({ ...mapOf('maze'), circles: [{ x: 200, y: 1990, r: 4 }] }) };
  const r2 = loadModuleForTest(bad);
  assert(r2.fallback && r2.id === DEFAULT_MAP_ID, '검사 실패 → classic');
  // 시드 맵이 매번 주머니를 만들면 MAX_REGEN_ATTEMPTS번 재시도 후 classic
  let calls = 0;
  const pocketMap = () => {
    const m = mapOf('maze');
    return { ...m, segments: [...m.segments, { x1: 150, y1: 1700, x2: 200, y2: 1740, t: 3 }, { x1: 250, y1: 1700, x2: 200, y2: 1740, t: 3 }] };
  };
  const seeded = { meta: { id: 'seedbad', name: 'x', desc: 'x', strict: true, seeded: true }, create: () => (calls++, pocketMap()) };
  const r3 = loadModuleForTest(seeded, { seed: 5 });
  assert(r3.fallback && r3.id === DEFAULT_MAP_ID, '재시도 소진 → classic');
  assert(calls === MAX_REGEN_ATTEMPTS + 1, `시도 횟수 ${calls}`);
  assert(getLogText().includes('맵 생성 실패(seedbad seed=5)'), '재시도 소진 기록');
  // 복구된 classic으로 실제 게임이 끝까지 돈다
  const g = new Game({ names: players(5), seed: 1, map: r3.map });
  g.runToEnd();
  assert(g.results.length === 5, 'classic 복구 후 게임');
});

test('N13', '포털: 한 번만 이동, 출구 위치·속도 정확, 사용 구슬 20~60%', () => {
  const map = mapOf('portal');
  const p = map.portals[0];
  const noPortal = { ...map, portals: [] };
  for (const [vx, vy, expVy] of [[50, 600, MAX_EXIT_VY], [-40, -300, 0], [30, 80, null]]) {
    const w = new World(map, mulberry32(1));
    const ref = new World(noPortal, mulberry32(1));
    const m = w.addMarble({ id: 0, x: p.x, y: p.y, vx, vy });
    const mr = ref.addMarble({ id: 0, x: p.x, y: p.y, vx, vy });
    w.step();
    ref.step();
    assert(m.x === p.tx && m.y === p.ty, `출구 위치 (${m.x},${m.y})`);
    assert(m.vx === mr.vx, `vx 유지 ${m.vx} ≠ ${mr.vx}`);
    const want = expVy ?? Math.min(Math.max(mr.vy, 0), MAX_EXIT_VY);
    assert(m.vy === want, `vy ${m.vy} ≠ ${want}`);
    assert(m.vy >= 0 && m.vy <= MAX_EXIT_VY, 'vy 범위');
    // 같은 입구에 다시 넣어도 이동하지 않는다
    m.x = p.x;
    m.y = p.y;
    w.step();
    assert(m.teleports === 1 && Math.abs(m.y - p.y) < 10, '같은 포털 두 번 이동');
  }
  // 사용 비율(50명 × 20시드)과 포털별 사용 횟수
  let used = 0;
  let total = 0;
  const perPortal = new Array(map.portals.length).fill(0);
  for (let seed = 1; seed <= 20; seed++) {
    const g = play('portal', 50, seed);
    for (const m of g.world.marbles) {
      total++;
      if (m.teleports > 0) used++;
      map.portals.forEach((_, i) => {
        if (m.portalMask & (1 << i)) perPortal[i]++;
      });
      assert(m.teleports <= map.portals.length, '포털 수보다 많이 이동');
    }
  }
  const share = used / total;
  assert(share >= 0.2 && share <= 0.6, `사용 구슬 ${(share * 100).toFixed(0)}%`);
  assert(perPortal.every((c) => c > 0), `쓰이지 않는 포털 ${perPortal}`);
  return `사용 구슬 ${(share * 100).toFixed(0)}%, 포털별 ${perPortal.join('/')}`;
});

test('N14', '성능: 50명 평균 틱 ≤2ms, chaos 생성(검사 포함) 평균 ≤50ms', () => {
  const out = [];
  for (const id of NEW_IDS) {
    let ms = 0;
    let ticks = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const g = new Game({ names: players(50), seed, map: mapOf(id, seed) });
      const t0 = performance.now();
      g.runToEnd();
      ms += performance.now() - t0;
      ticks += g.tick;
    }
    const per = ms / ticks;
    assert(per <= 2, `${id} 틱당 ${per.toFixed(3)}ms`);
    out.push(`${id} ${per.toFixed(3)}ms/틱`);
  }
  const t0 = performance.now();
  for (let seed = 1; seed <= 40; seed++) getMap('chaos', { seed: seed + 5000 });
  const gen = (performance.now() - t0) / 40;
  assert(gen <= 50, `chaos 생성 ${gen.toFixed(1)}ms`);
  out.push(`chaos 생성 ${gen.toFixed(1)}ms`);
  return out.join(', ');
});

test('N15', '회귀: 기존 4종 순위·틱·넛지가 변경 전 기준값과 동일', () => {
  const base = JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'maps-baseline.json'), 'utf8'));
  for (const id of LEGACY_IDS) {
    assert(JSON.stringify(collectMap(id)) === JSON.stringify(base[id]), `${id} 결과가 바뀜`);
    assert(validateMap(mapOf(id)).ok, `${id} 검증`);
    assert(!mapOf(id).antiStuck && !mapOf(id).portals, `${id}에 신규 장치가 켜짐`);
  }
});

test('N17', '미로 다양성: 50명 × 20시드 경로 8종 이상, 창 있는 분기 한쪽 쏠림 <90%', () => {
  const { ROW0, ROW_H, ROWS, EDGES, TILES, WINDOWS } = LAYOUT;
  const colOf = (x) => (x < EDGES[1] ? 0 : x < EDGES[2] ? 1 : 2);
  const paths = new Set();
  // 줄 i에서 칸 c에 있던 구슬이 줄 i+1에서 어느 칸으로 갔는지 센다: trans[i][c][c2]
  const trans = Array.from({ length: ROWS - 1 }, () => [0, 1, 2].map(() => [0, 0, 0]));
  for (let seed = 1; seed <= 20; seed++) {
    const g = new Game({ names: players(50), seed, map: mapOf('maze') });
    const cols = g.world.marbles.map(() => []);
    g.start();
    while (g.state === 'RUNNING') {
      g.step();
      g.world.marbles.forEach((m, k) => {
        const row = cols[k].length;
        // 줄 위쪽 + 30(경사판 시작 전) 높이를 지날 때의 칸을 기록한다.
        if (row < ROWS && m.y >= ROW0 + row * ROW_H + 30) cols[k].push(colOf(m.x));
      });
    }
    for (const c of cols) {
      if (c.length < ROWS) continue; // 조기 종료로 덜 내려온 마지막 구슬
      paths.add(c.join(''));
      for (let i = 0; i < ROWS - 1; i++) trans[i][c[i]][c[i + 1]]++;
    }
  }
  assert(paths.size >= 8, `경로 ${paths.size}종`);
  // 설계한 분기: 경사판이 창 쪽을 향하는 (줄, 칸). 'R'은 오른쪽 벽, 'L'은 왼쪽 벽의 창을 향한다.
  // 이런 분기에서 가장 흔한 도착 칸 비율이 90% 미만이어야 한다(한쪽으로만 가면 갈림길이 아님).
  const branches = [];
  trans.forEach((row, i) =>
    row.forEach((to, c) => {
      const tile = TILES[i][c];
      const wallX = tile === 'R' ? EDGES[c + 1] : tile === 'L' ? EDGES[c] : null;
      if (wallX === null || !WINDOWS[i].includes(wallX)) return;
      const sum = to[0] + to[1] + to[2];
      assert(sum >= 30, `줄${i}칸${c} 표본 ${sum}`);
      branches.push({ i, c, share: Math.max(...to) / sum, sum });
    }),
  );
  assert(branches.length >= 3, `분기 ${branches.length}곳`);
  const skewed = branches.filter((b) => b.share >= 0.9);
  assert(skewed.length === 0, `쏠린 분기 ${skewed.map((b) => `줄${b.i}칸${b.c} ${(b.share * 100).toFixed(0)}%`).join(', ')}`);
  return `경로 ${paths.size}종, 분기 ${branches.length}곳(최대 쏠림 ${(Math.max(...branches.map((b) => b.share)) * 100).toFixed(0)}%)`;
});

console.error = origError;
console.info = origInfo;
console.log(`\n결과: ${passed} 통과, ${failures.length} 실패${failures.length ? ` (${failures.join(', ')})` : ''}`);
process.exitCode = failures.length ? 1 : 0;
