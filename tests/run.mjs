// run.mjs — 설계서 테스트 케이스(T01~T20) 중 자동화 가능한 항목을 Node로 검증한다.
// 실행: node tests/run.mjs   (의존성 없음, Node 18 이상)
// 브라우저 화면 확인이 필요한 항목(T16, T19의 실제 Pages 접속)은 QA 수동 검증 대상이다.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNames, MAX_PLAYERS } from '../js/names.js';
import { mulberry32, normalizeSeed, hashSeed, createRandomSeed } from '../js/rng.js';
import { Game, STATE, rankArrivals } from '../js/game.js';
import { World, TICK_RATE } from '../js/physics.js';
import { createMap } from '../js/map.js';
import { Loop } from '../js/loop.js';
import { getStorageBackend, loadNames, saveNames } from '../js/storage.js';
import { formatEntry } from '../js/logger.js';
import { cameraTarget } from '../js/render.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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
  if (sa !== sb) throw new Error(`${msg || 'not equal'}: ${sa} !== ${sb}`);
}
const players = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const order = (results) => results.map((r) => r.index);

// 테스트 중 logger가 콘솔에 오류를 찍지 않게 조용히 한다.
const origError = console.error;
const origInfo = console.info;
console.error = () => {};
console.info = () => {};

console.log('입력');
test('T01', '2명이면 시작 가능', () => {
  const r = parseNames('철수, 영희');
  assert(r.ok, r.error);
  eq(r.names, ['철수', '영희']);
  assert(new Game({ names: r.names, seed: 1 }).state === STATE.READY);
});

test('T02', '1명, 0명, 빈 이름은 차단 + 안내 문구', () => {
  for (const input of ['철수', '', '   ', ', , ,', '*3', null]) {
    const r = parseNames(input);
    assert(!r.ok, `차단되어야 함: ${JSON.stringify(input)}`);
    assert(r.error.includes('최소'), '안내 문구 필요');
  }
  let threw = false;
  try {
    new Game({ names: ['혼자'], seed: 1 });
  } catch {
    threw = true;
  }
  assert(threw, 'Game도 1명을 거부해야 함');
});

test('T03', '50명 허용 / 51명 차단', () => {
  assert(parseNames(players(50).join(',')).ok, '50명 허용');
  assert(parseNames('a*50').ok, 'a*50 허용');
  const r = parseNames(players(51).join(','));
  assert(!r.ok && r.error.includes(String(MAX_PLAYERS)), '51명 차단');
  assert(!parseNames('a*49, b, c').ok, '반복 포함 51명 차단');
  assert(!parseNames('a*999999999').ok, '큰 반복 수는 즉시 차단');
});

test('T04', '철수*3 → 3개, 이름 구분', () => {
  const r = parseNames('철수*3, 영희');
  eq(r.names, ['철수 #1', '철수 #2', '철수 #3', '영희']);
  eq(parseNames('철수 * 2').names, ['철수 #1', '철수 #2']);
  eq(parseNames('철수, 철수').names, ['철수', '철수 (2)'], '중복 이름 구분');
});

test('T05', '공백·중복 쉼표·특수문자·태그 정리', () => {
  const r = parseNames('  철수   김 ,,, \n\t영희\u0007 , <img src=x onerror=alert(1)>');
  assert(r.ok);
  eq(r.names[0], '철수 김');
  eq(r.names[1], '영희');
  assert(r.names[2].startsWith('<img'), '태그 문자는 글자로 보존(표시는 textContent)');
  eq(Array.from(parseNames('가'.repeat(40) + ',b').names[0]).length, 20, '20자 제한');
  // 화면 코드에 innerHTML 사용이 없어야 이스케이프가 보장된다.
  for (const f of ['ui.js', 'main.js', 'render.js']) {
    // 주석은 빼고 실제 코드만 검사한다.
    const src = readFileSync(join(ROOT, 'js', f), 'utf8').replace(/\/\/.*$/gm, '');
    assert(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src), `${f}에 HTML 삽입 API 사용`);
  }
});

console.log('난수');
test('T06', '같은 시드 두 번 → 같은 순위', () => {
  const a = new Game({ names: players(20), seed: 4242 }).runToEnd();
  const b = new Game({ names: players(20), seed: 4242 }).runToEnd();
  eq(order(a), order(b));
  eq(a.map((r) => r.tick), b.map((r) => r.tick));
  // 시드 문자열 정규화도 결정적이어야 한다.
  eq(normalizeSeed('abc').value, hashSeed('abc'));
  eq(normalizeSeed(' 123456 '), { label: '123456', value: 123456 });
  assert(normalizeSeed('') === null);
  const s = createRandomSeed();
  assert(/^\d{6}$/.test(s.label), '자동 시드는 6자리');
});

test('T07', '다른 시드 → 순위가 달라질 수 있음', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 5; seed++) seen.add(order(new Game({ names: players(8), seed }).runToEnd()).join(','));
  assert(seen.size > 1, '5개 시드 결과가 모두 같음');
  const r1 = mulberry32(1);
  const r2 = mulberry32(2);
  assert(r1() !== r2());
});

console.log('물리');
test('T08', '핀 사이에 낀 구슬 → 1초 뒤 넛지로 탈출', () => {
  // 틈(8)이 구슬 지름(14)보다 좁은 두 핀 위에 걸친 구슬: 넛지가 없으면 영원히 끼어 있다.
  const pins = [
    { x: 192, y: 300, r: 4, e: 0.5 },
    { x: 208, y: 300, r: 4, e: 0.5 },
  ];
  const map = { ...createMap(), circles: pins, segments: [], rotors: [] };
  const run = (nudge) => {
    const w = new World(map, mulberry32(7), { nudge });
    const m = w.addMarble({ id: 0, x: 200, y: 292 });
    for (let i = 0; i < TICK_RATE * 5; i++) w.step();
    return { m, w };
  };
  const stuck = run(false);
  assert(stuck.m.y < 300, '대조군: 넛지 없이는 핀 사이에 남아야 함');
  const freed = run(true);
  assert(freed.w.nudgeCount >= 1, '넛지 발생');
  assert(freed.m.y > 320, `핀 아래로 탈출해야 함(y=${freed.m.y.toFixed(1)})`);
  // 첫 넛지 시점은 1초(120틱) 근처여야 한다.
  const w = new World(map, mulberry32(7));
  w.addMarble({ id: 0, x: 200, y: 292 });
  let firstTick = -1;
  for (let i = 0; i < TICK_RATE * 2 && firstTick < 0; i++) {
    w.step();
    if (w.nudgeCount > 0) firstTick = w.tick;
  }
  assert(firstTick >= TICK_RATE && firstTick <= TICK_RATE + 5, `첫 넛지 틱=${firstTick}`);

  // 핀 하나 정중앙 위에 떨어진 구슬은 '핀 꼭대기 미끄럼'으로 넛지 없이 빠져나가야 한다.
  const one = { ...createMap(), circles: [{ x: 200, y: 300, r: 4, e: 0.5 }], segments: [], rotors: [] };
  const w2 = new World(one, mulberry32(7), { nudge: false });
  const m2 = w2.addMarble({ id: 0, x: 200, y: 289 });
  for (let i = 0; i < TICK_RATE * 2; i++) w2.step();
  assert(m2.y > 320, `핀 꼭대기에서 미끄러져 내려가야 함(y=${m2.y.toFixed(1)})`);
});

test('T09', '여러 시드에서 구슬이 벽/맵 밖으로 이탈하지 않음', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = new Game({ names: players(50), seed });
    g.start();
    while (g.state === STATE.RUNNING) {
      g.step();
      for (const m of g.remaining) {
        const b = m.body;
        assert(b.x >= b.r - 1e-6 && b.x <= g.map.width - b.r + 1e-6, `seed ${seed} x 이탈 ${b.x}`);
        assert(b.y > -300 - 1e-6 && Number.isFinite(b.y), `seed ${seed} y 이상 ${b.y}`);
      }
    }
    assert(g.endReason !== 'timeout', `seed ${seed}가 시간 초과로 끝남`);
  }
});

test('T10', '30fps와 144fps 프레임 → 같은 결과', () => {
  const run = (fps) => {
    const g = new Game({ names: players(12), seed: 99 });
    g.start();
    for (let i = 0; i < 100000 && g.state === STATE.RUNNING; i++) g.advance(1000 / fps);
    return g.results;
  };
  const a = run(30);
  const b = run(144);
  eq(order(a), order(b));
  eq(a.map((r) => r.tick), b.map((r) => r.tick));
  // 불규칙한 프레임(렉)도 같은 결과
  const g = new Game({ names: players(12), seed: 99 });
  g.start();
  const r = mulberry32(5);
  while (g.state === STATE.RUNNING) g.advance(r() * 300);
  eq(order(g.results), order(a));
});

console.log('판정');
test('T11', '같은 틱 동시 도착 → 깊이, 입력 순서', () => {
  eq(rankArrivals([{ index: 0, y: 10 }, { index: 1, y: 12 }]).map((c) => c.index), [1, 0], '깊은 쪽 먼저');
  eq(rankArrivals([{ index: 3, y: 10 }, { index: 1, y: 10 }]).map((c) => c.index), [1, 3], '같으면 입력 순서');
  // 통합: 결승선 바로 위(1틱 이동량 0.027보다 가까이)에 같은 높이로 놓인 3개 구슬
  // → 같은 틱 도착, 입력 순서대로
  const map = { ...createMap(), circles: [], segments: [], rotors: [] };
  const g = new Game({ names: ['a', 'b', 'c', 'd'], seed: 1, map });
  g.marbles.forEach((m, i) => {
    Object.assign(m.body, { x: 60 + i * 80, y: map.finishY - 0.01, vx: 0, vy: 0 });
  });
  g.marbles[3].body.y = 100; // d는 멀리 위
  g.start();
  g.step();
  eq(g.results.map((r) => r.name), ['a', 'b', 'c', 'd']);
  assert(g.results[0].tick === g.results[2].tick, '같은 틱');
});

test('T12', '끝나면 마지막 도착자가 패자', () => {
  for (const n of [2, 7, 50]) {
    const g = new Game({ names: players(n), seed: 3 });
    const res = g.runToEnd();
    assert(g.state === STATE.FINISHED);
    eq(res.length, n, '전원 순위');
    eq(res.map((r) => r.rank), Array.from({ length: n }, (_, i) => i + 1), '순위 연속');
    eq(new Set(res.map((r) => r.index)).size, n, '중복 없음');
    eq(g.loser.index, res[n - 1].index, '패자는 마지막 순위');
    assert(g.loser.rank === n);
  }
});

test('T13', '시간 초과 → 강제 종료 후 순위 확정', () => {
  const g = new Game({ names: players(10), seed: 5, timeoutSec: 1 });
  const res = g.runToEnd();
  eq(g.endReason, 'timeout');
  eq(g.tick, TICK_RATE);
  eq(res.length, 10);
  assert(res.every((r) => r.forced), '모두 강제 순위');
  // 강제 순위는 결승선에 가까운(y 큰) 순서
  const ys = res.map((r) => g.marbles[r.index].body.y);
  for (let i = 1; i < ys.length; i++) assert(ys[i - 1] >= ys[i], '깊이 순 정렬');
});

console.log('흐름');
test('T14', '진행 중 재시작 → 초기화, 루프 중복 없음', () => {
  const g = new Game({ names: players(6), seed: 11 });
  g.start();
  for (let i = 0; i < 2000; i++) g.step();
  g.reset();
  eq(g.state, STATE.READY);
  eq(g.tick, 0);
  eq(g.results.length, 0);
  assert(g.marbles.every((m) => m.body.active && m.body.y < 100), '시작 위치로 복귀');
  // 루프: start를 여러 번 불러도 예약된 프레임은 하나
  const pending = [];
  const loop = new Loop(() => {}, { raf: (cb) => pending.push(cb) && pending.length, caf: () => {}, now: () => 0 });
  assert(loop.start() === true);
  assert(loop.start() === false);
  loop.start();
  eq(pending.length, 1, '프레임 1개만 예약');
  pending.shift()();
  eq(pending.length, 1, '프레임마다 1개씩만 다시 예약');
  loop.stop();
  pending.shift()();
  eq(pending.length, 0, 'stop 후 예약 없음');
  // 프레임 콜백 오류가 루프를 멈추지 않음
  const q = [];
  const bad = new Loop(() => { throw new Error('boom'); }, { raf: (cb) => q.push(cb), caf: () => {}, now: () => 0 });
  bad.start();
  q.shift()();
  eq(q.length, 1, '오류 후에도 계속 예약');
});

test('T15', '같은 시드 재시작 / 새 시드', () => {
  const g = new Game({ names: players(10), seed: 777 });
  const first = order(g.runToEnd());
  g.reset();
  eq(order(g.runToEnd()), first, 'reset 후 같은 결과');
  const again = new Game({ names: players(10), seed: 777 });
  eq(order(again.runToEnd()), first, '새 객체 같은 시드');
  const other = new Game({ names: players(10), seed: 778 }).runToEnd();
  eq(other.length, 10, '새 시드도 정상 종료');
});

console.log('UI/오류');
test('T16', '모바일 CSS: 가로 넘침 방지 규칙 존재(실기기 확인은 QA)', () => {
  const css = readFileSync(join(ROOT, 'css', 'style.css'), 'utf8');
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert(html.includes('name="viewport"'), 'viewport 메타');
  assert(/overflow-x:\s*hidden/.test(css), 'overflow-x hidden');
  assert(/box-sizing:\s*border-box/.test(css), 'border-box');
  assert(/min-height:\s*44px/.test(css), '터치 버튼 44px');
  assert(/minmax\(0,\s*1fr\)/.test(css), '그리드 최소 폭 0');
});

test('T17', '이름 저장 후 새로고침 시 복원', () => {
  const mem = new Map();
  const fake = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const backend = getStorageBackend({ localStorage: fake });
  assert(backend === fake);
  assert(saveNames(backend, '철수, 영희*2'));
  eq(loadNames(getStorageBackend({ localStorage: fake })), '철수, 영희*2');
});

test('T18', '저장소 불가·Canvas 미지원에도 죽지 않음', () => {
  const throwing = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('QuotaExceeded'); },
    removeItem() {},
  };
  eq(getStorageBackend({ localStorage: throwing }), null);
  eq(getStorageBackend({}), null);
  const blocked = {};
  Object.defineProperty(blocked, 'localStorage', { get() { throw new Error('SecurityError'); } });
  eq(getStorageBackend(blocked), null);
  eq(loadNames(null), '');
  eq(saveNames(null, 'x'), false);
  eq(loadNames(throwing), '');
  eq(saveNames(throwing, 'x'), false);
  // main.js는 Renderer 생성 실패를 잡아 안내 문구를 띄운다.
  const main = readFileSync(join(ROOT, 'js', 'main.js'), 'utf8');
  assert(/try\s*{\s*renderer = new Renderer/.test(main), 'Renderer 생성 try-catch');
  assert(main.includes('Canvas를 지원하지 않아'), 'Canvas 미지원 안내');
  // 로그 형식은 doc/error.log와 같음
  const line = formatEntry('ERROR', 'test', 'x', new Date(2026, 0, 2, 3, 4, 5));
  eq(line, '2026-01-02 03:04:05 ERROR [test] x');
  // 카메라 계산은 게임이 없어도 동작
  assert(Number.isFinite(cameraTarget(createMap(), null, 500)));
});

console.log('배포/보안');
test('T19', '모듈은 상대 경로로만 로드(실제 Pages 접속은 QA)', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert(/src="\.\/js\/main\.js"/.test(html) && /href="\.\/css\/style\.css"/.test(html), 'index.html 상대 경로');
  // js/ 아래 하위 폴더(js/maps/)까지 모두 검사한다. 상대 경로(./, ../)만 허용.
  const walkJs = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        walkJs(p);
        continue;
      }
      const src = readFileSync(p, 'utf8');
      for (const m of src.matchAll(/from\s+'([^']+)'/g)) {
        assert(/^\.\.?\//.test(m[1]) && m[1].endsWith('.js'), `${f}: ${m[1]}`);
      }
    }
  };
  walkJs(join(ROOT, 'js'));
  assert(statSync(join(ROOT, '.nojekyll')).isFile(), '.nojekyll 존재');
});

test('T20', '저장소 파일에 비밀 값 없음', () => {
  const patterns = [
    /sk-[A-Za-z0-9_-]{20,}/, // OpenAI/Anthropic 형식
    /gh[pousr]_[A-Za-z0-9]{20,}/, // GitHub 토큰
    /AKIA[0-9A-Z]{16}/, // AWS
    /AIza[0-9A-Za-z_-]{30,}/, // Google
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}['"]/i,
  ];
  const skip = new Set(['.git', 'node_modules']);
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        assert(!/^\.env/.test(name), `.env 파일 존재: ${p}`);
        if (p.endsWith('run.mjs')) continue; // 이 파일은 패턴 자체를 담고 있음
        const txt = readFileSync(p, 'utf8');
        for (const re of patterns) assert(!re.test(txt), `${p}: ${re}`);
      }
    }
  };
  walk(ROOT);
});

console.error = origError;
console.info = origInfo;
console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
if (failures.length) process.exit(1);
