// render.js — Canvas 그리기
// 맵 전체 너비를 화면 너비에 맞추고, 세로는 카메라가 "꼴찌(가장 위에 있는 구슬)"를 따라간다.

import { STATE } from './game.js';

/**
 * 카메라 목표 위치(월드 y, 화면 위쪽 기준)를 계산한다.
 * 진행 중에는 가장 뒤처진 구슬이 화면 위쪽 35% 지점에 오도록 한다.
 * @param {object} map
 * @param {object|null} game
 * @param {number} viewH 화면에 보이는 월드 높이
 */
export function cameraTarget(map, game, viewH) {
  const maxY = Math.max(-20, map.height - viewH);
  let y = -20;
  if (game) {
    const left = game.remaining;
    if (left.length) {
      let minY = Infinity;
      for (const m of left) minY = Math.min(minY, m.body.y);
      y = minY - viewH * 0.35;
    } else {
      y = map.finishY - viewH * 0.6; // 모두 도착하면 결승선 부근을 보여 준다
    }
  }
  return Math.min(Math.max(y, -20), maxY);
}

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} map 게임이 없을 때 미리보기로 그릴 맵
   */
  constructor(canvas, map) {
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) throw new Error('Canvas 2D를 지원하지 않는 브라우저입니다.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.map = map;
    this.camY = -20;
    this.cssW = 1;
    this.cssH = 1;
    this.dpr = 1;
    this.resize();
  }

  /** 게임이 없을 때 미리보기로 그릴 맵을 바꾸고 카메라를 맨 위로 되돌린다. */
  setMap(map) {
    if (!map || !Number.isFinite(map.width)) throw new Error('잘못된 맵 객체입니다.');
    this.map = map;
    this.camY = -20;
  }

  /** 캔버스 실제 픽셀 크기를 표시 크기와 기기 픽셀 비율에 맞춘다. */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, rect.width);
    this.cssH = Math.max(1, rect.height);
    this.dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
  }

  /** 한 프레임을 그린다. */
  draw(game) {
    const { ctx } = this;
    const map = game ? game.map : this.map;
    const scale = this.cssW / map.width;
    const viewH = this.cssH / scale;

    // 카메라를 부드럽게 이동
    const target = cameraTarget(map, game, viewH);
    this.camY += (target - this.camY) * 0.12;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#12141c';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const k = this.dpr * scale;
    ctx.setTransform(k, 0, 0, k, 0, -this.camY * k);
    const top = this.camY - 30;
    const bottom = this.camY + viewH + 30;

    this.drawFinish(map);
    if (map.portals) this.drawPortals(map.portals, top, bottom);
    this.drawStatic(map, top, bottom);
    this.drawRotors(game ? game.world.rotors : map.rotors);
    if (game) this.drawMarbles(game, top, bottom);
  }

  drawFinish(map) {
    const { ctx } = this;
    const y = map.finishY;
    const size = 10;
    // 체크무늬 결승선
    for (let x = 0, i = 0; x < map.width; x += size, i++) {
      ctx.fillStyle = i % 2 ? '#f5f5f5' : '#222';
      ctx.fillRect(x, y, size, size / 2);
      ctx.fillStyle = i % 2 ? '#222' : '#f5f5f5';
      ctx.fillRect(x, y + size / 2, size, size / 2);
    }
    ctx.fillStyle = '#9aa3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', map.width / 2, y + 26);
  }

  drawStatic(map, top, bottom) {
    const { ctx } = this;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5b6b8c';
    for (const s of map.segments) {
      if (Math.max(s.y1, s.y2) < top || Math.min(s.y1, s.y2) > bottom) continue;
      ctx.lineWidth = s.t * 2;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const c of map.circles) {
      if (c.y < top || c.y > bottom) continue;
      ctx.fillStyle = c.kind === 'bumper' ? '#ff8a3d' : '#c9d1e3';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 포털(웜홀 맵): 입구는 채운 원 + 방향 표시(▼ 전진, ▲ 후퇴), 출구는 같은 색 점선 고리.
   * 짝은 같은 색, 후퇴 포털은 빨강이다.
   */
  drawPortals(portals, top, bottom) {
    const { ctx } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px sans-serif';
    for (const p of portals) {
      const color = portalColor(p);
      if (p.y + p.r >= top && p.y - p.r <= bottom) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(p.kind === 'back' ? '▲' : '▼', p.x, p.y);
      }
      if (p.ty + p.r >= top && p.ty - p.r <= bottom) {
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(p.tx, p.ty, p.r - 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  drawRotors(rotors) {
    const { ctx } = this;
    ctx.strokeStyle = '#4fd1c5';
    ctx.lineCap = 'round';
    for (const r of rotors) {
      ctx.lineWidth = r.t * 2;
      ctx.beginPath();
      ctx.moveTo(r.cx - r.ux * r.half, r.cy - r.uy * r.half);
      ctx.lineTo(r.cx + r.ux * r.half, r.cy + r.uy * r.half);
      ctx.stroke();
    }
  }

  drawMarbles(game, top, bottom) {
    const { ctx } = this;
    const finished = game.state === STATE.FINISHED;
    const loserIndex = finished && game.loser ? game.loser.index : -1;
    const left = game.remaining;
    const trailing = !finished && left.length > 1 ? trailingBody(left) : null;

    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';

    for (const m of game.marbles) {
      const b = m.body;
      // 도착한 구슬은 숨기되, 패자는 끝난 뒤에도 표시한다.
      if (!b.active && m.index !== loserIndex) continue;
      if (b.y < top || b.y > bottom) continue;

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.stroke();

      // 패자 강조(빨간 고리) 또는 현재 꼴찌 표시(점선 고리)
      const isLoser = m.index === loserIndex;
      const isTrailing = b === trailing;
      if (isLoser || isTrailing) {
        ctx.save();
        ctx.strokeStyle = '#ff4d4f';
        ctx.lineWidth = isLoser ? 3 : 1.5;
        if (!isLoser) ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 이름표: canvas fillText는 HTML로 해석되지 않으므로 태그 문자도 글자로 그려진다(T05).
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(m.name, b.x, b.y - b.r - 4);
      ctx.fillStyle = isLoser ? '#ff7875' : '#ffffff';
      ctx.fillText(m.name, b.x, b.y - b.r - 4);
    }
  }
}

/** 포털 색: 후퇴는 빨강, 전진은 짝(pair) 번호별 색 */
const FORWARD_COLORS = ['#52c41a', '#40a9ff', '#b37feb', '#36cfc9'];
export function portalColor(p) {
  if (p.kind === 'back') return '#ff4d4f';
  return FORWARD_COLORS[(p.pair ?? 0) % FORWARD_COLORS.length];
}

/** 남은 구슬 중 가장 위(꼴찌)에 있는 구슬 */
function trailingBody(left) {
  let best = left[0].body;
  for (const m of left) if (m.body.y < best.y) best = m.body;
  return best;
}
