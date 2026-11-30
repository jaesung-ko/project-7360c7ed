// main.js — 진입점: 모듈을 연결하고 화면 흐름(INPUT → READY → RUNNING → FINISHED)을 관리한다.

import { Game, STATE } from './game.js';
import { listMaps, getMap, resolveMapId } from './maps/index.js';
import { parseNames, MIN_PLAYERS, MAX_PLAYERS } from './names.js';
import { normalizeSeed, createRandomSeed } from './rng.js';
import { Renderer } from './render.js';
import { createUI } from './ui.js';
import { Loop } from './loop.js';
import { getStorageBackend, loadNames, saveNames, loadMapId, saveMapId } from './storage.js';
import { logError, logEvent, getLogText, installGlobalHandlers } from './logger.js';

const DEFAULT_NAMES = '철수, 영희, 민수, 지영';

function boot() {
  installGlobalHandlers(window);

  let game = null; // 현재 게임
  let lastConfig = null; // 마지막으로 시작한 {names, seed, mapId}
  let speed = 1;
  let shownCount = -1; // 순위표에 그린 결과 수(변할 때만 다시 그린다)
  let shownFinished = false;

  const ui = createUI(document, {
    onStart: () => startFromInput(false),
    // 같은 시드로 다시: 선택 상자가 아니라 직전 판의 맵을 쓴다(재현성, M11).
    onReplay: () => {
      if (lastConfig) launch(lastConfig.names, lastConfig.seed, lastConfig.mapId);
    },
    onNewSeed: () => startFromInput(true),
    onNamesInput: (text) => {
      updateCount(text);
      saveNames(storage, text);
    },
    onSpeed: (v) => {
      speed = Math.min(Math.max(v, 0.5), 4);
    },
    onExportLog: exportLog,
    onMap: (raw) => selectMap(raw),
    onSeedInput: () => refreshSeededPreview(),
  });

  // 저장소: 못 쓰면 안내만 하고 계속 진행(T18)
  const storage = getStorageBackend();
  const saved = loadNames(storage);
  ui.els.names.value = saved || DEFAULT_NAMES;
  updateCount(ui.els.names.value);
  if (!storage) ui.setMessage('이 브라우저에서는 이름이 저장되지 않습니다(시크릿 모드 등). 게임은 정상 동작합니다.');

  /** 시드 입력란 값으로 만든 미리보기용 시드(비었으면 undefined → 시드 맵은 예시 배치) */
  const previewSeed = () => normalizeSeed(ui.els.seed.value)?.value;

  /** 선택 상자 아래 설명. 시드 맵(랜덤 장애물)은 미리보기가 어떤 배치인지도 알려 준다. */
  function showMapDesc(info) {
    let text = info.meta.desc;
    if (info.meta.seeded) {
      text += previewSeed() === undefined
        ? ' · 지금 화면은 예시 배치이고, 시작할 때 시드로 새 배치를 만듭니다.'
        : ' · 지금 화면은 입력한 시드의 배치입니다.';
    }
    ui.setMapDesc(text);
  }

  // 맵: 저장된 선택을 복원한다. 비었거나 알 수 없는 값이면 기본 맵(M11).
  let selected = getMap(resolveMapId(loadMapId(storage)), { seed: previewSeed() });
  ui.setMapOptions(listMaps(), selected.id);
  showMapDesc(selected);

  // 캔버스: 미지원이면 안내하고 시작을 막는다(T18)
  let renderer;
  try {
    renderer = new Renderer(ui.els.canvas, selected.map);
  } catch (err) {
    logError('render.init', err);
    ui.setMessage('이 브라우저는 Canvas를 지원하지 않아 게임을 실행할 수 없습니다. 최신 브라우저를 사용해 주세요.', 'error');
    ui.disableAll();
    return;
  }
  ui.setReplayEnabled(false);

  /**
   * 선택 상자에서 맵을 고른다. 진행 중에는 상자가 잠겨 있지만, 혹시 들어와도 무시한다.
   * 끝난 판이 있으면 화면을 새 맵 미리보기로 바꾼다(순위표는 남겨 둔다).
   */
  function selectMap(raw) {
    try {
      if (game && game.state === STATE.RUNNING) {
        ui.els.map.value = selected.id;
        return;
      }
      selected = getMap(resolveMapId(raw), { seed: previewSeed() });
      ui.els.map.value = selected.id;
      saveMapId(storage, selected.id);
      game = null;
      ui.hideLoser();
      renderer.setMap(selected.map);
      showMapDesc(selected);
      if (selected.fallback) ui.setMessage('맵을 불러오지 못해 기본 맵을 표시합니다.', 'error');
      ui.setStatus(`맵: ${selected.meta.name} · 시작을 누르세요`);
    } catch (err) {
      logError('map.select', err);
      ui.setMessage('맵을 바꾸지 못했습니다. 기본 맵을 사용합니다.', 'error');
    }
  }

  /**
   * 시드 입력이 바뀌면 시드 맵 미리보기를 그 시드 배치로 바꾼다.
   * 게임 화면(진행 중이거나 끝난 판)이 떠 있으면 건드리지 않는다.
   */
  function refreshSeededPreview() {
    try {
      if (game || !selected.meta.seeded) return;
      selected = getMap(selected.id, { seed: previewSeed() });
      renderer.setMap(selected.map);
      showMapDesc(selected);
    } catch (err) {
      logError('map.preview', err);
    }
  }

  /** 입력란 아래 인원 수 표시 */
  function updateCount(text) {
    const r = parseNames(text);
    if (r.ok) ui.setCount(`${r.names.length}명 참가`, true);
    else ui.setCount(`${r.names.length}명 · ${r.error}`, false);
  }

  /** 입력값으로 게임을 시작한다. forceNewSeed면 시드 입력을 무시하고 새로 만든다. */
  function startFromInput(forceNewSeed) {
    const parsed = parseNames(ui.els.names.value);
    if (!parsed.ok) {
      ui.setMessage(`${parsed.error} (${MIN_PLAYERS}~${MAX_PLAYERS}명, 쉼표로 구분)`, 'error');
      return;
    }
    const seed = (!forceNewSeed && normalizeSeed(ui.els.seed.value)) || createRandomSeed();
    saveNames(storage, ui.els.names.value);
    launch(parsed.names, seed, selected.id);
  }

  /**
   * 새 게임을 만든다. 진행 중이던 게임은 버리고 상태를 초기화한다(T14).
   * 맵은 판마다 새로 만들어 이전 판과 상태를 공유하지 않는다(M08).
   */
  function launch(names, seed, mapId) {
    try {
      // 시드 맵(랜덤 장애물)은 게임 시드로 배치를 만든다 → 같은 시드로 다시 하면 같은 배치.
      const chosen = getMap(mapId, { seed: seed.value });
      // 실패할 수 있는 단계(생성·시작)를 지역 변수로 먼저 끝낸다.
      // 여기서 예외가 나면 game, lastConfig, selected, 선택 상자, 저장값은 모두 이전 값 그대로다.
      const next = new Game({ names, seed: seed.value, seedLabel: seed.label, map: chosen.map });
      next.start();
      game = next;
      lastConfig = { names, seed, mapId: chosen.id };
      // D1 수정: '같은 시드로 다시'는 직전 판 맵으로 진행하므로, 선택 상태도 실제 진행 맵(chosen)에 맞춘다.
      // (맞추지 않으면 잠긴 선택 상자에 다른 맵이 보이고, 다음 '새 시드로 다시'가 엉뚱한 맵을 쓴다.)
      selected = chosen;
      ui.els.map.value = chosen.id;
      saveMapId(storage, chosen.id);
      renderer.setMap(chosen.map);
      ui.setMapDesc(chosen.meta.desc);
      shownCount = -1;
      shownFinished = false;
      ui.hideLoser();
      ui.setMessage(chosen.fallback ? '맵을 불러오지 못해 기본 맵으로 시작했습니다.' : '');
      ui.setSeedInfo(seed.label, chosen.meta.name);
      ui.setReplayEnabled(true);
      ui.setMapLocked(true);
      ui.setStatus(`진행 중 · ${names.length}명`);
      logEvent('game.start', `players=${names.length} seed=${seed.label} map=${chosen.id}`);
    } catch (err) {
      logError('game.start', err);
      ui.setMessage('게임을 시작하지 못했습니다. 입력을 확인해 주세요.', 'error');
    }
  }

  /** 순위표, 상태, 패자 배너를 게임 상태에 맞춘다. */
  function syncUI() {
    if (!game) return;
    const finished = game.state === STATE.FINISHED;
    if (game.results.length !== shownCount || finished !== shownFinished) {
      shownCount = game.results.length;
      ui.renderResults(game.results, game.names.length, finished);
    }
    if (finished && !shownFinished) {
      shownFinished = true;
      const loser = game.loser;
      ui.showLoser(loser.name);
      ui.setMapLocked(false); // 끝나면 다시 맵을 고를 수 있다
      ui.setStatus(`종료 · ${game.elapsedSec.toFixed(1)}초`);
      logEvent('game.finish', `seed=${game.seedLabel} reason=${game.endReason} loser=#${loser.index + 1}`);
    } else if (!finished) {
      ui.setStatus(`진행 중 · 남은 구슬 ${game.remaining.length}/${game.names.length} · ${game.elapsedSec.toFixed(1)}초`);
    }
  }

  /** 오류 로그를 error.log 파일로 내려받는다(doc/error.log로 옮길 때 사용). */
  function exportLog() {
    try {
      const blob = new Blob([getLogText() || '(기록 없음)\n'], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'error.log';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) {
      logError('log.export', err);
      ui.setMessage('로그를 저장하지 못했습니다.', 'error');
    }
  }

  // 메인 루프: 하나만 생성해서 계속 돌린다. 게임 교체는 변수만 바꾼다.
  const loop = new Loop((dt) => {
    if (game) game.advance(dt * speed);
    syncUI();
    renderer.draw(game);
  });
  loop.start();

  window.addEventListener('resize', () => {
    try {
      renderer.resize();
    } catch (err) {
      logError('render.resize', err);
    }
  });
}

try {
  boot();
} catch (err) {
  logError('boot', err);
  const msg = document.getElementById('message');
  if (msg) {
    msg.textContent = '초기화 중 오류가 발생했습니다. 새로고침해 주세요.';
    msg.dataset.type = 'error';
  }
}
