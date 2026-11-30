// storage.js — 참가자 이름 저장/복원(localStorage)
// 저장소를 쓸 수 없어도(시크릿 모드, 차단, 용량 초과) 앱이 죽지 않게 모든 접근을 try-catch로 감싼다(T17, T18).

import { logError } from './logger.js';

const NAMES_KEY = 'pinball.names';

/**
 * 실제로 읽고 쓸 수 있는 localStorage를 돌려준다. 쓸 수 없으면 null.
 * @param {object} [scope] 테스트에서 가짜 전역을 넣을 수 있다.
 */
export function getStorageBackend(scope = globalThis) {
  try {
    const s = scope.localStorage;
    if (!s) return null;
    const probe = '__pinball_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch (err) {
    logError('storage.probe', err);
    return null;
  }
}

/** 저장된 이름 입력값을 읽는다. 없거나 실패하면 빈 문자열. */
export function loadNames(backend) {
  if (!backend) return '';
  try {
    return backend.getItem(NAMES_KEY) ?? '';
  } catch (err) {
    logError('storage.load', err);
    return '';
  }
}

const MAP_KEY = 'pinball.map';

/** 마지막으로 고른 맵 id를 읽는다. 없거나 실패하면 빈 문자열(호출부에서 기본 맵으로 바꾼다). */
export function loadMapId(backend) {
  if (!backend) return '';
  try {
    return backend.getItem(MAP_KEY) ?? '';
  } catch (err) {
    logError('storage.loadMap', err);
    return '';
  }
}

/** 고른 맵 id를 저장한다. 성공하면 true. */
export function saveMapId(backend, id) {
  if (!backend) return false;
  try {
    backend.setItem(MAP_KEY, String(id).slice(0, 40));
    return true;
  } catch (err) {
    logError('storage.saveMap', err);
    return false;
  }
}

/** 이름 입력값을 저장한다. 성공하면 true. */
export function saveNames(backend, text) {
  if (!backend) return false;
  try {
    backend.setItem(NAMES_KEY, String(text).slice(0, 5000));
    return true;
  } catch (err) {
    logError('storage.save', err);
    return false;
  }
}
