// logger.js — 오류/이벤트 기록
// 브라우저는 doc/error.log 파일에 직접 쓸 수 없다. 그래서 콘솔과 localStorage에 기록한다.
// 화면의 "오류 로그 저장" 버튼으로 error.log 파일로 내려받아 doc/error.log에 옮길 수 있다.

const STORAGE_KEY = 'pinball.errorLog';
const MAX_ENTRIES = 200;
const memory = []; // localStorage를 못 쓰는 환경을 위한 메모리 사본

/** doc/error.log와 같은 "YYYY-MM-DD HH:MM:SS LEVEL 메시지" 형식으로 만든다. */
export function formatEntry(level, context, detail, date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const ts = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
  return `${ts} ${level} [${context}] ${detail}`;
}

/** 오류 객체나 값을 한 줄 문자열로 바꾼다. */
function describe(err) {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  try {
    return typeof err === 'string' ? err : JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // 접근 자체가 막힌 경우(일부 시크릿 모드, 샌드박스 iframe)
  }
}

/**
 * 로그 한 줄을 남긴다. 로그 기록이 실패해도 앱은 계속 동작해야 하므로 예외를 밖으로 던지지 않는다.
 * @param {'ERROR'|'EVENT'} level
 * @param {string} context 발생 위치
 * @param {unknown} detail 오류 객체 또는 메시지
 */
export function log(level, context, detail) {
  const line = formatEntry(level, context, describe(detail));
  memory.push(line);
  if (memory.length > MAX_ENTRIES) memory.shift();
  try {
    if (level === 'ERROR') console.error(line, detail);
    else console.info(line);
  } catch {
    /* 콘솔이 없는 환경 */
  }
  try {
    const s = getStorage();
    if (s) s.setItem(STORAGE_KEY, memory.join('\n'));
  } catch {
    /* 용량 초과 등: 메모리 기록만 유지 */
  }
  return line;
}

export const logError = (context, err) => log('ERROR', context, err);
export const logEvent = (context, msg) => log('EVENT', context, msg);

/** 지금까지 남은 로그 전체(이전 세션 기록 포함). */
export function getLogText() {
  try {
    const s = getStorage();
    const saved = s ? s.getItem(STORAGE_KEY) : null;
    if (saved) return saved;
  } catch {
    /* 무시하고 메모리 사본 사용 */
  }
  return memory.join('\n');
}

/** 처리되지 않은 오류와 Promise 거부도 기록한다. */
export function installGlobalHandlers(target) {
  target.addEventListener('error', (e) => logError('window', e.error ?? e.message));
  target.addEventListener('unhandledrejection', (e) => logError('promise', e.reason));
}
