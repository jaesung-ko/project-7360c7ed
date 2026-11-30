// classic.js — 기존 맵. js/map.js를 그대로 감싸기만 한다(기존 동작 보존, M09).
import { createMap } from '../map.js';

export const meta = { id: 'classic', name: '클래식', desc: '기본 맵: 핀 숲 두 구역과 회전 막대' };

export function create() {
  return createMap();
}
