// ui.js — DOM 입력, 버튼, 순위표, 패자 배너
// 사용자 입력(이름)은 항상 textContent로만 넣는다. innerHTML을 쓰지 않아 태그가 실행되지 않는다(T05).

import { TICK_RATE } from './physics.js';

/**
 * 화면 요소를 찾아 묶고 이벤트를 연결한다.
 * @param {Document} doc
 * @param {{onStart: Function, onReplay: Function, onNewSeed: Function,
 *          onNamesInput: Function, onSpeed: Function, onExportLog: Function, onMap: Function,
 *          onSeedInput?: Function}} handlers
 */
export function createUI(doc, handlers) {
  const $ = (id) => {
    const el = doc.getElementById(id);
    if (!el) throw new Error(`화면 요소 #${id}를 찾을 수 없습니다.`);
    return el;
  };

  const els = {
    names: $('names'),
    count: $('count'),
    seed: $('seed'),
    start: $('start'),
    replay: $('replay'),
    newSeed: $('newSeed'),
    speed: $('speed'),
    map: $('map'),
    mapDesc: $('mapDesc'),
    message: $('message'),
    status: $('status'),
    seedInfo: $('seedInfo'),
    rankList: $('rankList'),
    loserBanner: $('loserBanner'),
    exportLog: $('exportLog'),
    canvas: $('board'),
  };

  els.start.addEventListener('click', () => handlers.onStart());
  els.replay.addEventListener('click', () => handlers.onReplay());
  els.newSeed.addEventListener('click', () => handlers.onNewSeed());
  els.names.addEventListener('input', () => handlers.onNamesInput(els.names.value));
  els.speed.addEventListener('change', () => handlers.onSpeed(Number(els.speed.value) || 1));
  els.exportLog.addEventListener('click', () => handlers.onExportLog());
  els.map.addEventListener('change', () => handlers.onMap(els.map.value));
  // 시드 입력이 바뀌면 시드 맵(랜덤 장애물) 미리보기를 다시 그린다(핸들러가 있을 때만).
  els.seed.addEventListener('input', () => handlers.onSeedInput?.(els.seed.value));

  return {
    els,

    /**
     * 맵 선택 상자를 채운다. 맵 이름은 코드에 있는 고정 문자열이지만 textContent로 넣는다.
     * @param {{id: string, name: string, desc: string}[]} maps
     * @param {string} selected
     */
    setMapOptions(maps, selected) {
      els.map.replaceChildren();
      for (const m of maps) {
        const opt = doc.createElement('option');
        opt.value = m.id;
        opt.textContent = m.name;
        opt.title = m.desc;
        els.map.append(opt);
      }
      els.map.value = selected;
    },

    /** 선택 상자 아래 맵 설명(모바일은 option 툴팁이 보이지 않으므로 따로 표시). */
    setMapDesc(text) {
      els.mapDesc.textContent = text || '';
    },

    /** 진행 중에는 맵을 바꾸지 못하게 잠근다. */
    setMapLocked(locked) {
      els.map.disabled = locked;
    },

    /** 안내/오류 문구. type: 'info' | 'error' */
    setMessage(text, type = 'info') {
      els.message.textContent = text || '';
      els.message.dataset.type = type;
    },

    setCount(text, ok) {
      els.count.textContent = text;
      els.count.dataset.ok = ok ? '1' : '0';
    },

    setStatus(text) {
      els.status.textContent = text;
    },

    setSeedInfo(label, mapName) {
      // 시드 입력란에는 다시 쓰지 않는다. 쓰면 "시작"이 같은 시드를 몰래 재사용하게 된다.
      // 같은 결과는 "같은 맵 + 같은 시드 + 같은 이름"일 때만 나오므로 맵 이름도 함께 보여 준다.
      const mapPart = mapName ? `맵: ${mapName} · ` : '';
      els.seedInfo.textContent = label ? `${mapPart}시드: ${label} (같은 시드로 다시 하면 같은 결과)` : '';
    },

    /** 다시 하기 버튼은 한 번 이상 시작한 뒤에만 켠다. */
    setReplayEnabled(enabled) {
      els.replay.disabled = !enabled;
      els.newSeed.disabled = !enabled;
    },

    disableAll() {
      for (const b of [els.start, els.replay, els.newSeed, els.map]) b.disabled = true;
    },

    /**
     * 순위표를 다시 그린다.
     * @param {object[]} results 도착 순서대로의 결과
     * @param {number} total 전체 인원
     * @param {boolean} finished 끝났으면 마지막 항목을 패자로 표시
     */
    renderResults(results, total, finished) {
      const list = els.rankList;
      list.replaceChildren();
      results.forEach((r, i) => {
        const li = doc.createElement('li');
        const dot = doc.createElement('span');
        dot.className = 'dot';
        dot.style.background = r.color;
        const name = doc.createElement('span');
        name.className = 'name';
        name.textContent = r.name;
        const note = doc.createElement('span');
        note.className = 'note';
        if (r.lastStanding) note.textContent = '마지막 생존';
        else if (r.forced) note.textContent = '시간 초과';
        else if (r.tick != null) note.textContent = `${(r.tick / TICK_RATE).toFixed(2)}초`;
        li.append(dot, name, note);
        if (finished && i === results.length - 1) li.classList.add('loser');
        list.append(li);
      });
      list.dataset.total = String(total);
    },

    showLoser(name) {
      els.loserBanner.replaceChildren();
      const label = doc.createElement('span');
      label.textContent = '패자';
      const strong = doc.createElement('strong');
      strong.textContent = name;
      els.loserBanner.append(label, strong);
      els.loserBanner.hidden = false;
    },

    hideLoser() {
      els.loserBanner.hidden = true;
      els.loserBanner.replaceChildren();
    },
  };
}
