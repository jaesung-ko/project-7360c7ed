// game.js — 게임 상태 머신과 도착 순위 판정
// 상태: READY → RUNNING → FINISHED (INPUT 단계는 UI가 담당한다)
// 규칙: 마지막으로 결승선을 통과한(또는 마지막까지 남은) 구슬이 패자다.

import { createMap } from './map.js';
import { World, TICK_RATE, TICK_MS } from './physics.js';
import { mulberry32, shuffle } from './rng.js';
import { MIN_PLAYERS, MAX_PLAYERS } from './names.js';

export const STATE = Object.freeze({ READY: 'READY', RUNNING: 'RUNNING', FINISHED: 'FINISHED' });

/** 이 시간(시뮬레이션 초)이 지나도 안 끝나면 남은 구슬 위치로 순위를 확정한다(T13). */
export const DEFAULT_TIMEOUT_SEC = 30;

/** 한 번의 advance 호출에서 돌릴 최대 틱 수(느린 기기에서 프레임이 밀려도 멈추지 않게). */
const MAX_STEPS_PER_ADVANCE = 240;

/** 구슬 색: 황금각으로 색상을 고르게 퍼뜨린다. */
export function marbleColor(index) {
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue}, 80%, 58%)`;
}

/**
 * 같은 틱에 결승선을 넘은 구슬들의 순서를 정한다(T11).
 * 1) 결승선을 더 깊이(y가 큰) 넘은 구슬이 먼저
 * 2) 같으면 입력 순서(index)가 빠른 구슬이 먼저
 * @param {{index: number, y: number}[]} crossers
 */
export function rankArrivals(crossers) {
  return crossers.slice().sort((a, b) => b.y - a.y || a.index - b.index);
}

export class Game {
  /**
   * @param {{names: string[], seed: number, seedLabel?: string, timeoutSec?: number,
   *          map?: object, worldOptions?: object}} config
   */
  constructor({ names, seed, seedLabel, timeoutSec = DEFAULT_TIMEOUT_SEC, map, worldOptions } = {}) {
    if (!Array.isArray(names) || names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) {
      throw new RangeError(`참가자 수는 ${MIN_PLAYERS}~${MAX_PLAYERS}명이어야 합니다.`);
    }
    this.names = names.slice();
    this.seed = seed >>> 0;
    this.seedLabel = seedLabel ?? String(this.seed);
    this.timeoutTicks = Math.round(timeoutSec * TICK_RATE);
    this.map = map ?? createMap();
    this.worldOptions = worldOptions ?? {};
    this.reset();
  }

  /** 같은 시드로 처음 상태를 다시 만든다(T14, T15). */
  reset() {
    const rng = mulberry32(this.seed);
    this.world = new World(this.map, rng, this.worldOptions);
    this.results = [];
    this.state = STATE.READY;
    this.acc = 0;
    this.endReason = null;
    this.spawnMarbles(rng);
  }

  /** 시작 구역에 구슬을 시드로 섞은 순서대로 배치한다. */
  spawnMarbles(rng) {
    const { x0, x1, y0, dx, dy } = this.map.spawn;
    const cols = Math.floor((x1 - x0) / dx) + 1;
    const n = this.names.length;
    const order = shuffle([...Array(n).keys()], rng);
    this.marbles = new Array(n);

    order.forEach((index, slot) => {
      const row = Math.floor(slot / cols);
      const inRow = Math.min(cols, n - row * cols); // 이번 줄에 놓일 구슬 수
      const col = slot % cols;
      // 줄에 놓일 구슬을 가운데 정렬로 고르게 펼친다.
      const span = (inRow - 1) * dx;
      const x = (x0 + x1) / 2 - span / 2 + col * dx + (rng() - 0.5) * 3;
      const y = y0 + row * dy;
      const body = this.world.addMarble({ id: index, x, y, vx: (rng() - 0.5) * 40 });
      this.marbles[index] = { index, name: this.names[index], color: marbleColor(index), body };
    });
  }

  start() {
    if (this.state === STATE.READY) this.state = STATE.RUNNING;
  }

  get tick() {
    return this.world.tick;
  }

  get elapsedSec() {
    return this.world.tick / TICK_RATE;
  }

  /** 아직 도착하지 않은 구슬 목록 */
  get remaining() {
    return this.marbles.filter((m) => m.body.active);
  }

  /** 패자(마지막 순위). 끝나기 전에는 null */
  get loser() {
    return this.state === STATE.FINISHED ? this.results[this.results.length - 1] : null;
  }

  /** 결과 항목을 기록하고 구슬을 비활성화한다. */
  record(m, extra = {}) {
    m.body.active = false;
    this.results.push({
      index: m.index,
      name: m.name,
      color: m.color,
      rank: this.results.length + 1,
      tick: this.world.tick,
      ...extra,
    });
  }

  /** 1틱 진행 후 도착, 조기 종료, 시간 초과를 판정한다. */
  step() {
    if (this.state !== STATE.RUNNING) return;
    this.world.step();

    const finishY = this.map.finishY;
    const crossers = this.remaining.filter((m) => m.body.y >= finishY);
    if (crossers.length) {
      const ranked = rankArrivals(crossers.map((m) => ({ index: m.index, y: m.body.y })));
      for (const c of ranked) this.record(this.marbles[c.index]);
    }

    const left = this.remaining;
    if (left.length === 0) {
      this.finish('all-arrived');
    } else if (left.length === 1) {
      // 한 명만 남으면 그 구슬이 꼴찌로 확정된다(조기 종료).
      this.record(left[0], { tick: null, lastStanding: true });
      this.finish('last-standing');
    } else if (this.world.tick >= this.timeoutTicks) {
      // 시간 초과: 결승선에 가까운(y가 큰) 순서로 순위를 확정한다.
      const ranked = rankArrivals(left.map((m) => ({ index: m.index, y: m.body.y })));
      for (const c of ranked) this.record(this.marbles[c.index], { tick: null, forced: true });
      this.finish('timeout');
    }
  }

  finish(reason) {
    this.state = STATE.FINISHED;
    this.endReason = reason;
  }

  /**
   * 실제 경과 시간(ms)만큼 고정 틱을 돌린다. 프레임 속도와 무관하게 결과가 같다(T10).
   * @param {number} ms 경과 시간(배속을 곱한 값)
   * @returns {number} 이번에 돌린 틱 수
   */
  advance(ms) {
    if (this.state !== STATE.RUNNING) return 0;
    this.acc += Math.max(0, ms);
    let n = 0;
    while (this.acc >= TICK_MS && n < MAX_STEPS_PER_ADVANCE && this.state === STATE.RUNNING) {
      this.step();
      this.acc -= TICK_MS;
      n++;
    }
    // 너무 밀린 시간은 버린다(결과는 틱 수로만 정해지므로 공정성에 영향 없음).
    if (n >= MAX_STEPS_PER_ADVANCE) this.acc = 0;
    return n;
  }

  /** 테스트와 검증용: 끝날 때까지 한 번에 돌린다. */
  runToEnd(maxTicks = this.timeoutTicks + 10) {
    this.start();
    for (let i = 0; i < maxTicks && this.state === STATE.RUNNING; i++) this.step();
    return this.results;
  }
}
