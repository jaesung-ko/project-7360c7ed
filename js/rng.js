// rng.js — 시드 기반 난수 모듈
// 같은 시드면 항상 같은 난수열을 만들어 게임 결과를 재현할 수 있게 한다(T06, T07).

/**
 * mulberry32: 32비트 정수 시드로 [0, 1) 난수를 만드는 작고 빠른 생성기.
 * @param {number} seed 32비트 정수 시드
 * @returns {() => number} 호출할 때마다 다음 난수를 돌려주는 함수
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 문자열을 32비트 정수로 바꾼다(FNV-1a). 숫자가 아닌 시드 입력에 쓴다.
 * @param {string} str
 * @returns {number}
 */
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 사용자가 입력한 시드 문자열을 정규화한다.
 * - 9자리 이하 숫자면 그 숫자를 그대로 시드 값으로 쓴다.
 * - 그 밖의 문자열은 해시해서 쓴다.
 * - 비어 있으면 null을 돌려준다(호출 측에서 새 시드를 만든다).
 * @param {string} input
 * @returns {{label: string, value: number} | null}
 */
export function normalizeSeed(input) {
  const label = String(input ?? '').trim().slice(0, 32);
  if (!label) return null;
  if (/^\d{1,9}$/.test(label)) return { label, value: Number(label) >>> 0 };
  return { label, value: hashSeed(label) };
}

/**
 * 공유하기 쉬운 6자리 숫자 시드를 새로 만든다.
 * crypto를 쓸 수 없는 환경이면 Math.random으로 대체한다.
 * @returns {{label: string, value: number}}
 */
export function createRandomSeed() {
  let n;
  try {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    n = buf[0] % 1000000;
  } catch {
    n = Math.floor(Math.random() * 1000000);
  }
  const label = String(n).padStart(6, '0');
  return { label, value: n };
}

/**
 * Fisher-Yates 셔플(원본은 바꾸지 않고 복사본을 돌려준다).
 * @template T
 * @param {T[]} arr
 * @param {() => number} rng
 * @returns {T[]}
 */
export function shuffle(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
