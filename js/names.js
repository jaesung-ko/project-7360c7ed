// names.js — 참가자 이름 입력 파싱 모듈
// 쉼표 또는 줄바꿈으로 구분하고, "이름*N" 표기로 같은 이름을 N개 만든다(T01~T05).

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 50;
export const MAX_NAME_LEN = 20;

/**
 * 이름 한 개를 정리한다: 제어 문자 제거, 연속 공백 축소, 앞뒤 공백 제거, 길이 제한.
 * HTML 태그 문자는 지우지 않는다. 화면에는 textContent와 Canvas로만 그려서 실행되지 않는다.
 * @param {string} raw
 * @returns {string}
 */
export function cleanName(raw) {
  const s = String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // 이모지 등 서로게이트 쌍이 잘리지 않도록 코드 포인트 단위로 자른다.
  return Array.from(s).slice(0, MAX_NAME_LEN).join('').trim();
}

/**
 * 입력 문자열을 참가자 이름 목록으로 바꾼다.
 * @param {string} text 사용자 입력
 * @returns {{ok: true, names: string[]} | {ok: false, error: string, names: string[]}}
 */
export function parseNames(text) {
  const tokens = String(text ?? '').split(/[,\n\r]/);
  const names = [];

  for (const token of tokens) {
    let name = cleanName(token);
    if (!name) continue; // 빈 이름, 중복 쉼표는 건너뛴다

    let count = 1;
    const m = name.match(/^(.*?)\s*\*\s*(\d+)$/);
    if (m) {
      name = cleanName(m[1]);
      count = Number(m[2]);
      if (!name || count < 1) continue; // "*3", "철수*0" 같은 입력은 무시한다
    }

    // 큰 반복 수로 메모리를 쓰지 않도록 먼저 상한을 검사한다.
    if (names.length + count > MAX_PLAYERS) {
      return { ok: false, error: `참가자는 최대 ${MAX_PLAYERS}명까지 가능합니다.`, names };
    }

    if (count === 1) {
      names.push(name);
    } else {
      for (let i = 1; i <= count; i++) names.push(`${name} #${i}`);
    }
  }

  if (names.length < MIN_PLAYERS) {
    return { ok: false, error: `참가자는 최소 ${MIN_PLAYERS}명이 필요합니다.`, names };
  }
  return { ok: true, names: dedupe(names) };
}

/**
 * 같은 이름이 따로 여러 번 입력되면 "(2)", "(3)"을 붙여 구분한다.
 * @param {string[]} names
 * @returns {string[]}
 */
function dedupe(names) {
  const seen = new Map();
  return names.map((n) => {
    const c = (seen.get(n) ?? 0) + 1;
    seen.set(n, c);
    return c === 1 ? n : `${n} (${c})`;
  });
}
