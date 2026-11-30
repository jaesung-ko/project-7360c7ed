// maps.mjs — 맵 추가 테스트 케이스(M01~M11) 자동 검증. 기획서 doc/t-ed25a84a-01-planner.md 4절 기준.
// 실행: node tests/maps.mjs   (대량 검증 M03~M05는 node tests/stress.mjs 300 로 따로 돌린다)
// 여기서는 M03~M05를 시드 10개로 가볍게 확인한다.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../js/game.js';
import { listMaps, getMap, hasMap, resolveMapId, validateMap, DEFAULT_MAP_ID } from '../js/maps/index.js';
import { getLogText } from '../js/logger.js';
import { getStorageBackend, loadMapId, saveMapId } from '../js/storage.js';
import { collectClassic } from './make-baseline.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 선택 상자 순서: 기본 → 신규 3종(미로, 랜덤 장애물, 웜홀) → 기존 4종 (task 5778c854에서 8종으로 확장)
const IDS = ['classic', 'maze', 'chaos', 'portal', 'simple', 'zigzag', 'layers', 'dense'];

// ---------------------------------------------------------------- 작은 테스트 도구
let passed = 0;
const failures = [];
function test(id, title, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS ${id} ${title}`);
  } catch (err) {
    failures.push({ id, title, err });
    console.log(`  FAIL ${id} ${title}\n       → ${err.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg || 'not equal'}: ${sa.slice(0, 200)} !== ${sb.slice(0, 200)}`);
}
const players = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const play = (id, n, seed) => {
  // 시드 맵(chaos)은 게임 시드로 배치를 만든다(main.js와 같은 방식).
  const g = new Game({ names: players(n), seed, map: getMap(id, { seed }).map });
  g.runToEnd();
  return g;
};

// 테스트 중 logger 출력은 숨긴다.
const origError = console.error;
const origInfo = console.info;
console.error = () => {};
console.info = () => {};

test('M01', '맵 검증: 좌표 범위·틈·결승선 위반 0건(8개 맵)', () => {
  for (const id of IDS) {
    const v = validateMap(getMap(id).map);
    assert(v.ok, `${id}: ${v.errors.slice(0, 3).join('; ')}`);
  }
  // 검증기가 실제로 위반을 잡는지(대조군): 틈 10인 두 핀, 결승선 아래 장애물, 범위 밖 회전 막대
  const base = getMap('simple').map;
  const bad1 = { ...base, circles: [...base.circles, { x: 200, y: 600, r: 4 }, { x: 218, y: 600, r: 4 }] };
  assert(!validateMap(bad1).ok, '좁은 틈을 못 잡음');
  const bad2 = { ...base, circles: [{ x: 200, y: base.finishY + 5, r: 4 }] };
  assert(!validateMap(bad2).ok, '결승선 아래 장애물을 못 잡음');
  const bad3 = { ...base, rotors: [{ cx: 10, cy: 600, half: 40, t: 4 }] };
  assert(!validateMap(bad3).ok, '벽에 닿는 회전 막대를 못 잡음');
  assert(!validateMap(null).ok, 'null 맵');
});

test('M02', '레지스트리: 8개 id 로드, 알 수 없는 id는 classic + 오류 기록', () => {
  eq(listMaps().map((m) => m.id), IDS);
  for (const m of listMaps()) assert(m.name && m.desc, `${m.id} 이름/설명`);
  for (const id of IDS) {
    const r = getMap(id);
    eq(r.id, id);
    assert(!r.fallback, `${id} fallback`);
    assert(r.map.width === 400 && r.map.finishY < r.map.height, `${id} 크기`);
  }
  const r = getMap('nope');
  eq(r.id, DEFAULT_MAP_ID);
  assert(r.fallback, 'fallback 표시');
  assert(getLogText().includes('map.unknown'), '오류 로그 기록');
});

test('M03~M05', '완주·소요 시간·끼임(인원 6종 × 시드 10, 가벼운 판)', () => {
  for (const id of IDS) {
    for (const n of [2, 3, 5, 10, 20, 50]) {
      for (let seed = 1; seed <= 10; seed++) {
        const g = play(id, n, seed);
        assert(g.endReason !== 'timeout', `${id} n=${n} seed=${seed} timeout`);
        assert(g.elapsedSec <= 26, `${id} n=${n} seed=${seed} ${g.elapsedSec}s`);
        // 넛지는 classic만 허용. 신규 맵의 구출(rescue)은 비율 기준이라 N06(newmaps.mjs)에서 따로 본다.
        assert(g.world.nudgeCount === 0 || id === 'classic', `${id} n=${n} seed=${seed} 넛지`);
      }
    }
  }
});

test('M06', '순위 완전성: 인원=순위 수, 중복 없음, 패자=마지막', () => {
  for (const id of IDS) {
    for (const n of [2, 7, 50]) {
      const g = play(id, n, 3);
      const res = g.results;
      eq(res.length, n, `${id} 순위 수`);
      eq(res.map((r) => r.rank), Array.from({ length: n }, (_, i) => i + 1), `${id} 순위 연속`);
      eq(new Set(res.map((r) => r.index)).size, n, `${id} 중복`);
      eq(g.loser.index, res[n - 1].index, `${id} 패자`);
    }
  }
});

test('M07', '결정성: 같은 시드·같은 맵 두 번 → 같은 순위와 틱', () => {
  for (const id of IDS) {
    const a = play(id, 20, 4242).results;
    const b = play(id, 20, 4242).results;
    eq(a.map((r) => [r.index, r.tick]), b.map((r) => [r.index, r.tick]), id);
  }
});

test('M08', '맵 간 독립: A를 돌린 뒤 B 결과 = B만 돌린 결과', () => {
  const only = IDS.map((id) => play(id, 12, 77).results.map((r) => r.index));
  // 역순으로 섞어 돌려도 같아야 한다.
  for (const [i, id] of [...IDS.entries()].reverse()) {
    play(IDS[(i + 1) % IDS.length], 12, 5);
    eq(play(id, 12, 77).results.map((r) => r.index), only[i], id);
  }
  // 같은 시드라도 맵이 다르면 결과가 달라질 수 있다(시드는 맵과 독립)
  assert(new Set(only.map((o) => o.join(','))).size > 1, '모든 맵 결과가 같음');
});

test('M09', '기존 맵 회귀: classic 결과가 변경 전 기준값과 같음', () => {
  const base = JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'classic-baseline.json'), 'utf8'));
  eq(collectClassic((cfg) => new Game({ ...cfg, map: getMap('classic').map })), base, '레지스트리 classic');
  eq(collectClassic((cfg) => new Game(cfg)), base, 'Game 기본 맵');
});

test('M10', '변별력: 시작 위치와 순위 상관 낮음, 1등 쏠림 없음', () => {
  for (const id of IDS) {
    const SEEDS = 120;
    const N = 6;
    let rhoSum = 0;
    const winSlot = new Array(N).fill(0);
    for (let seed = 1; seed <= SEEDS; seed++) {
      const g = new Game({ names: players(N), seed, map: getMap(id, { seed }).map });
      // 시작 x 순서(왼쪽부터 0..N-1)
      const slotOf = new Map(
        g.marbles.map((m) => [m.index, m.body.x]).sort((a, b) => a[1] - b[1]).map(([idx], s) => [idx, s]),
      );
      g.runToEnd();
      // 스피어만 순위 상관: 시작 슬롯 vs 최종 순위
      let d2 = 0;
      for (const r of g.results) d2 += (slotOf.get(r.index) - (r.rank - 1)) ** 2;
      rhoSum += 1 - (6 * d2) / (N * (N * N - 1));
      winSlot[slotOf.get(g.results[0].index)]++;
    }
    const rho = rhoSum / SEEDS;
    const maxShare = Math.max(...winSlot) / SEEDS;
    assert(Math.abs(rho) < 0.3, `${id} 평균 상관 ${rho.toFixed(2)}`);
    assert(maxShare < 0.4, `${id} 1등 슬롯 쏠림 ${(maxShare * 100).toFixed(0)}% ${winSlot}`);
  }
});

test('M11', 'UI 경계값: 빈/알 수 없는 값·저장소 차단 → classic, 진행 중 잠금, 다시하기는 직전 맵', () => {
  for (const raw of ['', null, undefined, 'xx', '__proto__', 'constructor', 42, ' simple']) {
    eq(resolveMapId(raw), 'classic', `resolve ${String(raw)}`);
  }
  eq(resolveMapId('dense'), 'dense');
  assert(!hasMap('toString'));
  // 저장소 왕복과 차단
  const mem = new Map();
  const fake = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const s = getStorageBackend({ localStorage: fake });
  assert(saveMapId(s, 'zigzag'));
  eq(resolveMapId(loadMapId(s)), 'zigzag');
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  eq(resolveMapId(loadMapId(throwing)), 'classic');
  eq(saveMapId(throwing, 'dense'), false);
  eq(resolveMapId(loadMapId(null)), 'classic');
  // main.js 흐름(정적 확인): 시작 시 잠금, 끝나면 해제, 다시하기는 lastConfig.mapId
  const main = readFileSync(join(ROOT, 'js', 'main.js'), 'utf8');
  assert(main.includes('launch(lastConfig.names, lastConfig.seed, lastConfig.mapId)'), '다시하기 직전 맵');
  assert(main.includes('ui.setMapLocked(true)') && main.includes('ui.setMapLocked(false)'), '잠금/해제');
  assert(main.includes('resolveMapId(loadMapId(storage))'), '저장값 복원 시 검증');
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert(html.includes('id="map"'), '맵 선택 상자');
});

console.error = origError;
console.info = origInfo;
console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
if (failures.length) process.exit(1);
