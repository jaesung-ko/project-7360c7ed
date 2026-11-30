// loop.js — requestAnimationFrame 루프
// 루프는 하나만 돈다. start()를 여러 번 불러도 프레임이 중복 예약되지 않는다(T14).

import { logError } from './logger.js';

/** 한 프레임에서 넘겨줄 최대 경과 시간(탭 전환 뒤 한꺼번에 몰리는 것 방지) */
const MAX_FRAME_MS = 250;

export class Loop {
  /**
   * @param {(dtMs: number) => void} onFrame 프레임마다 호출할 함수
   * @param {{raf?: Function, caf?: Function, now?: () => number}} [deps] 테스트용 주입
   */
  constructor(onFrame, deps = {}) {
    this.onFrame = onFrame;
    this.raf = deps.raf ?? ((cb) => globalThis.requestAnimationFrame(cb));
    this.caf = deps.caf ?? ((h) => globalThis.cancelAnimationFrame(h));
    this.now = deps.now ?? (() => globalThis.performance.now());
    this.handle = null;
    this.running = false;
    this.last = 0;
    this.tick = this.tick.bind(this);
  }

  /** 루프를 시작한다. 이미 돌고 있으면 false. */
  start() {
    if (this.running) return false;
    this.running = true;
    this.last = this.now();
    this.handle = this.raf(this.tick);
    return true;
  }

  stop() {
    this.running = false;
    if (this.handle !== null) this.caf(this.handle);
    this.handle = null;
  }

  tick() {
    this.handle = null;
    if (!this.running) return;
    const t = this.now();
    const dt = Math.min(Math.max(t - this.last, 0), MAX_FRAME_MS);
    this.last = t;
    try {
      this.onFrame(dt);
    } catch (err) {
      // 한 프레임의 오류로 게임 전체가 멈추지 않게 기록만 하고 계속 돈다.
      logError('loop.frame', err);
    }
    if (this.running) this.handle = this.raf(this.tick);
  }
}
