// ui-flow.mjs — 맵 전환·재시작 흐름 검증(Q03~Q05). js/main.js를 가짜 화면(DOM) 위에서 실제로 실행한다.
// 실행: node tests/ui-flow.mjs
// 한계: 실제 브라우저가 아니므로 화면 그리기, 레이아웃, 잠긴 요소의 클릭 차단은 확인하지 못한다.

// ---------------------------------------------------------------- 가짜 화면
class FakeEl {
  constructor(tag = 'div') {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.dataset = {};
    this.style = {};
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this._text = '';
    this.classes = new Set();
    this.classList = { add: (c) => this.classes.add(c) };
  }
  set textContent(v) {
    this._text = String(v);
    this.children = [];
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners[type] ?? []) fn({});
  }
  append(...c) {
    this.children.push(...c);
  }
  replaceChildren(...c) {
    this._text = '';
    this.children = c;
  }
  getContext() {
    // 그리기 호출은 모두 무시한다.
    return new Proxy({}, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => ((t[k] = v), true) });
  }
  getBoundingClientRect() {
    return { width: 400, height: 700 };
  }
}

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

let now = 0;
let frame = null; // 다음 프레임 콜백
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
globalThis.requestAnimationFrame = (cb) => ((frame = cb), 1);
globalThis.cancelAnimationFrame = () => {};

console.info = () => {};
const origError = console.error;
console.error = () => {};

/** 새 화면을 만들고 main.js를 다시 부팅한다(새로고침에 해당). */
let bootNo = 0;
async function boot() {
  const els = new Map();
  const get = (id) => {
    if (!els.has(id)) els.set(id, new FakeEl(id));
    return els.get(id);
  };
  globalThis.document = { getElementById: get, createElement: (t) => new FakeEl(t) };
  globalThis.window = { addEventListener: () => {} };
  frame = null;
  await import(`../js/main.js?boot=${++bootNo}`);
  if (!frame) throw new Error(`부팅 실패: ${get('message').textContent}`);
  return get;
}

/** 프레임 n개를 진행한다. */
function frames(n, ms = 16) {
  for (let i = 0; i < n; i++) {
    now += ms;
    const cb = frame;
    frame = null;
    cb();
  }
}
/** 게임이 끝날 때까지 진행한다. */
function finish($, ms = 100) {
  for (let i = 0; i < 4000; i++) {
    frames(1, ms);
    if ($('status').textContent.startsWith('종료')) return;
  }
  throw new Error(`종료되지 않음: ${$('status').textContent}`);
}
const ranks = ($) => $('rankList').children.map((li) => li.children.map((c) => c.textContent).join('|'));
const pick = ($, id) => {
  $('map').value = id;
  $('map').fire('change');
};
const click = ($, id) => $(id).fire('click');

// ---------------------------------------------------------------- 테스트
let passed = 0;
const failures = [];
async function test(id, title, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS ${id} ${title}`);
  } catch (err) {
    failures.push(id);
    console.log(`  FAIL ${id} ${title}\n       → ${err.message}`);
  }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg}: 실제 ${sa?.slice(0, 150)} / 기대 ${sb?.slice(0, 150)}`);
}

// task 5778c854: 신규 3종(미로, 랜덤 장애물, 웜홀)을 classic 다음에 추가해 8종
const IDS = ['classic', 'maze', 'chaos', 'portal', 'simple', 'zigzag', 'layers', 'dense'];
const NAMES = {
  classic: '클래식', maze: '미로', chaos: '랜덤 장애물', portal: '웜홀',
  simple: '심플', zigzag: '복잡 A · 지그재그', layers: '복잡 B · 갈림길', dense: '장애물 많음',
};

await test('U01', '선택 상자에 8종이 순서대로 채워지고 기본값은 classic', async () => {
  store.clear();
  const $ = await boot();
  eq($('map').children.map((o) => o.value), IDS, '옵션 id');
  eq($('map').children.map((o) => o.textContent), IDS.map((i) => NAMES[i]), '옵션 이름');
  eq($('map').value, 'classic', '기본값');
});

await test('U02', '8종 모두 선택 → 시작 → 종료, 선택 맵으로 진행·잠금·해제·패자 일치', async () => {
  store.clear();
  const $ = await boot();
  for (const id of IDS) {
    pick($, id);
    $('seed').value = '1234';
    click($, 'start');
    eq($('map').disabled, true, `${id} 진행 중 잠금`);
    eq($('seedInfo').textContent.includes(`맵: ${NAMES[id]} ·`), true, `${id} 맵 표시`);
    finish($);
    eq($('map').disabled, false, `${id} 종료 후 해제`);
    const list = $('rankList').children;
    eq(list.length, 4, `${id} 순위 수`);
    const last = list[list.length - 1];
    eq(last.classes.has('loser'), true, `${id} 마지막 항목 패자 표시`);
    eq($('loserBanner').textContent, `패자${last.children[1].textContent}`, `${id} 배너`);
  }
});

await test('U03', '진행 중 맵 변경 시도는 무시', async () => {
  store.clear();
  const $ = await boot();
  pick($, 'simple');
  click($, 'start');
  frames(10);
  pick($, 'dense');
  eq($('map').value, 'simple', '선택값 유지');
  eq(store.get('pinball.map'), 'simple', '저장값 유지');
  eq($('status').textContent.startsWith('진행 중'), true, '게임 계속');
});

await test('U04', '선택한 맵은 새로고침 후 복원, 알 수 없는 저장값은 classic', async () => {
  store.clear();
  let $ = await boot();
  pick($, 'layers');
  $ = await boot();
  eq($('map').value, 'layers', '복원');
  store.set('pinball.map', 'unknown-map');
  $ = await boot();
  eq($('map').value, 'classic', '알 수 없는 값');
});

await test('U05', '진행 중 재시작: 순위·배너 초기화 후 같은 시드 결과 동일', async () => {
  for (const id of IDS) {
    store.clear();
    const $ = await boot();
    pick($, id);
    $('seed').value = '777';
    click($, 'start');
    finish($);
    const first = ranks($);
    click($, 'replay');
    frames(40, 100);
    click($, 'replay'); // 진행 중 다시 시작
    frames(1, 0);
    eq($('rankList').children.length, 0, `${id} 순위 초기화`);
    eq($('loserBanner').hidden, true, `${id} 배너 숨김`);
    finish($);
    eq(ranks($), first, `${id} 같은 결과`);
  }
});

await test('U06', '프레임 간격과 배속이 달라도 같은 결과', async () => {
  for (const id of IDS) {
    store.clear();
    const $ = await boot();
    pick($, id);
    $('seed').value = '31';
    click($, 'start');
    finish($, 7);
    const slow = ranks($);
    $('speed').value = '4';
    $('speed').fire('change');
    click($, 'replay');
    finish($, 250);
    eq(ranks($), slow, id);
  }
});

await test('U07', '새 시드로 다시: 시드 입력을 무시하고 선택 맵 사용', async () => {
  store.clear();
  const $ = await boot();
  pick($, 'simple');
  $('seed').value = 'fixed-seed';
  click($, 'start');
  finish($);
  pick($, 'dense');
  click($, 'newSeed');
  eq($('seedInfo').textContent.includes('맵: 장애물 많음 ·'), true, '선택 맵');
  eq($('seedInfo').textContent.includes('fixed-seed'), false, '새 시드');
});

await test('U08', '종료 후 맵을 바꾼 뒤 같은 시드로 다시: 직전 맵 결과이고 선택 상자도 그 맵', async () => {
  store.clear();
  const $ = await boot();
  pick($, 'zigzag');
  $('seed').value = '55';
  click($, 'start');
  finish($);
  const first = ranks($);
  pick($, 'dense');
  click($, 'replay');
  eq($('seedInfo').textContent.includes('맵: 복잡 A · 지그재그 ·'), true, '직전 맵으로 진행');
  const shown = $('map').value; // 진행 중(잠긴) 선택 상자에 보이는 값
  eq(store.get('pinball.map'), 'zigzag', '저장값도 진행 맵');
  finish($);
  eq(ranks($), first, '같은 결과');
  eq(shown, 'zigzag', '진행 중 선택 상자 표시');
  // 내부 selected 확인: 종료 후 '새 시드로 다시'는 selected 맵을 쓰므로 진행 맵과 같아야 한다.
  click($, 'newSeed');
  eq($('seedInfo').textContent.includes('맵: 복잡 A · 지그재그 ·'), true, 'selected도 진행 맵');
});

// 게임 생성 실패를 흉내 내기 위해 main.js와 같은 game.js 모듈의 start를 잠시 바꾼다.
const { Game } = await import('../js/game.js');

await test('U09', '게임 생성 실패 시 선택 상자·저장값·직전 판 설정이 그대로 유지', async () => {
  store.clear();
  const $ = await boot();
  pick($, 'zigzag');
  $('seed').value = '55';
  click($, 'start');
  finish($);
  pick($, 'dense'); // 종료 후 다른 맵 선택 → selected=dense
  const origStart = Game.prototype.start;
  Game.prototype.start = () => {
    throw new Error('테스트용 생성 실패');
  };
  try {
    click($, 'replay'); // 직전 판(zigzag)으로 시도 → 실패
    eq($('message').dataset.type, 'error', '실패 안내');
    eq($('map').value, 'dense', '실패 후 선택 상자 유지');
    eq(store.get('pinball.map'), 'dense', '실패 후 저장값 유지');
    eq($('map').disabled, false, '실패 후 잠기지 않음');
    click($, 'start'); // 선택 맵(dense)으로 시도 → 실패
    eq($('map').value, 'dense', '시작 실패 후 선택 상자 유지');
  } finally {
    Game.prototype.start = origStart;
  }
  click($, 'replay'); // 복구 후: 직전 판 설정(zigzag)이 남아 있어야 한다
  eq($('seedInfo').textContent.includes('맵: 복잡 A · 지그재그 ·'), true, '직전 판 설정 유지');
  eq($('map').value, 'zigzag', '성공 후 선택 상자 동기화');
});

await test('U10', '맵 설명 표시, 랜덤 장애물: 시드 미리보기 안내·진행 중 시드 입력 무시·같은 시드 같은 결과', async () => {
  store.clear();
  const $ = await boot();
  eq($('mapDesc').textContent.length > 0, true, '기본 맵 설명');
  pick($, 'portal');
  eq($('mapDesc').textContent.includes('포털'), true, '웜홀 설명');
  // 랜덤 장애물: 시드가 비었으면 예시 배치 안내, 입력하면 그 시드 배치 안내
  $('seed').value = '';
  pick($, 'chaos');
  eq($('mapDesc').textContent.includes('예시 배치'), true, '시드 없음 안내');
  $('seed').value = '2024';
  $('seed').fire('input');
  eq($('mapDesc').textContent.includes('입력한 시드의 배치'), true, '시드 입력 안내');
  click($, 'start');
  frames(5);
  $('seed').value = '9';
  $('seed').fire('input'); // 진행 중 시드 입력은 화면·진행 맵을 바꾸지 않는다
  eq($('status').textContent.startsWith('진행 중'), true, '진행 유지');
  finish($);
  const first = ranks($);
  click($, 'replay');
  finish($);
  eq(ranks($), first, '같은 시드로 다시 → 같은 결과');
  eq($('seedInfo').textContent.includes('맵: 랜덤 장애물 · 시드: 2024'), true, '시드 표시');
});

console.error = origError;
console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
process.exit(failures.length ? 1 : 0);
